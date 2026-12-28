import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../data/catalog';
import { buildGameStateFromParsedLevel, classifyBushScenery } from '../engine/levels';
import {
  createBlankCustomLevelXml,
  getStoredCellColumn,
  loadCampaignLevels,
  parseLevelDataXml,
  resolveGroundAutoTile,
  sanitizeSmbcXml,
  serializeAreaToXml,
  shouldSpawnWithModifiers,
  tokenToTileKind,
} from '../engine/levelData';
import { SceneryItem, TileData } from '../types';

describe('levelData XML parser & auto-tiler', () => {
  it('loads campaign XML from tracked source assets instead of generated public files', async () => {
    const xml = '<LEVELDATA><LEVEL ID="1-1"><AREA ID="a"><MAP>playerStart,groundNormal]</MAP></AREA></LEVEL></LEVELDATA>';
    const fetchMock = vi.fn().mockImplementation(async () => new Response(xml, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      for (const [campaignId, filename] of [
        ['smb', 'levelDataSmb.xml'],
        ['lostLevels', 'levelDataLostLevels.xml'],
        ['special', 'levelDataSpecial.xml'],
      ] as const) {
        const levels = await loadCampaignLevels(campaignId);
        expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(filename));
        expect(levels.get('1-1')?.areas[0].width).toBe(2);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sanitizes bare && modifiers while keeping valid XML entities intact', () => {
    const raw =
      '<MAP>brick&&ContainedItem=Mushroom&amp;&amp;HideOnDifficulties=Hard</MAP>';
    const clean = sanitizeSmbcXml(raw);
    expect(clean).toBe(
      '<MAP>brick&amp;&amp;ContainedItem=Mushroom&amp;&amp;HideOnDifficulties=Hard</MAP>'
    );
  });

  it('rejects malformed XML instead of silently returning an empty campaign', () => {
    expect(() => parseLevelDataXml('<LEVELDATA><LEVEL ID="1-1"></LEVELDATA>')).toThrow(
      /Invalid SMBC level XML/
    );
  });

  it('parses stacked cell tokens () and && modifiers into Grid rows', () => {
    const xml = `
      <LEVELDATA>
        <LEVEL ID="1-1" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">
          <AREA ID="a" TYPE="normal">
            <MAP>
              0,itemBlock&&ContainedItem=Mushroom,0],
              playerStart,hillMedium()castleSmall,enemyGoomba&&HideOnDifficulties=Easy]
            </MAP>
          </AREA>
        </LEVEL>
      </LEVELDATA>
    `;
    const levels = parseLevelDataXml(xml);
    const lv = levels.get('1-1');
    expect(lv).toBeDefined();
    expect(lv?.time).toBe(400);
    expect(lv?.areas).toHaveLength(1);
    const area = lv!.areas[0];
    expect(area.width).toBe(3);
    expect(area.height).toBe(2);

    const row0 = area.grid[0];
    expect(row0).toHaveLength(1);
    expect(row0[0].token).toBe('itemBlock');
    expect(row0[0].mods.ContainedItem).toBe('Mushroom');
    expect(getStoredCellColumn(row0[0])).toBe(1);

    const row1 = area.grid[1];
    expect(row1.map((c) => `${c.token}@${getStoredCellColumn(c)}`)).toEqual([
      'playerStart@0',
      'hillMedium@1',
      'castleSmall@1',
      'enemyGoomba@2',
    ]);
    expect(row1[3].mods.HideOnDifficulties).toBe('easy');
  });

  it('links Pully platforms to adjacent original corner markers', () => {
    const xml = `
      <LEVELDATA>
        <LEVEL ID="1-1" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">
          <AREA ID="a" TYPE="normal">
            <MAP>
              playerStart,0,pullyCornerLeft,0,0,0,0,0,pullyCornerRight],
              0,0,0,0,0,0,0,0,0],
              0,0,movingPlatform&&type=Pully,0,0,0,0,0,movingPlatform&&type=Pully]
            </MAP>
          </AREA>
        </LEVEL>
      </LEVELDATA>
    `;
    const parsed = parseLevelDataXml(xml).get('1-1');
    expect(parsed).toBeDefined();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: parsed!,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    expect(state.platforms).toHaveLength(2);
    expect(state.platforms.map((platform) => platform.platformType)).toEqual(['Pully', 'Pully']);
    // AS3 places the 3-tile clip around its center pivot at cell center.
    expect(state.platforms.map((platform) => platform.x)).toEqual([32, 224]);
    expect(state.platforms.map((platform) => platform.anchorX)).toEqual([64, 256]);
    expect(state.scenery.filter((item) => item.token.toLowerCase().includes('pullycorner')).map((item) => [item.token, item.col])).toEqual([
      ['pullyCornerLeft', 2],
      ['pullyCornerRight', 8],
    ]);
    expect(state.platforms[0].pulleyPartnerId).toBe(state.platforms[1].id);
    expect(state.platforms[1].pulleyPartnerId).toBe(state.platforms[0].id);
    expect(state.platforms[0].pulleyYMid).toBe(64);
  });

  it('keeps the original distinction between Brick MultiCoin blocks and ItemBlock single-coin blocks', () => {
    const xml = `
      <LEVELDATA>
        <LEVEL ID="C-10" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">
          <AREA ID="a" TYPE="normal">
            <MAP>
              playerStart,brick&&ContainedItem=MultiCoin,itemBlock&&ContainedItem=MultiCoin]
            </MAP>
          </AREA>
        </LEVEL>
      </LEVELDATA>
    `;
    const parsed = parseLevelDataXml(xml).get('C-10');
    expect(parsed).toBeDefined();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb', level: parsed!, areaId: 'a', charId: 'mario', settings: DEFAULT_SETTINGS,
    });

    const multiCoinBrick = state.tiles[0][1];
    const singleCoinItemBlock = state.tiles[0][2];
    expect(multiCoinBrick.kind).toBe('brick');
    expect(multiCoinBrick.item).toBe('MultiCoin');
    expect(multiCoinBrick.coinsLeft).toBe(15);
    expect(singleCoinItemBlock.kind).toBe('qblock');
    expect(singleCoinItemBlock.item).toBe('Coin');
    expect(singleCoinItemBlock.coinsLeft).toBe(1);
  });

  it('carries Sophia upgrades already generated by ItemBlocks into the next level', () => {
    const parsed = parseLevelDataXml(createBlankCustomLevelXml('C-9', 24, 15)).get('C-9');
    expect(parsed).toBeDefined();
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: parsed!,
      areaId: 'a',
      charId: 'sophia',
      settings: DEFAULT_SETTINGS,
      carryPlayer: { type: 'sophia', sophiaViewedUpgrades: ['UPG_hover', 'UPG_crusher'] },
    });

    expect(state.player.sophiaViewedUpgrades).toEqual(['UPG_hover', 'UPG_crusher']);
  });

  it('round-trips custom XML creation through parseLevelDataXml & serializeAreaToXml', () => {
    const starter = createBlankCustomLevelXml('C-9', 24, 15);
    const parsed = parseLevelDataXml(starter);
    const level = parsed.get('C-9');
    expect(level).toBeDefined();
    expect(level?.areas[0].width).toBe(24);
    expect(level?.areas[0].height).toBe(15);

    const serialized = serializeAreaToXml('C-9', 350, [
      {
        id: 'a',
        type: 'underGround',
        tokens: [
          ['playerStart', '0', 'brick&&ContainedItem=Coin'],
          ['groundNormal', 'groundNormal', 'groundNormal'],
        ],
      },
    ]);
    const reparsed = parseLevelDataXml(serialized).get('C-9');
    expect(reparsed?.time).toBe(350);
    expect(reparsed?.areas[0].type).toBe('underGround');
    expect(reparsed?.areas[0].grid[0][1].mods.ContainedItem).toBe('Coin');
  });

  it('filters conditional spawns by difficulty and character traits', () => {
    expect(
      shouldSpawnWithModifiers({ HideOnDifficulties: 'easy,normal' }, 'easy', 'mario')
    ).toBe(false);
    expect(
      shouldSpawnWithModifiers({ HideOnDifficulties: 'easy,normal' }, 'hard', 'mario')
    ).toBe(true);
    expect(shouldSpawnWithModifiers({ WideCharacter: 'Hide' }, 'normal', 'sophia')).toBe(
      false
    );
    expect(shouldSpawnWithModifiers({ WideCharacter: 'Hide' }, 'normal', 'mario')).toBe(
      true
    );
    expect(shouldSpawnWithModifiers({ BadSwimmer: 'Show' }, 'normal', 'bill')).toBe(true);
    expect(shouldSpawnWithModifiers({ BadSwimmer: 'Show' }, 'normal', 'mario')).toBe(false);
  });

  it('resolves SimpleGround 8-neighbor auto-tiling variants accurately', () => {
    const emptyTile = (): TileData => ({ kind: 'empty', token: '0', mods: {} });
    const groundTile = (): TileData => ({ kind: 'ground', token: 'groundNormal', mods: {} });

    const grid: TileData[][] = [
      [emptyTile(), emptyTile(), emptyTile()],
      [groundTile(), groundTile(), groundTile()],
      [groundTile(), groundTile(), groundTile()],
    ];

    expect(resolveGroundAutoTile(grid, 1, 0, 3, 3)).toBe('groundNormalTopMid'); // c-1 < 0 treated solid
    expect(resolveGroundAutoTile(grid, 1, 1, 3, 3)).toBe('groundNormalTopMid');
    expect(tokenToTileKind('brick')).toBe('brick');
    expect(tokenToTileKind('wavesLava')).toBe('lava');
    expect(tokenToTileKind('enemyGoomba')).toBeNull();
  });
});

describe('original day-wave construction alternation', () => {
  it('alternates odd/even variants in row-major construction order and carries the cursor', () => {
    const parsed = parseLevelDataXml(`
      <LEVELDATA>
        <LEVEL ID="1-1" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">
          <AREA ID="a" TYPE="normal">
            <MAP>
              playerStart,wavesDay,0,wavesDay],
              wavesDay,0,wavesDay,0]
            </MAP>
          </AREA>
        </LEVEL>
      </LEVELDATA>
    `).get('1-1')!;
    const first = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: parsed,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
    });
    expect(first.scenery.filter((item) => item.token.startsWith('wavesDay')).map((item) => item.token))
      .toEqual(['wavesDayEven', 'wavesDayOdd', 'wavesDayEven', 'wavesDayOdd']);
    expect(first.nextSceneryWaveVariant).toBe('even');

    const nextArea = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: parsed,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
      sceneryWaveVariantCursor: first.nextSceneryWaveVariant,
    });
    expect(nextArea.scenery.find((item) => item.token.startsWith('wavesDay'))?.token)
      .toBe('wavesDayEven');
  });

  it('accepts a carried odd cursor at a Level rebuild boundary', () => {
    const parsed = parseLevelDataXml(`
      <LEVELDATA>
        <LEVEL ID="1-1" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">
          <AREA ID="a" TYPE="normal"><MAP>playerStart,wavesDay]</MAP></AREA>
        </LEVEL>
      </LEVELDATA>
    `).get('1-1')!;
    const state = buildGameStateFromParsedLevel({
      campaignId: 'smb',
      level: parsed,
      areaId: 'a',
      charId: 'mario',
      settings: DEFAULT_SETTINGS,
      sceneryWaveVariantCursor: 'odd',
    });
    expect(state.scenery.find((item) => item.token.startsWith('wavesDay'))?.token).toBe('wavesDayOdd');
    expect(state.nextSceneryWaveVariant).toBe('even');
  });
});

describe('original Scenery bush auto-detection', () => {
  const bush = (col: number, row = 0): SceneryItem => ({
    token: 'bushGreen',
    col,
    row,
    x: col * 32,
    y: row * 32,
    mods: {},
  });

  it('selects left, middle and right variants for a contiguous run', () => {
    const scenery = [bush(0), bush(1), bush(2)];
    classifyBushScenery(scenery);
    expect(scenery.map((item) => item.token)).toEqual([
      'bushGreenLeft',
      'bushGreenMid',
      'bushGreenRight',
    ]);
  });

  it('uses the two-sided variants for a pair and the small variant for an isolated bush', () => {
    const pair = [bush(0), bush(1)];
    const isolated = [bush(4)];
    classifyBushScenery(pair);
    classifyBushScenery(isolated);
    expect(pair.map((item) => item.token)).toEqual(['bushGreenLeft', 'bushGreenRight']);
    expect(isolated[0].token).toBe('bushGreenSmall');
  });

  it('does not connect bushes across a missing tile or across separate row groups', () => {
    const scenery = [bush(0), bush(2), bush(0, 1), bush(1, 1)];
    classifyBushScenery(scenery);
    expect(scenery.map((item) => item.token)).toEqual([
      'bushGreenSmall',
      'bushGreenSmall',
      'bushGreenLeft',
      'bushGreenRight',
    ]);
  });

  it('keeps same-coordinate stacked scenery in one construction group', () => {
    const stacked = [bush(0), { ...bush(0), token: 'treeSmallTop' }, bush(1)];
    classifyBushScenery(stacked);
    expect(stacked[0].token).toBe('bushGreenLeft');
    expect(stacked[2].token).toBe('bushGreenRight');
  });
});
