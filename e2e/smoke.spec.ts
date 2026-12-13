import { expect, test } from '@playwright/test';

test('application boots and mounts its main interface', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle(/Super Mario Bros\. Crossover/);
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page.locator('#root').locator('canvas, button, [role="button"]').first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test('can launch a Mario run and pause/resume it', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.setDefaultTimeout(15_000);

  await page.goto('/');
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.getByRole('button', { name: 'Mario' }).click();
  await page.getByRole('button', { name: 'Confirm' }).click();

  const preLevel = page.getByText(/^WORLD\\s+\\S+$/);
  await expect(preLevel).toBeVisible();
  await preLevel.click();
  await expect(preLevel).toBeHidden();

  await page.keyboard.press('Enter');
  const resumeButton = page.getByRole('button', { name: 'Resume Game' });
  await expect(resumeButton).toBeVisible();

  await page.keyboard.press('Enter');
  await expect(resumeButton).toBeHidden();
  await expect(page.locator('canvas').first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});
