import { expect, test } from '@playwright/test';
import type { GameSettingsState } from '../src/types';
import { DEFAULT_KEY_MAPPINGS } from '../src/engine/menuState';

const character = process.env.SMBC_VISUAL_CHARACTER === 'bass' ? 'bass' : 'megaman';
const characterLabel = character === 'bass' ? 'Bass' : 'Mega Man';

test('captures deterministic idle, walk and walk-jump reference frames', async ({ page }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(20_000);
  page.setDefaultNavigationTimeout(60_000);

  // The renderer intentionally falls back to a colored rectangle when extracted
  // sprite metadata is absent. Do not let that degraded state pass as a visual
  // capture of the original character.
  const spritesResponse = await page.request.get('/assets/extracted/sprites-manifest.json');
  test.skip(
    !spritesResponse.ok() || !spritesResponse.headers()['content-type']?.includes('application/json'),
    'Extracted sprite assets are unavailable in this checkout.',
  );
  const sprites = await spritesResponse.json() as Record<string, unknown>;
  test.skip(!sprites.MegaMan || !sprites.MegaManArm, 'Mega Man sprite clips are missing from the extracted manifest.');

  const assetsResponse = await page.request.get('/assets/extracted/assets-manifest.json');
  test.skip(
    !assetsResponse.ok() || !assetsResponse.headers()['content-type']?.includes('application/json'),
    'Extracted bitmap assets are unavailable in this checkout.',
  );
  const assets = await assetsResponse.json() as { bmd?: Record<string, string> };
  test.skip(!assets.bmd?.MegaMan000, 'Mega Man bitmap sheet is missing from the extracted asset manifest.');

  await page.addInitScript(({ selectedCharacter, keyMappings }) => {
    localStorage.setItem('smbc_key_mappings_v3', JSON.stringify(keyMappings));
    const key = 'smbc_settings_v3';
    const current = JSON.parse(localStorage.getItem(key) || '{}') as Partial<GameSettingsState>;
    localStorage.setItem(key, JSON.stringify({
      ...current,
      mapSkin: 0,
      randomMapSkin: false,
      perCharSkin: { ...(current.perCharSkin || {}), [selectedCharacter]: 0 },
    }));
  }, { selectedCharacter: character, keyMappings: DEFAULT_KEY_MAPPINGS });

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /New Game/ }).click();
  await page.getByRole('button', { name: /Choose Character/ }).click();
  await page.locator('button[aria-label="' + characterLabel + '"]:visible').first().click();

  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(500);
  const output = (pose: string) => 'test-results/visual-port/' + character + '-' + pose + '.png';

  await canvas.screenshot({ path: output('idle') });

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(420);
  await canvas.screenshot({ path: output('walk') });

  await page.keyboard.down('z');
  await page.waitForTimeout(160);
  await page.keyboard.up('z');
  await canvas.screenshot({ path: output('walk-jump') });
  await page.keyboard.up('ArrowRight');
});
