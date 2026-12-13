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
