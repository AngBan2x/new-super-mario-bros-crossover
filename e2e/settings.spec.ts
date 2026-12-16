import { expect, test, type Page } from '@playwright/test';

async function openGameUi(page: Page): Promise<void> {
  await page.getByText(/Click screen or press any key to begin/i).click();
  await expect(page.getByRole('button', { name: 'Options' })).toBeVisible();
}

test('Attack Strength cycles through the source options and persists across reloads', async ({ page }) => {
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(30_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await openGameUi(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();

  await expect(page.getByText('Normal', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous Attack Strength' }).click();
  await expect(page.getByText('Weak', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous Attack Strength' }).click();
  await expect(page.getByText('Very Weak', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous Attack Strength' }).click();
  await expect(page.getByText('Very Strong', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next Attack Strength' }).click();
  await expect(page.getByText('Very Weak', { exact: true })).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('smbc_settings_v3') || '{}'));
  expect(saved.attackStrength).toBe('veryWeak');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openGameUi(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();
  await expect(page.getByText('Very Weak', { exact: true })).toBeVisible();
});
