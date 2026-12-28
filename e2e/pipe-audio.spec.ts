import { expect, test } from '@playwright/test';
import { hasExtractedOriginalAssets, originalAssetsSkipReason } from './support/original-assets';

type PipeDebugState = {
  area: string;
  mode: string;
  pipeState: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  lines: string[];
};

declare global {
  interface Window {
    __smbcPipeDebugLines?: string[];
    __smbcPipeTrackEvents?: string[];
    __smbcPipeWorker?: Worker;
  }
}

test('SMB 6-2 real pipe round trip preserves GME slot transitions', async ({ page }) => {
  test.skip(
    !hasExtractedOriginalAssets('assets-manifest.json', 'campaigns/levelDataSmb.xml', 'music/733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf'),
    originalAssetsSkipReason,
  );
  test.setTimeout(180_000);
  page.setDefaultTimeout(30_000);
  await page.addInitScript(() => {
    // Use the game's supported invincibility cheat only to isolate the pipe
    // traversal from unrelated enemy damage; movement and collision stay real.
    const settings = JSON.parse(localStorage.getItem('smbc_settings_v3') ?? '{}') as { cheats?: Record<string, unknown> };
    settings.cheats = { ...settings.cheats, invincible: true, levelSelectUnlocked: true };
    localStorage.setItem('smbc_settings_v3', JSON.stringify(settings));

    // The remote headless desktop heavily throttles requestAnimationFrame.
    // A MessageChannel scheduler supplies deterministic 60 Hz timestamps while
    // leaving the game's actual input, physics, collisions and transitions intact.
    const frameChannel = new MessageChannel();
    const frameCallbacks = new Map<number, FrameRequestCallback>();
    let nextFrameId = 0;
    let lastFrameTime = performance.now();
    let frameScheduled = false;
    const scheduleFrame = (): void => {
      if (frameScheduled) return;
      frameScheduled = true;
      frameChannel.port2.postMessage(0);
    };
    frameChannel.port1.onmessage = () => {
      const now = performance.now();
      if (now - lastFrameTime < 1000 / 60) {
        frameChannel.port2.postMessage(0);
        return;
      }
      lastFrameTime = now;
      frameScheduled = false;
      const pending = [...frameCallbacks.values()];
      frameCallbacks.clear();
      for (const callback of pending) callback(now);
    };
    window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
      const id = ++nextFrameId;
      frameCallbacks.set(id, callback);
      scheduleFrame();
      return id;
    };
    window.cancelAnimationFrame = (id: number): void => {
      frameCallbacks.delete(id);
    };

    const lines: string[] = [];
    Object.defineProperty(window, '__smbcPipeDebugLines', { value: lines, configurable: true });
    const originalFillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text: string, ...args: [number, number, number?]) {
      const value = String(text);
      if (value.startsWith('DEBUG ')) lines.length = 0;
      if (lines.length < 20 && (lines.length > 0 || value.startsWith('DEBUG '))) lines.push(value);
      return originalFillText.call(this, text, ...args);
    };

    const events: string[] = [];
    Object.defineProperty(window, '__smbcPipeTrackEvents', { value: events, configurable: true });
    const originalPostMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: unknown, ...transfer: Transferable[]) {
      const data = message as { type?: string; slot?: string; track?: number };
      if (['start', 'pause', 'resume', 'stop', 'seek'].includes(data?.type ?? '')) {
        events.push(`${data.type}:${data.slot}${data.track === undefined ? '' : `:${data.track}`}`);
      }
      return originalPostMessage.call(this, message, ...transfer);
    };

    const NativeWorker = window.Worker;
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      value: new Proxy(NativeWorker, {
        construct(target, args) {
          const worker = Reflect.construct(target, args) as Worker;
          Object.defineProperty(window, '__smbcPipeWorker', { value: worker, configurable: true });
          worker.addEventListener('message', (event: MessageEvent) => {
            const data = event.data as { type?: string; slot?: string; error?: string };
            if (data?.type === 'track-ended') events.push(`ended:${data.slot}`);
            if (data?.type === 'error') events.push(`error:${data.error ?? 'unknown'}`);
          });
          return worker;
        },
      }),
    });
  });

  await page.goto('/?debug', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /Level Select/ }).click();
  await page.getByRole('button', { name: '6-2', exact: true }).click();
  await page.locator('button[aria-label="Mario"]:visible').first().click();
  // The level-intro banner is transient under the throttled remote renderer;
  // confirm gameplay from the live canvas debug state instead of its DOM text.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  await page.bringToFront();

  const debug = async (): Promise<PipeDebugState | null> => page.evaluate(() => {
    const lines = (window as Window).__smbcPipeDebugLines ?? [];
    const areaLine = lines.find((line) => /smb 6-2\//i.test(line));
    const posLine = lines.find((line) => line.startsWith('POS '));
    const groundLine = lines.find((line) => line.startsWith('GROUND='));
    const velocityLine = lines.find((line) => line.startsWith('VEL '));
    if (!areaLine || !posLine || !groundLine || !velocityLine) return null;
    const position = posLine.match(/x=([\d.-]+) y=([\d.-]+)/);
    const velocity = velocityLine.match(/vx=([\d.-]+) vy=([\d.-]+)/);
    if (!position || !velocity) return null;
    return {
      area: areaLine.match(/smb 6-2\/([^ ]+)/i)?.[1] ?? '',
      mode: areaLine.match(/mode=([^ ]+)/)?.[1] ?? '',
      pipeState: areaLine.match(/pipe=([^ ]+)/)?.[1] ?? '',
      x: Number(position[1]),
      y: Number(position[2]),
      vx: Number(velocity[1]),
      vy: Number(velocity[2]),
      onGround: groundLine.includes('GROUND=true'),
      lines: [...lines],
    };
  });

  await expect.poll(async () => (await debug())?.area, { timeout: 20_000 }).toBe('a');
  const initial = await debug();
  expect(initial).not.toBeNull();
  await page.evaluate(() => { (window as Window).__smbcPipeTrackEvents!.length = 0; });

  // SMB 6-2 main area A: the vertical bonus pipe is row 9 / column 19.
  // Run to its approach point, jump onto its real top collision surface, then enter Down.
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ShiftLeft');
  await expect.poll(async () => (await debug())?.x ?? 0, {
    timeout: 10_000,
    intervals: [16, 32, 50],
  }).toBeGreaterThan(520);
  await expect.poll(async () => (await debug())?.onGround ?? false, { timeout: 2_000 }).toBe(true);
  await page.keyboard.down('x');
  await page.waitForTimeout(500);
  await page.keyboard.up('x');
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ShiftLeft');
  await expect.poll(async () => {
    const state = await debug();
    return Boolean(state?.onGround && Math.abs((state?.y ?? 0) - 288) < 10 && Math.abs((state?.x ?? 0) - 640) < 28);
  }, { timeout: 5_000, message: 'Mario should land on the real SMB 6-2 pipe at x=640 / y=288; debug: ' + JSON.stringify(await debug()) }).toBe(true);

  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowDown');

  await expect.poll(async () => (await debug())?.area, {
    timeout: 5_000,
    message: 'The real pipe should transition from SMB 6-2 area a to area b; debug: ' + JSON.stringify(await debug()),
  }).toBe('b');
  await page.waitForTimeout(600);

  const events = () => page.evaluate(() => (window as Window).__smbcPipeTrackEvents ?? []);
  const getPosition = (slot: 'primary' | 'secondary', requestId: string) => page.evaluate(
    ({ targetSlot, id }) => new Promise<number>((resolve, reject) => {
      const worker = (window as Window).__smbcPipeWorker;
      if (!worker) {
        reject(new Error('GME worker reference is unavailable'));
        return;
      }
      const timeout = window.setTimeout(() => {
        worker.removeEventListener('message', onMessage);
        reject(new Error(`GME position request timed out: ${id}`));
      }, 3_000);
      const onMessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; requestId?: string; positionMs?: number; error?: string };
        if (data.requestId !== id) return;
        window.clearTimeout(timeout);
        worker.removeEventListener('message', onMessage);
        if (data.type === 'position' && typeof data.positionMs === 'number') resolve(data.positionMs);
        else reject(new Error(data.error ?? `Unexpected GME position response: ${data.type}`));
      };
      worker.addEventListener('message', onMessage);
      worker.postMessage({ type: 'tell', slot: targetSlot, requestId: id });
    }),
    { targetSlot: slot, id: requestId },
  );
  await expect.poll(async () => events(), { timeout: 15_000 }).toContain('pause:primary');
  await expect.poll(async () => events().then((items) => items.some((item) => item.startsWith('start:secondary'))), {
    timeout: 15_000,
  }).toBe(true);

  const enteringSequence = await events();
  const primaryPause = enteringSequence.indexOf('pause:primary');
  const secondaryStart = enteringSequence.findIndex((item) => item.startsWith('start:secondary'));
  expect(primaryPause).toBeGreaterThanOrEqual(0);
  expect(secondaryStart).toBeGreaterThan(primaryPause);
  expect(enteringSequence.some((item) => item.startsWith('error:'))).toBe(false);
  const primaryPositionBeforeReturn = await getPosition('primary', 'pipe-primary-before-return');
  expect(primaryPositionBeforeReturn).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  const primaryPositionWhilePaused = await getPosition('primary', 'pipe-primary-still-paused');
  expect(primaryPositionWhilePaused).toBe(primaryPositionBeforeReturn);

  // The matching horizontal pipe in area B is at x=416, row 10. The spawn
  // anchor is x=448; walk left until Mario's center aligns, then enter Right.
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await debug())?.x ?? Infinity, {
    timeout: 3_000,
    message: 'Mario should reach the horizontal pipe alignment window; debug: ' + JSON.stringify(await debug()),
  }).toBeLessThan(416);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await debug())?.area, {
    timeout: 8_000,
    message: 'The real horizontal return pipe should restore SMB 6-2 area a; debug: ' + JSON.stringify(await debug()),
  }).toBe('a');
  await page.keyboard.up('ArrowRight');

  await expect.poll(async () => events(), { timeout: 10_000 }).toContain('resume:primary');
  const returnSequence = await events();
  const primaryPositionAfterReturn = await getPosition('primary', 'pipe-primary-after-return');
  expect(primaryPositionAfterReturn).toBeGreaterThanOrEqual(primaryPositionWhilePaused);
  expect(
    primaryPositionAfterReturn - primaryPositionWhilePaused,
    `Primary GME position should continue rather than restart (${primaryPositionWhilePaused}ms -> ${primaryPositionAfterReturn}ms)`,
  ).toBeLessThan(2_000);
  const primaryResume = returnSequence.lastIndexOf('resume:primary');
  const secondaryPause = returnSequence.lastIndexOf('pause:secondary');
  // The original same-level loop-point path resumes the main player before
  // pausing the secondary player; preserve that distinct transition ordering.
  expect(primaryResume).toBeGreaterThanOrEqual(0);
  expect(secondaryPause).toBeGreaterThan(primaryResume);
  expect(returnSequence.some((item) => item.startsWith('start:primary'))).toBe(false);
  expect(returnSequence.some((item) => item.startsWith('error:'))).toBe(false);
});
