import { expect, test } from '@playwright/test';

test('Attack Strength cycles through the source options and persists across reloads', async ({ page }) => {
  page.setDefaultTimeout(15_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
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
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();
  await expect(page.getByText('Very Weak', { exact: true })).toBeVisible();
});
