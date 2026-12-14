import { expect, test } from '@playwright/test';

test('application boots and mounts its main interface', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  // Wait for document scripts; UI assertions below verify the app is mounted.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Super Mario Bros\. Crossover/);
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.locator('#root').locator('canvas, button, [role="button"]').first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('can launch a Mario run from the title screen', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.setDefaultTimeout(15_000);

  // The following locators wait for the interactive title UI after DOM readiness.
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.locator('button[aria-label="Mario"]:visible').first().click();

  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();
  await expect(page.locator('canvas').first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});
