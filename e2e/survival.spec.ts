import { expect, test } from '@playwright/test';

test('Survival starts in revival selection and charges exactly one life', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.setDefaultTimeout(15_000);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();

  for (let i = 0; i < 3; i += 1) {
    await page.getByRole('button', { name: 'Next Game Mode' }).click();
  }
  await expect(page.getByText('Survival', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Choose Character/ }).click();

  await expect(page.getByText(/REVIVE A HERO · COST 1 LIFE/)).toBeVisible();
  await page.locator('button[aria-label="Mario"]:visible').first().click();

  const savedRun = await page.evaluate(() => {
    const raw = localStorage.getItem('smbc_saved_run_v3');
    return raw ? JSON.parse(raw) : null;
  });

  expect(savedRun?.gameMode).toBe('survival');
  expect(savedRun?.lives).toBe(4);
  expect(savedRun?.survivalState?.roster?.mario).toBe('alive');
  expect(savedRun?.survivalState?.revivalAvailable).toBe(false);

  await expect(page.getByText(/^WORLD\s+\S+$/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test('Survival revival preserves lives when Infinite Lives is enabled', async ({ page }) => {
  page.setDefaultTimeout(15_000);
  await page.addInitScript(() => {
    const raw = localStorage.getItem('smbc_settings_v3');
    const settings = raw ? JSON.parse(raw) : {};
    settings.gameMode = 'survival';
    settings.cheats = { ...(settings.cheats ?? {}), infiniteLives: true };
    localStorage.setItem('smbc_settings_v3', JSON.stringify(settings));
  });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await expect(page.getByText('Survival', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await expect(page.getByText(/REVIVE A HERO · COST 1 LIFE/)).toBeVisible();
  await page.locator('button[aria-label="Mario"]:visible').first().click();

  const savedRun = await page.evaluate(() => {
    const raw = localStorage.getItem('smbc_saved_run_v3');
    return raw ? JSON.parse(raw) : null;
  });
  expect(savedRun?.gameMode).toBe('survival');
  expect(savedRun?.lives).toBe(5);
  expect(savedRun?.survivalState?.roster?.mario).toBe('alive');
  expect(savedRun?.survivalState?.revivalAvailable).toBe(false);
});
