import { expect, test } from '@playwright/test';

test('gameplay music produces a non-silent Web Audio signal', async ({ page }) => {
  await page.addInitScript(() => {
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
});

test('100-second warning waits for the original cue to end before starting hurry music', async ({ page }) => {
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
      if (data?.type === 'start') events.push(`start:${data.slot}:${data.track}`);
      return originalPostMessage.call(this, message, ...transfer);
    };

    const NativeWorker = window.Worker;
    Object.defineProperty(window, 'Worker', {
      configurable: true,
      value: new Proxy(NativeWorker, {
        construct(target, args) {
          const worker = Reflect.construct(target, args) as Worker;
          worker.addEventListener('message', (event: MessageEvent) => {
            const data = event.data as { type?: string; slot?: string };
            if (data?.type === 'track-ended') events.push(`ended:${data.slot}`);
          });
          return worker;
        },
      }),
    });
  });

  page.setDefaultTimeout(45_000);
  test.setTimeout(90_000);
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
  await expect.poll(async () => events(), { timeout: 75_000 }).toContain('start:primary:8');
  await expect.poll(async () => events(), { timeout: 75_000 }).toContain('ended:primary');

  const sequence = await events();
  const warningStart = sequence.indexOf('start:primary:8');
  const warningEnd = sequence.indexOf('ended:primary', warningStart + 1);
  const hurryStart = sequence.findIndex((event, index) =>
    index > warningEnd && event.startsWith('start:primary:')
  );

  expect(warningStart).toBeGreaterThanOrEqual(0);
  expect(warningEnd).toBeGreaterThan(warningStart);
  expect(hurryStart).toBeGreaterThan(warningEnd);
  expect(sequence[hurryStart]).not.toBe('start:primary:8');
});
