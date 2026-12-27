import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, resolveSourceSkinNum } from '../data/catalog';
import { applyPickupToHero, handlePlayerCombat, updateProjectiles } from '../engine/combat';
import { EMPTY_INPUT } from '../engine/input';
import { buildGameStateFromParsedLevel, makeEnemy } from '../engine/levels';
import { getHeroCollisionBounds } from '../engine/physics';
import { parseLevelDataXml, serializeAreaToXml } from '../engine/levelData';
import { GameSettingsState, CharacterId } from '../types';

function makeState(charId: CharacterId, overrides: Partial<GameSettingsState> = {}) {
  const rows = Array.from({ length: 15 }, () => Array(20).fill('0'));
  rows[14] = Array(20).fill('groundNormal');
  const xml = serializeAreaToXml('1-1', 300, [{ id: 'a', type: 'normal', tokens: rows }]);
  const level = parseLevelDataXml(xml).get('1-1')!;
  return buildGameStateFromParsedLevel({
    campaignId: 'smb',
    level,
    areaId: 'a',
    charId,
    settings: { ...DEFAULT_SETTINGS, ...overrides },
  });
}

describe('Classic Link Select weapon preference', () => {
  it('grants the configured Bow with the source five-arrow starting reserve', () => {
    const state = makeState('link', {
      powerupMode: 'classic',
      linkWeapon: 'bow_and_arrow',
    });
    state.player.linkArrowAmmo = 10;
    applyPickupToHero(state, 'mushroom');
    expect(state.player.upgrades).toContain('UPG_bow');
    expect(state.player.linkArrowAmmo).toBe(5);
    expect(state.player.subWeapon).toBe('bow');
  });

  it('fires the configured Bow from Select even when another weapon is selected', () => {
    const state = makeState('link', {
      powerupMode: 'classic',
      linkWeapon: 'bow_and_arrow',
    });
    applyPickupToHero(state, 'mushroom');
    state.player.subWeapon = 'magic_boomerang';
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('arrow');
    expect(state.player.linkArrowAmmo).toBe(4);
    expect(state.player.attackTimer).toBeGreaterThan(0);
  });

  it('fires the configured Bomb from Select and respects the three-bomb limit', () => {
    const state = makeState('link', {
      powerupMode: 'classic',
      linkWeapon: 'bomb',
    });
    applyPickupToHero(state, 'mushroom');
    state.player.subWeapon = 'magic_boomerang';
    state.player.linkBombAmmo = 5;
    for (let index = 0; index < 3; index += 1) {
      state.player.attackTimer = 0;
      state.player.attackCooldown = 0;
      handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    }
    expect(state.projectiles.filter(projectile => projectile.kind === 'link_bomb')).toHaveLength(3);
    expect(state.player.linkBombAmmo).toBe(2);
    state.player.attackTimer = 0;
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles.filter(projectile => projectile.kind === 'link_bomb')).toHaveLength(3);
    expect(state.player.linkBombAmmo).toBe(2);
  });

  it('does not cycle or fire Link Classic Select before its configured weapon is obtained', () => {
    const state = makeState('link', {
      powerupMode: 'classic',
      linkWeapon: 'bomb',
    });
    const weapon = state.player.subWeapon;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.player.subWeapon).toBe(weapon);
    expect(state.projectiles).toHaveLength(0);
  });
});

describe('Classic Ryu and Simon weapon preferences', () => {
  it('grants Ryu the configured start weapon and uses source subweapon priority', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      ryuStartWeapon: 'fire_dragon_ball',
    });
    expect(state.player.upgrades).toContain('UPG_fireDragonBall');
    expect(state.player.unlockedWeapons).toContain('fire_dragon_ball');
    expect(state.player.subWeapon).toBe('fire_dragon_ball');
  });

  it('preserves Ryu source priority when the configured start weapon is Windmill Shuriken', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      ryuStartWeapon: 'windmill_shuriken',
    });
    expect(state.player.upgrades).toContain('UPG_windmillShuriken');
    expect(state.player.upgrades).toContain('UPG_shuriken');
    expect(state.player.subWeapon).toBe('shuriken');
  });

  it('grants Simon the configured start weapon and selects it by source priority', () => {
    const state = makeState('simon', {
      powerupMode: 'classic',
      simonStartWeapon: 'cross',
    });
    expect(state.player.upgrades).toContain('UPG_cross');
    expect(state.player.upgrades).toContain('UPG_dagger');
    expect(state.player.unlockedWeapons).toContain('cross');
    expect(state.player.subWeapon).toBe('cross');
  });

  it('keeps Simon Dagger selected when the configured start weapon is lower in source priority', () => {
    const state = makeState('simon', {
      powerupMode: 'classic',
      simonStartWeapon: 'holy_water',
    });
    expect(state.player.upgrades).toContain('UPG_holyWater');
    expect(state.player.subWeapon).toBe('dagger');
  });

  it('fires Ryu extra Windmill Shuriken with its own ammo cost, not the selected primary cost', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      ryuExtraWeapon: 'windmill_shuriken',
    });
    state.player.powerTier = 2;
    state.player.ryuNinjitsuAmmo = 25;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 0);
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('windmill_shuriken');
    expect(state.projectiles[0].damage).toBe(3);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
  });

  it('opens Ryu sword contact on source attack frames 2–3, not on the input edge', () => {
    const state = makeState('ryu');
    const player = state.player;
    const col = Math.floor((player.x + 24) / 32);
    const row = Math.floor((player.y - 44) / 32);
    const block: (typeof state.tiles)[number][number] = {
      kind: 'qblock', token: 'questionBlock', mods: {}, item: 'MultiCoin', coinsLeft: 2,
    };
    state.tiles[row][col] = block;

    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 0);
    expect(block.coinsLeft).toBe(2);
    expect(player.ryuSlashElapsed).toBe(0);

    handlePlayerCombat(state, EMPTY_INPUT, { ...EMPTY_INPUT, attack: true }, 0.05);
    expect(block.coinsLeft).toBe(1);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    expect(block.coinsLeft).toBe(1);
    expect(player.ryuSlashElapsed).toBe(0.1);
  });

  it('maps curated Ryu skins to their original BMD skin indices', () => {
    expect(resolveSourceSkinNum('ryu', 3)).toBe(10); // Hayate / Shadow of the Ninja
    expect(resolveSourceSkinNum('ryu', 4)).toBe(3); // Haggle Man NES
    expect(resolveSourceSkinNum('ryu', 5)).toBe(8); // Ninja Gaiden Master System
  });

  it('uses Haggle Man sword contact frames for standing, falling, and crouching poses', () => {
    for (const skinNum of [4]) {
      for (const pose of [
        { crouching: false, onGround: true },
        { crouching: false, onGround: false },
        { crouching: true, onGround: true },
      ]) {
        const state = makeState('ryu');
        const player = state.player;
        player.skinNum = skinNum;
        player.crouching = pose.crouching;
        player.onGround = pose.onGround;
        const hitboxY = player.y - (pose.crouching ? 30 : 44);
        const col = Math.floor((player.x + 24) / 32);
        const row = Math.floor(hitboxY / 32);
        const block: (typeof state.tiles)[number][number] = {
          kind: 'qblock', token: 'questionBlock', mods: {}, item: 'MultiCoin', coinsLeft: 2,
        };
        state.tiles[row][col] = block;

        handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 0);
        handlePlayerCombat(state, EMPTY_INPUT, { ...EMPTY_INPUT, attack: true }, 0);

        expect(block.coinsLeft, `skin ${skinNum}, pose ${JSON.stringify(pose)}`).toBe(1);
      }
    }
  });

  it('limits each Ryu projectile type to one active shot without consuming extra Ninjitsu', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      ryuExtraWeapon: 'windmill_shuriken',
    });
    state.player.powerTier = 2;
    state.player.ryuNinjitsuAmmo = 25;

    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 0);
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    expect(state.projectiles.filter(projectile => projectile.kind === 'windmill_shuriken')).toHaveLength(1);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.3);
    state.player.attackTimer = 0;
    state.player.attackCooldown = 0;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 0);

    expect(state.projectiles.filter(projectile => projectile.kind === 'windmill_shuriken')).toHaveLength(1);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
    expect(state.player.ryuThrowTimer).toBeUndefined();
    expect(state.player.attackTimer).toBe(0);
  });

  it('uses Ryu extra Jump Slash in the air and charges the source five-point cost', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      ryuExtraWeapon: 'jump_slash',
    });
    state.player.powerTier = 2;
    state.player.onGround = false;
    state.player.ryuNinjitsuAmmo = 25;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.player.ryuJumpSlashActive).toBe(true);
    expect(state.player.attackTimer).toBe(0);
    expect(state.player.attackCooldown).toBeGreaterThan(0);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
  });

  it('keeps Classic Jump Slash active through the airborne phase without an instant sword hit', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      ryuExtraWeapon: 'jump_slash',
    });
    state.player.powerTier = 2;
    state.player.onGround = false;
    state.player.ryuNinjitsuAmmo = 25;
    state.player.ryuJumpSlashHitTileIds = ['stale:tile'];

    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);

    expect(state.player.ryuJumpSlashActive).toBe(true);
    expect(state.player.ryuJumpSlashHitIds).toEqual([]);
    expect(state.player.ryuJumpSlashHitTileIds).toEqual([]);
    expect(state.player.attackTimer).toBe(0);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(state.player.ryuJumpSlashActive).toBe(true);

    state.player.onGround = true;
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(state.player.ryuJumpSlashActive).toBe(false);
    expect(state.player.ryuJumpSlashHitIds).toEqual([]);
    expect(state.player.ryuJumpSlashElapsed).toBeUndefined();
  });

  it('skips Jump Slash enemy damage during star power and resumes after it ends', () => {
    const state = makeState('ryu');
    const player = state.player;
    player.onGround = false;
    player.ryuJumpSlashActive = true;
    player.starTimer = 1;
    const enemy = makeEnemy('goomba', player.x, player.y - player.height / 2, undefined, 'ryu');
    enemy.hp = 1000;
    enemy.maxHp = 1000;
    state.enemies.push(enemy);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(enemy.hp).toBe(1000);
    expect(player.ryuJumpSlashHitIds).toEqual([]);

    player.starTimer = 0;
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(enemy.hp).toBeLessThan(1000);
    expect(player.ryuJumpSlashHitIds).toContain(enemy.id);
  });

  it('allows Jump Slash to hit again after enemy contact is interrupted', () => {
    const state = makeState('ryu');
    const player = state.player;
    player.onGround = false;
    player.ryuJumpSlashActive = true;
    const enemy = makeEnemy('goomba', player.x, player.y - player.height / 2, undefined, 'ryu');
    enemy.hp = 1000;
    enemy.maxHp = 1000;
    state.enemies.push(enemy);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    const firstHitHp = enemy.hp;
    expect(player.ryuJumpSlashHitIds).toContain(enemy.id);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(enemy.hp).toBe(firstHitHp);

    enemy.x += 200;
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(player.ryuJumpSlashHitIds).toEqual([]);

    enemy.x -= 200;
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(enemy.hp).toBeLessThan(firstHitHp);
    expect(player.ryuJumpSlashHitIds).toContain(enemy.id);
  });

  it('applies Jump Slash enemy contact in both facing directions and permits a later re-entry hit', () => {
    for (const facing of [-1, 1] as const) {
      const state = makeState('ryu');
      const player = state.player;
      player.onGround = false;
      player.facing = facing;
      player.ryuJumpSlashActive = true;
      const enemy = makeEnemy('goomba', player.x + facing * 10, player.y - player.height / 2, undefined, 'ryu');
      enemy.hp = 1000;
      enemy.maxHp = 1000;
      state.enemies.push(enemy);

      handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
      const firstHitHp = enemy.hp;
      expect(firstHitHp, `facing ${facing}`).toBeLessThan(1000);
      expect(player.ryuJumpSlashHitIds, `facing ${facing}`).toContain(enemy.id);

      handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
      expect(enemy.hp, `continuous contact, facing ${facing}`).toBe(firstHitHp);

      enemy.x += facing * 200;
      handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
      expect(player.ryuJumpSlashHitIds, `separated contact, facing ${facing}`).toEqual([]);

      enemy.x -= facing * 200;
      handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
      expect(enemy.hp, `re-entry, facing ${facing}`).toBeLessThan(firstHitHp);
    }
  });

  it('clears Jump Slash contact state when wall-clinging interrupts the airborne attack', () => {
    const state = makeState('ryu');
    const player = state.player;
    player.onGround = false;
    player.wallClinging = true;
    player.ryuJumpSlashActive = true;
    player.ryuJumpSlashHitIds = ['enemy-1'];
    player.ryuJumpSlashHitTileIds = ['2:3'];
    player.ryuJumpSlashElapsed = 0.1;

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);

    expect(player.ryuJumpSlashActive).toBe(false);
    expect(player.ryuJumpSlashHitIds).toEqual([]);
    expect(player.ryuJumpSlashHitTileIds).toEqual([]);
    expect(player.ryuJumpSlashElapsed).toBeUndefined();
  });

  it('hits attackable item blocks once per continuous Jump Slash contact in both facing directions', () => {
    for (const facing of [-1, 1] as const) {
      const state = makeState('ryu');
      const player = state.player;
      player.onGround = false;
      player.facing = facing;
      player.ryuJumpSlashActive = true;
      const bounds = getHeroCollisionBounds(player);
      const col = Math.floor(player.x / 32);
      player.y = Math.ceil(bounds.bottom / 32) * 32;
      const row = player.y / 32;
      const block: (typeof state.tiles)[number][number] = {
        kind: 'qblock', token: 'questionBlock', mods: {}, item: 'MultiCoin', coinsLeft: 2,
      };
      state.tiles[row][col] = block;

      handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
      expect(block.coinsLeft, `facing ${facing}`).toBe(1);
      expect(player.ryuJumpSlashHitTileIds, `facing ${facing}`).toContain(`${col}:${row}`);

      handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
      expect(block.coinsLeft, `continuous contact, facing ${facing}`).toBe(1);
    }
  });

  it('does not let Jump Slash attack non-attackable solid tiles', () => {
    const state = makeState('ryu');
    const player = state.player;
    player.onGround = false;
    player.ryuJumpSlashActive = true;
    const col = Math.floor(player.x / 32);
    const row = Math.floor((player.y - player.height / 2) / 32);
    const hardBlock: (typeof state.tiles)[number][number] = {
      kind: 'hard', token: 'groundBlock', mods: {},
    };
    state.tiles[row][col] = hardBlock;

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 1 / 60);
    expect(hardBlock.kind).toBe('hard');
    expect(player.ryuJumpSlashHitTileIds).toEqual([]);
  });

  it('launches Ryu Fire Dragon Ball with source damage, armor pierce and downward trajectory', () => {
    const state = makeState('ryu', {
      powerupMode: 'classic',
      classicSpecialInput: true,
      ryuStartWeapon: 'fire_dragon_ball',
    });
    const player = state.player;
    player.onGround = true;
    player.ryuNinjitsuAmmo = 25;

    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 0);
    expect(state.projectiles).toHaveLength(0);
    expect(player.ryuNinjitsuAmmo).toBe(25);

    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0]).toMatchObject({
      kind: 'fire_dragon_ball',
      attackId: 'ryu_fire_dragon_ball',
      x: player.x + 30,
      y: player.y - 42,
      vx: 450,
      vy: 450,
      width: 24,
      height: 24,
      damage: 4,
      pierceStrength: 6,
    });
    expect(player.ryuNinjitsuAmmo).toBe(20);
  });

  it('passes Fire Dragon Ball through attackable bricks without hitting them', () => {
    const state = makeState('ryu');
    const projectile: (typeof state.projectiles)[number] = {
      id: 'ryu-fire-dragon-brick-contact',
      owner: 'player',
      kind: 'fire_dragon_ball',
      attackId: 'ryu_fire_dragon_ball',
      x: 160,
      y: 160,
      vx: 0,
      vy: 0,
      width: 24,
      height: 24,
      damage: 4,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
      pierceStrength: 6,
    };
    const col = Math.floor(projectile.x / 32);
    const row = Math.floor(projectile.y / 32);
    const brick: (typeof state.tiles)[number][number] = { kind: 'brick', token: 'brickNormal', mods: {} };
    state.tiles[row][col] = brick;
    state.projectiles.push(projectile);

    updateProjectiles(state, 1 / 60);
    expect(brick.broken).toBeUndefined();
    expect(state.projectiles).toContain(projectile);
  });

  it('passes Fire Dragon Ball through item blocks without spending their contents', () => {
    const state = makeState('ryu');
    const projectile: (typeof state.projectiles)[number] = {
      id: 'ryu-fire-dragon-item-block-contact',
      owner: 'player',
      kind: 'fire_dragon_ball',
      attackId: 'ryu_fire_dragon_ball',
      x: 160, y: 160, vx: 0, vy: 0,
      width: 24, height: 24, damage: 4, facing: 1,
      age: 0, maxAge: 2, bounces: 0, gravityScale: 0,
      properties: [], pierceStrength: 6,
    };
    const col = Math.floor(projectile.x / 32);
    const row = Math.floor(projectile.y / 32);
    const block: (typeof state.tiles)[number][number] = {
      kind: 'qblock', token: 'questionBlock', mods: {}, item: 'MultiCoin', coinsLeft: 2,
    };
    state.tiles[row][col] = block;
    state.projectiles.push(projectile);

    updateProjectiles(state, 1 / 60);
    expect(block.coinsLeft).toBe(2);
    expect(state.projectiles).toContain(projectile);
  });

  it('does not collide Fire Dragon Ball with ordinary solid terrain', () => {
    const state = makeState('ryu');
    const projectile: (typeof state.projectiles)[number] = {
      id: 'ryu-fire-dragon-solid-contact',
      owner: 'player',
      kind: 'fire_dragon_ball',
      attackId: 'ryu_fire_dragon_ball',
      x: 160,
      y: 160,
      vx: 0,
      vy: 0,
      width: 24,
      height: 24,
      damage: 4,
      facing: 1,
      age: 0,
      maxAge: 2,
      bounces: 0,
      gravityScale: 0,
      properties: [],
      pierceStrength: 6,
    };
    const col = Math.floor(projectile.x / 32);
    const row = Math.floor(projectile.y / 32);
    state.tiles[row][col] = { kind: 'hard', token: 'groundBlock', mods: {} };
    state.projectiles.push(projectile);

    updateProjectiles(state, 1 / 60);
    expect(state.projectiles).toContain(projectile);
  });



  it('launches Ryu Shuriken on the second 45ms throw frame and charges Ninjitsu at launch', () => {
    const state = makeState('ryu', { powerupMode: 'classic', classicSpecialInput: true, ryuStartWeapon: 'shuriken' });
    state.player.ryuNinjitsuAmmo = 25;
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 0);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.ryuNinjitsuAmmo).toBe(25);
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.044);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.ryuNinjitsuAmmo).toBe(25);
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.002);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('shuriken');
    expect(state.projectiles[0].vx).toBe(600);
    expect(state.projectiles[0].damage).toBe(3);
    expect(state.player.ryuNinjitsuAmmo).toBe(22);
  });

  it('launches Windmill Shuriken with source speed and its spring/owner contact lifecycle', () => {
    const state = makeState('ryu', { powerupMode: 'classic', classicSpecialInput: true, ryuStartWeapon: 'windmill_shuriken' });
    state.player.ryuNinjitsuAmmo = 25;
    state.player.subWeapon = 'windmill_shuriken';
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 0);
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    const projectile = state.projectiles[0];
    expect(projectile.kind).toBe('windmill_shuriken');
    expect(projectile.vx).toBe(800);
    expect(projectile.maxAge).toBe(Number.MAX_SAFE_INTEGER);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
    updateProjectiles(state, 0.01);
    expect(projectile.vx).toBe(800);
    expect(projectile.ryuWindmillOnRightSide).toBe(true);
    projectile.x = state.player.x + 60;
    projectile.vx = 0;
    updateProjectiles(state, 0.01);
    expect(projectile.ryuWindmillReverse).toBe(true);
    expect(projectile.vx).toBe(-23);
  });

  it('removes Windmill Shuriken on Ryu contact only after the 300ms grace period', () => {
    const state = makeState('ryu');
    const windmill: (typeof state.projectiles)[number] = {
      id: 'ryu-windmill-owner-contact',
      owner: 'player',
      kind: 'windmill_shuriken',
      x: state.player.x,
      y: state.player.y - state.player.height / 2,
      vx: 0,
      vy: 0,
      width: 30,
      height: 30,
      damage: 3,
      facing: 1,
      age: 0.28,
      maxAge: Number.MAX_SAFE_INTEGER,
      bounces: 0,
      gravityScale: 0,
      properties: ['pierce_always'],
      pierceStrength: 6,
    };
    state.projectiles.push(windmill);
    updateProjectiles(state, 0.01);
    expect(state.projectiles).toContain(windmill);
    updateProjectiles(state, 0.02);
    expect(state.projectiles).not.toContain(windmill);
  });

  it('damages an attackable brick once while Windmill Shuriken overlaps it and keeps flying', () => {
    const state = makeState('ryu');
    const brick: (typeof state.tiles)[number][number] = { kind: 'brick', token: 'brickNormal', mods: {} };
    const windmill: (typeof state.projectiles)[number] = {
      id: 'ryu-windmill-brick-contact',
      owner: 'player',
      kind: 'windmill_shuriken',
      x: state.player.x + 30,
      y: state.player.y - 42,
      vx: 0,
      vy: 0,
      width: 30,
      height: 30,
      damage: 3,
      facing: 1,
      age: 0.1,
      maxAge: Number.MAX_SAFE_INTEGER,
      bounces: 0,
      gravityScale: 0,
      properties: ['pierce_always'],
      pierceStrength: 6,
    };
    const col = Math.floor(windmill.x / 32);
    const row = Math.floor(windmill.y / 32);
    state.tiles[row][col] = brick;
    state.projectiles.push(windmill);

    updateProjectiles(state, 0.01);
    expect(brick.hitCount).toBe(300);
    expect(state.projectiles).toContain(windmill);
    updateProjectiles(state, 0.01);
    expect(brick.hitCount).toBe(300);
    expect(state.projectiles).toContain(windmill);
  });

  it('launches one source Art of Fire Wheel with its 600px/s throw scaled to 75%', () => {
    const state = makeState('ryu', { powerupMode: 'classic', classicSpecialInput: true, ryuStartWeapon: 'fire_wheel' });
    state.player.ryuNinjitsuAmmo = 25;
    state.player.subWeapon = 'fire_wheel';
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 0);
    handlePlayerCombat(state, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('fire_wheel');
    expect(state.projectiles[0].damage).toBe(4);
    expect(state.projectiles[0].vx).toBe(450);
    expect(state.projectiles[0].vy).toBe(-450);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);
  });

  it('fires Simon extra Cross from Select, spending its own heart cost', () => {
    const state = makeState('simon', {
      powerupMode: 'classic',
      simonExtraWeapon: 'cross',
    });
    state.player.powerTier = 2;
    state.player.simonHearts = 10;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('simon_cross');
    expect(state.player.simonHearts).toBe(8);
    expect(state.player.attackTimer).toBeGreaterThan(0);
  });

  it('activates Simon extra Stopwatch from Select without entering the throw animation', () => {
    const state = makeState('simon', {
      powerupMode: 'classic',
      simonExtraWeapon: 'stopwatch',
    });
    state.player.powerTier = 2;
    state.player.simonHearts = 10;
    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(state.stopwatchTimer).toBe(3);
    expect(state.player.simonHearts).toBe(5);
    expect(state.player.attackTimer).toBe(0);
  });

  it('keeps Simon Up+Attack on the whip when Classic Special Input is disabled', () => {
    const state = makeState('simon', {
      powerupMode: 'classic',
      classicSpecialInput: false,
      simonStartWeapon: 'dagger',
    });
    state.player.simonHearts = 10;
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(0);
    expect(state.player.simonHearts).toBe(10);
    expect(state.player.attackTimer).toBe(0.345);
  });

  it('uses Simon current subweapon on Up+Attack when Classic Special Input is enabled', () => {
    const state = makeState('simon', {
      powerupMode: 'classic',
      classicSpecialInput: true,
      simonStartWeapon: 'dagger',
    });
    state.player.simonHearts = 10;
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0].kind).toBe('dagger');
    expect(state.player.simonHearts).toBe(9);
  });

  it('uses Ryu current subweapon on Up+Attack only when Classic Special Input is enabled', () => {
    const enabled = makeState('ryu', {
      powerupMode: 'classic',
      classicSpecialInput: true,
      ryuStartWeapon: 'shuriken',
    });
    enabled.player.ryuNinjitsuAmmo = 25;
    handlePlayerCombat(enabled, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 0);
    handlePlayerCombat(enabled, EMPTY_INPUT, EMPTY_INPUT, 0.05);
    expect(enabled.projectiles).toHaveLength(1);
    expect(enabled.projectiles[0].kind).toBe('shuriken');
    expect(enabled.player.ryuNinjitsuAmmo).toBe(22);

    const disabled = makeState('ryu', {
      powerupMode: 'classic',
      classicSpecialInput: false,
      ryuStartWeapon: 'shuriken',
    });
    handlePlayerCombat(disabled, { ...EMPTY_INPUT, attack: true, up: true }, EMPTY_INPUT, 1 / 60);
    expect(disabled.projectiles).toHaveLength(0);
    expect(disabled.player.attackTimer).toBeGreaterThan(0);
  });

  it('does not cycle Ryu or Simon weapons on Select in Classic before Fire Flower', () => {
    const ryu = makeState('ryu', {
      powerupMode: 'classic',
      ryuExtraWeapon: 'fire_wheel',
    });
    ryu.player.unlockedWeapons.push('fire_wheel');
    const ryuWeapon = ryu.player.subWeapon;
    handlePlayerCombat(ryu, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(ryu.player.subWeapon).toBe(ryuWeapon);
    expect(ryu.projectiles).toHaveLength(0);

    const simon = makeState('simon', {
      powerupMode: 'classic',
      simonExtraWeapon: 'axe',
    });
    simon.player.unlockedWeapons.push('axe');
    const simonWeapon = simon.player.subWeapon;
    handlePlayerCombat(simon, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    expect(simon.player.subWeapon).toBe(simonWeapon);
    expect(simon.projectiles).toHaveLength(0);
  });
});


describe('Classic character-specific powerup ammo side effects', () => {
  it('sets Samus missiles to the source four-ammo reserve on Mushroom only when she had no missiles', () => {
    const state = makeState('samus', { powerupMode: 'classic' });
    state.player.samusMissileAmmo = 8;

    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.samusMissileAmmo).toBe(4);
    expect(state.player.upgrades).toContain('missile');

    state.player.samusMissileAmmo = 6;
    applyPickupToHero(state, 'mushroom', false);
    expect(state.player.samusMissileAmmo).toBe(6);
  });

  it('increases Samus missile capacity on the first Fire Flower and adds four missiles on duplicates', () => {
    const state = makeState('samus', { powerupMode: 'classic' });
    state.player.powerTier = 1;
    state.player.samusMissileAmmo = 4;

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.samusMissileAmmoMax).toBe(99);
    expect(state.player.samusMissileAmmo).toBe(4);

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.samusMissileAmmo).toBe(8);
  });

  it('adds five Simon hearts only when Fire Flower is a duplicate', () => {
    const state = makeState('simon', { powerupMode: 'classic' });
    state.player.powerTier = 1;
    state.player.simonHearts = 10;

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.simonHearts).toBe(10);

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.simonHearts).toBe(15);
  });

  it('raises Ryu scroll capacity on first Fire Flower and adds fifteen ninjitsu on duplicates', () => {
    const state = makeState('ryu', { powerupMode: 'classic' });
    state.player.powerTier = 1;
    state.player.ryuNinjitsuAmmo = 20;

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.ryuNinjitsuAmmoMax).toBe(200);
    expect(state.player.ryuNinjitsuAmmo).toBe(20);

    applyPickupToHero(state, 'fireFlower', false);
    expect(state.player.ryuNinjitsuAmmo).toBe(35);
  });

  it('does not alter Simon hearts or Ryu ninjitsu reserve for Mushroom', () => {
    const simon = makeState('simon', { powerupMode: 'classic' });
    simon.player.simonHearts = 12;
    applyPickupToHero(simon, 'mushroom', false);
    expect(simon.player.simonHearts).toBe(12);

    const ryu = makeState('ryu', { powerupMode: 'classic' });
    ryu.player.ryuNinjitsuAmmo = 31;
    applyPickupToHero(ryu, 'mushroom', false);
    expect(ryu.player.ryuNinjitsuAmmo).toBe(31);
  });
});
