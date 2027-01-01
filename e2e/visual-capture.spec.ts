import { expect, test } from '@playwright/test';
import type { GameSettingsState } from '../src/types';

test.setTimeout(90_000);

const character = process.env.SMBC_VISUAL_CHARACTER === 'bass' ? 'bass' : 'megaman';
const characterLabel = character === 'bass' ? 'Bass' : 'Mega Man';

test('captures deterministic idle, walk and walk-jump reference frames', async ({ page }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(20_000);
  page.setDefaultNavigationTimeout(60_000);

  await page.addInitScript((selectedCharacter) => {
    const key = 'smbc_settings_v3';
    const current = JSON.parse(localStorage.getItem(key) || '{}') as Partial<GameSettingsState>;
    localStorage.setItem(key, JSON.stringify({
      ...current,
      mapSkin: 0,
      randomMapSkin: false,
      perCharSkin: { ...(current.perCharSkin || {}), [selectedCharacter]: 0 },
    }));
  }, character);

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.locator(`button[aria-label="${characterLabel}"]:visible`).first().click();

  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(500);
  const output = (pose: string) => `test-results/visual-port/${character}-${pose}.png`;

  await canvas.screenshot({ path: output('idle') });

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(420);
  await canvas.screenshot({ path: output('walk') });

  await page.keyboard.down('x');
  await page.waitForTimeout(160);
  await page.keyboard.up('x');
  await canvas.screenshot({ path: output('walk-jump') });
  await page.keyboard.up('ArrowRight');
});
