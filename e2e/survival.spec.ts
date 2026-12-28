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

  await expect(page.getByText(/REVIVE OR POWER UP · COST 1 LIFE/)).toBeVisible();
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
  await expect(page.getByText(/REVIVE OR POWER UP · COST 1 LIFE/)).toBeVisible();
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


test('Survival death returns to living-character selection without spending a life', async ({ page }) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(45_000);
  await page.addInitScript(() => {
    const characters = ['mario', 'luigi', 'link', 'megaman', 'bass', 'samus', 'simon', 'bill', 'ryu', 'sophia'];
    const roster = Object.fromEntries(characters.map((id) => [id, id === 'mario' || id === 'luigi' ? 'alive' : 'fallen']));
    localStorage.setItem('smbc_saved_run_v3', JSON.stringify({
      campaignId: 'smb',
      levelId: '1-1',
      character: 'mario',
      score: 0,
      coins: 0,
      lives: 5,
      difficulty: 'normal',
      gameMode: 'survival',
      powerupMode: 'modern',
      mapSkin: 0,
      survivalState: { roster, enabledCharacters: characters, revivalAvailable: false },
      savedAt: new Date().toISOString(),
    }));
  });

  const campaignResponse = page.waitForResponse(response => response.url().includes('levelDataSmb') && response.ok());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await campaignResponse;
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /Load Game \(1-1\)/ }).click();
  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  await page.keyboard.down('ArrowRight');
  try {
    await expect(page.getByRole('button', { name: 'Luigi' })).toBeVisible({ timeout: 30_000 });
  } finally {
    await page.keyboard.up('ArrowRight');
  }

  const savedRun = await page.evaluate(() => {
    const raw = localStorage.getItem('smbc_saved_run_v3');
    return raw ? JSON.parse(raw) : null;
  });
  expect(savedRun?.gameMode).toBe('survival');
  expect(savedRun?.lives).toBe(5);
  expect(savedRun?.survivalState?.roster?.mario).toBe('fallen');
  expect(savedRun?.survivalState?.roster?.luigi).toBe('alive');
});


test('Survival strengthens a living character with two source-priority pickups', async ({ page }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(45_000);
  await page.addInitScript(() => {
    const characters = ['mario', 'luigi', 'link', 'megaman', 'bass', 'samus', 'simon', 'bill', 'ryu', 'sophia'];
    const roster = Object.fromEntries(characters.map((id) => [id, id === 'mario' || id === 'luigi' ? 'alive' : 'fallen']));
    localStorage.setItem('smbc_saved_run_v3', JSON.stringify({
      campaignId: 'smb',
      levelId: '1-1',
      character: 'mario',
      score: 0,
      coins: 0,
      lives: 5,
      difficulty: 'normal',
      gameMode: 'survival',
      powerupMode: 'modern',
      mapSkin: 0,
      survivalState: { roster, enabledCharacters: characters, revivalAvailable: true },
      savedAt: new Date().toISOString(),
    }));
  });

  const campaignResponse = page.waitForResponse(response => response.url().includes('levelDataSmb') && response.ok());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await campaignResponse;
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /Load Game \(1-1\)/ }).click();
  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  await page.keyboard.down('ArrowRight');
  try {
    await expect(page.getByRole('button', { name: 'Luigi' })).toBeVisible({ timeout: 30_000 });
  } finally {
    await page.keyboard.up('ArrowRight');
  }

  await expect(page.getByText(/REVIVE OR POWER UP · COST 1 LIFE/)).toBeVisible();
  await page.locator('button[aria-label="Luigi"]:visible').first().click();

  const savedRun = await page.evaluate(() => {
    const raw = localStorage.getItem('smbc_saved_run_v3');
    return raw ? JSON.parse(raw) : null;
  });
  expect(savedRun?.character).toBe('luigi');
  expect(savedRun?.lives).toBe(4);
  expect(savedRun?.survivalState?.pendingUpgradePickups?.luigi).toEqual(['mushroom', 'fireFlower']);
  expect(savedRun?.survivalState?.upgradeProgress?.luigi?.obtained).toEqual(expect.arrayContaining(['mushroom', 'fireFlower']));
});

test('Survival enters Game Over when the final living character falls', async ({ page }) => {
  test.setTimeout(60_000);
  page.setDefaultTimeout(45_000);
  await page.addInitScript(() => {
    const characters = ['mario', 'luigi', 'link', 'megaman', 'bass', 'samus', 'simon', 'bill', 'ryu', 'sophia'];
    const roster = Object.fromEntries(characters.map((id) => [id, id === 'mario' ? 'alive' : 'fallen']));
    localStorage.setItem('smbc_saved_run_v3', JSON.stringify({
      campaignId: 'smb',
      levelId: '1-1',
      character: 'mario',
      score: 0,
      coins: 0,
      lives: 5,
      difficulty: 'normal',
      gameMode: 'survival',
      powerupMode: 'modern',
      mapSkin: 0,
      survivalState: { roster, enabledCharacters: characters, revivalAvailable: false },
      savedAt: new Date().toISOString(),
    }));
  });

  const campaignResponse = page.waitForResponse(response => response.url().includes('levelDataSmb') && response.ok());
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await campaignResponse;
  await page.getByText(/Click screen or press any key to begin/i).click();
  await page.getByRole('button', { name: /Load Game \(1-1\)/ }).click();
  const preLevel = page.getByText(/^WORLD\s+\S+$/);
  await expect(preLevel).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(preLevel).toBeHidden();

  await page.keyboard.down('ArrowRight');
  try {
    await expect(page.getByRole('heading', { name: 'GAME OVER' })).toBeVisible({ timeout: 30_000 });
  } finally {
    await page.keyboard.up('ArrowRight');
  }

  const savedRun = await page.evaluate(() => {
    const raw = localStorage.getItem('smbc_saved_run_v3');
    return raw ? JSON.parse(raw) : null;
  });
  expect(savedRun?.gameMode).toBe('survival');
  expect(savedRun?.lives).toBe(5);
  expect(savedRun?.survivalState?.roster?.mario).toBe('fallen');
  expect(Object.values(savedRun?.survivalState?.roster ?? {}).every((status) => status === 'fallen')).toBe(true);
});
