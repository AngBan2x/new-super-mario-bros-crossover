import { expect, test } from '@playwright/test';
import { hasExtractedOriginalAssets, originalAssetsSkipReason } from './support/original-assets';

test('gameplay music uses the original 44.1 kHz rate and produces a non-silent Web Audio signal', async ({ page }) => {
  test.skip(
    !hasExtractedOriginalAssets('music/733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf'),
    originalAssetsSkipReason,
  );
  await page.addInitScript(() => {
    const sampleRates: number[] = [];
    Object.defineProperty(window, '__smbcGmeSampleRates', { value: sampleRates, configurable: true });
    const originalWorkerPostMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: unknown, ...transfer: Transferable[]) {
      const data = message as { type?: string; sampleRate?: number };
      if (data?.type === 'init') sampleRates.push(data.sampleRate ?? -1);
      return originalWorkerPostMessage.call(this, message, ...transfer);
    };

    const originalConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination: AudioNode | AudioParam, ...args: unknown[]) {
      if (
        typeof AudioWorkletNode !== 'undefined' &&
        this instanceof AudioWorkletNode &&
        destination === this.context.destination &&
        !('__smbcAudioAnalyser' in window)
      ) {
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 2048;
        const result = originalConnect.call(this, analyser);
        originalConnect.call(analyser, destination as AudioNode);
        Object.defineProperty(window, '__smbcAudioAnalyser', { value: analyser, configurable: true });
        return result;
      }
      return originalConnect.call(this, destination as AudioNode, ...(args as []));
    };
  });

  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(30_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.locator('button[aria-label="Mario"]:visible').first().click();

  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  await expect.poll(async () => page.evaluate(() => {
    const analyser = (window as Window & { __smbcAudioAnalyser?: AnalyserNode }).__smbcAudioAnalyser;
    if (!analyser) return null;
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    const sumSquares = samples.reduce((sum, sample) => sum + sample * sample, 0);
    return Math.sqrt(sumSquares / samples.length);
  }), { timeout: 15_000, message: 'GME audio output should contain a non-silent signal' }).toBeGreaterThan(0.0001);

  const sampleRates = await page.evaluate(() =>
    (window as Window & { __smbcGmeSampleRates?: number[] }).__smbcGmeSampleRates ?? []
  );
  expect(sampleRates).toContain(44_100);
});

test('100-second warning waits for the original cue to end before starting hurry music', async ({ page }) => {
  test.skip(
    !hasExtractedOriginalAssets('music/733-com.explodingRabbit.cross.games.GameSuperMarioBros_NSF.nsf'),
    originalAssetsSkipReason,
  );
  await page.addInitScript(() => {
    const originalRequestAnimationFrame = window.requestAnimationFrame.bind(window);
    let syntheticTime = performance.now();
    window.requestAnimationFrame = (callback) => originalRequestAnimationFrame(() => {
      syntheticTime += 45;
      callback(syntheticTime);
    });

    const events: string[] = [];
    Object.defineProperty(window, '__smbcTrackEvents', { value: events, configurable: true });

    const originalPostMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: unknown, ...transfer: Transferable[]) {
      const data = message as { type?: string; slot?: string; track?: number };
      if (['start', 'pause', 'resume', 'seek', 'stop'].includes(data?.type ?? '')) {
        events.push(`${data.type}:${data.slot}${data.track === undefined ? '' : `:${data.track}`}`);
      }
      if (data?.type === 'start' && data.track === 8) {
        window.setTimeout(() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          window.setTimeout(() => {
            window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
          }, 100);
        }, 0);
      }
      return originalPostMessage.call(this, message, ...transfer);
    };

    const NativeWorker = window.Worker;
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      value: new Proxy(NativeWorker, {
        construct(target, args) {
          const worker = Reflect.construct(target, args) as Worker;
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

  page.setDefaultTimeout(45_000);
  test.setTimeout(150_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.locator('button[aria-label="Mario"]:visible').first().click();

  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  const events = () => page.evaluate(() =>
    (window as Window & { __smbcTrackEvents?: string[] }).__smbcTrackEvents ?? []
  );
  await expect.poll(async () => events(), { timeout: 130_000 }).toContain('start:primary:8');

  await expect.poll(async () => events()).toContain('pause:primary');
  await page.waitForTimeout(1_000);
  expect(await events()).not.toContain('ended:primary');

  await page.keyboard.press('Enter');
  await expect.poll(async () => events()).toContain('resume:primary');
  await expect.poll(async () => events(), { timeout: 130_000 }).toContain('ended:primary');

  const sequence = await events();
  const warningStart = sequence.indexOf('start:primary:8');
  const pause = sequence.indexOf('pause:primary', warningStart + 1);
  const resume = sequence.indexOf('resume:primary', pause + 1);
  const warningEnd = sequence.indexOf('ended:primary', resume + 1);
  const hurryStart = sequence.findIndex((event, index) =>
    index > warningEnd && event.startsWith('start:primary:')
  );

  expect(warningStart).toBeGreaterThanOrEqual(0);
  expect(pause).toBeGreaterThan(warningStart);
  expect(resume).toBeGreaterThan(pause);
  expect(warningEnd).toBeGreaterThan(resume);
  expect(hurryStart).toBeGreaterThan(warningEnd);
  expect(sequence.filter((event) => event === 'start:primary:8')).toHaveLength(1);
  expect(sequence.some((event) => event.startsWith('error:'))).toBe(false);
  expect(sequence[hurryStart]).not.toBe('start:primary:8');
});


test('SNES 100-second warning ends before the hurry track starts', async ({ page }) => {
  test.skip(
    !hasExtractedOriginalAssets('music/446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc'),
    originalAssetsSkipReason,
  );
  await page.addInitScript(() => {
    const originalRequestAnimationFrame = window.requestAnimationFrame.bind(window);
    let syntheticTime = performance.now();
    window.requestAnimationFrame = (callback) => originalRequestAnimationFrame(() => {
      syntheticTime += 45;
      callback(syntheticTime);
    });

    const events: string[] = [];
    let warningBankRequested = false;
    let pauseNextWarningStart = false;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      const response = await originalFetch(input, init);
      if (url.includes('TimeUpWarningData.spc')) warningBankRequested = true;
      return response;
    };
    Object.defineProperty(window, '__smbcSnesTrackEvents', { value: events, configurable: true });

    const originalPostMessage = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message: unknown, ...transfer: Transferable[]) {
      const data = message as { type?: string; slot?: string; track?: number; bytes?: ArrayBuffer };
      if (data?.type === 'load' && data.bytes instanceof ArrayBuffer) {
        const signature = new TextDecoder().decode(new Uint8Array(data.bytes, 0, 4));
        if (signature === 'SNES') {
          events.push(warningBankRequested ? `load-spc-warning:${data.slot}` : `load-spc:${data.slot}`);
          if (warningBankRequested) {
            pauseNextWarningStart = true;
            warningBankRequested = false;
          }
        }
      }
      if (['start', 'pause', 'resume'].includes(data?.type ?? '')) {
        events.push(`${data.type}:${data.slot}${data.track === undefined ? '' : `:${data.track}`}`);
      }
      if (data?.type === 'start' && data.slot === 'primary' && pauseNextWarningStart) {
        pauseNextWarningStart = false;
        window.setTimeout(() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          window.setTimeout(() => {
            window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
          }, 100);
        }, 0);
      }
      return originalPostMessage.call(this, message, ...transfer);
    };

    const NativeWorker = window.Worker;
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      value: new Proxy(NativeWorker, {
        construct(target, args) {
          const worker = Reflect.construct(target, args) as Worker;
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

  const warningRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('446-com.explodingRabbit.cross.games.GameSuperMarioBrosSnes_TimeUpWarningData.spc')) {
      warningRequests.push(request.url());
    }
  });

  page.setDefaultTimeout(45_000);
  page.setDefaultNavigationTimeout(30_000);
  test.setTimeout(180_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();

  await page.getByRole('button', { name: /Options/ }).click();
  await page.getByRole('button', { name: /Skins/ }).click();
  await page.getByRole('button', { name: /Character Skins/ }).click();
  await page.getByRole('button', { name: 'Mario', exact: true }).click();
  await page.getByRole('button', { name: /All-Stars 16-Bit/ }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();

  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.locator('button[aria-label="Mario"]:visible').first().click();

  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  const events = () => page.evaluate(() =>
    (window as Window & { __smbcSnesTrackEvents?: string[] }).__smbcSnesTrackEvents ?? []
  );
  await expect.poll(async () => warningRequests.length, { timeout: 130_000 }).toBeGreaterThan(0);
  await expect.poll(async () => events(), { timeout: 130_000 }).toContain('load-spc-warning:primary');
  await expect.poll(async () => events(), { timeout: 130_000 }).toContain('pause:primary');
  await page.waitForTimeout(1_000);
  expect(await events()).not.toContain('ended:primary');
  await page.keyboard.press('Enter');
  await expect.poll(async () => events()).toContain('resume:primary');
  await expect.poll(async () => events(), { timeout: 130_000 }).toContain('ended:primary');

  const sequence = await events();
  const warningEnd = sequence.indexOf('ended:primary');
  const warningLoad = sequence.lastIndexOf('load-spc-warning:primary', warningEnd);
  const warningStart = sequence.indexOf('start:primary:0', warningLoad + 1);
  const pause = sequence.indexOf('pause:primary', warningStart + 1);
  const resume = sequence.indexOf('resume:primary', pause + 1);
  const hurryStart = sequence.findIndex((event, index) =>
    index > warningEnd && event === 'start:primary:0'
  );

  expect(warningRequests.some((url) => url.includes('TimeUpWarningData.spc'))).toBe(true);
  expect(warningLoad).toBeGreaterThanOrEqual(0);
  expect(warningStart).toBeGreaterThan(warningLoad);
  expect(pause).toBeGreaterThan(warningStart);
  expect(resume).toBeGreaterThan(pause);
  expect(warningEnd).toBeGreaterThan(resume);
  expect(hurryStart).toBeGreaterThan(warningEnd);
  expect(sequence.filter((event) => event === 'pause:primary')).toHaveLength(1);
  expect(sequence.some((event) => event.startsWith('error:'))).toBe(false);
});
