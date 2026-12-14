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
