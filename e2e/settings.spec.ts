import { expect, test, type Page } from '@playwright/test';

async function openGameUi(page: Page): Promise<void> {
  const optionsButton = page.getByRole('button', { name: 'Options' });
  // A full reload can restore the last settings submenu instead of the boot prompt.
  const generalOptions = page.getByRole('heading', { name: 'GENERAL OPTIONS' });
  if (await generalOptions.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(optionsButton).toBeVisible();
    return;
  }
  if (await optionsButton.isVisible().catch(() => false)) return;
  // Wait for the title screen specifically; the earlier boot-logo prompt only advances to the disclaimer.
  await page.getByText(/Click screen or press any key to begin/i).click();
  await expect(optionsButton).toBeVisible();
}

test('Mega Man and Bass Classic Mode weapon preferences cycle and persist across reloads', async ({ page }) => {
  // The first browser navigation can pay the cold Vite module-graph transform cost on the Windows runner.
  test.setTimeout(60_000);
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(60_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await openGameUi(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();

  await expect(page.getByText('Metal Blade', { exact: true })).toBeVisible();
  await expect(page.getByText('Water Shield', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next Mega Man Classic Weapon' }).click();
  await page.getByRole('button', { name: 'Next Bass Classic Weapon' }).click();
  await expect(page.getByText('Hard Knuckle', { exact: true })).toBeVisible();
  await expect(page.getByText('Screw Crusher', { exact: true })).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('smbc_settings_v3') || '{}'));
  expect(saved.megaManWeapon).toBe('hard_knuckle');
  expect(saved.bassWeapon).toBe('screw_crusher');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openGameUi(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();
  await expect(page.getByText('Hard Knuckle', { exact: true })).toBeVisible();
  await expect(page.getByText('Screw Crusher', { exact: true })).toBeVisible();
});

test('Samus Classic Mode beam preference cycles and persists across reloads', async ({ page }) => {
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(30_000);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await openGameUi(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();

  await expect(page.getByText('Wave Beam', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next Samus Classic Weapon' }).click();
  await expect(page.getByText('Ice Beam', { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('smbc_settings_v3') || '{}'));
  expect(saved.samusWeapon).toBe('ice_beam');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await openGameUi(page);
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: /General/ }).click();
  await expect(page.getByText('Ice Beam', { exact: true })).toBeVisible();
});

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
