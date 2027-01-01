import { afterEach, describe, expect, it, vi } from 'vitest';
import { assets } from '../engine/assets';
import { handlePlayerCombat } from '../engine/combat';
import { EMPTY_INPUT } from '../engine/input';
import { GameState, HeroEntity } from '../types';

afterEach(() => vi.restoreAllMocks());

function setup(type: 'megaman' | 'bass' = 'megaman', energy = 16) {
  vi.spyOn(assets, 'getFrame').mockImplementation((clipName, label) => {
    if (clipName === 'MegaManArm') return { layers: [{ uv: [307, 187, 17, 17] }] } as never;
    if (clipName === 'MegaMan') {
      const transforms: Record<string, { x: number; y: number }> = {
        stand: { x: 9, y: -23 },
        'walk-1': { x: 8, y: -23 },
        'walk-2': { x: 8, y: -27 },
        'walk-3': { x: 8, y: -23 },
        'walk-4': { x: 8, y: -27 },
        'walkShoot-1': { x: 8, y: -23 },
        'walkShoot-2': { x: 8, y: -27 },
        'walkShoot-3': { x: 8, y: -23 },
        'walkShoot-4': { x: 8, y: -27 },
        jump: { x: 8, y: -27 },
        jumpShoot: { x: 6, y: -39 },
      };
      const transform = transforms[String(label)] ?? transforms.stand;
      return { subClips: [{ clip: 'MegaManArm', ...transform }] } as never;
    }
    return null;
  });
  const player = {
    type, skinNum: 0, x: 100, y: 100, width: 24, height: 32, facing: 1, vx: 0, vy: 0, onGround: true, walkFrame: 0, climbingVine: false,
    dead: false, slideTimer: 0, chargeKickSlideStarted: false,
    chargeKickActive: false, chargeKickElapsed: 0, chargeKickHitIds: [],
    superArmCarry: { variant: 'brown' },
    megaManWeaponEnergy: { superArm: energy },
    shootAnimTimer: 0, attackCooldown: 0,
  } as unknown as HeroEntity;
  const state = { player, projectiles: [], effects: [], activeCheats: undefined } as unknown as GameState;
  return { player, state };
}

describe('Super Arm throw', () => {
  it.each(['megaman', 'bass'] as const)('throws the carried Brick for %s and spends eight energy', (type) => {
    const { player, state } = setup(type, 16);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(1);
    expect(state.projectiles[0]).toMatchObject({
      kind: 'super_arm_brick', vx: 280, vy: -320,
      damage: 8, gravityScale: 4 / 3, width: 32, height: 32,
    });
    expect(player.megaManWeaponEnergy.superArm).toBe(8);
    expect(player.superArmCarry).toBeUndefined();
  });

  it.each([
    { facing: 1 as const, expectedX: 113, expectedY: 37 },
    { facing: -1 as const, expectedX: 87, expectedY: 37 },
  ])('spawns from the rendered stand Brick center when facing $facing', ({ facing, expectedX, expectedY }) => {
    const { player, state } = setup('megaman', 16);
    player.facing = facing;
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles[0]).toMatchObject({ x: expectedX, y: expectedY });
  });

  it.each([
    { pose: 'stand', sourceLabel: 'stand', expectedX: 113, expectedLeftX: 87, expectedY: 37, configure: (p: HeroEntity) => { p.onGround = true; p.vx = 0; } },
    { pose: 'walkShoot-1', sourceLabel: 'walkShoot-1', expectedX: 112, expectedLeftX: 88, expectedY: 37, configure: (p: HeroEntity) => { p.onGround = true; p.vx = 20; p.walkFrame = 0; } },
    { pose: 'walkShoot-2', sourceLabel: 'walkShoot-2', expectedX: 112, expectedLeftX: 88, expectedY: 33, configure: (p: HeroEntity) => { p.onGround = true; p.vx = 20; p.walkFrame = 1; } },
    { pose: 'jump carry', sourceLabel: 'jumpShoot', expectedX: 110, expectedLeftX: 90, expectedY: 21, configure: (p: HeroEntity) => { p.onGround = false; p.vy = -100; } },
    { pose: 'jumpShoot', sourceLabel: 'jumpShoot', expectedX: 110, expectedLeftX: 90, expectedY: 21, configure: (p: HeroEntity) => { p.onGround = false; p.shootAnimTimer = 0.1; } },
  ])('uses source $pose arm geometry for Mega Man and Bass in both directions before changing to throw pose', ({ expectedX, expectedLeftX, expectedY, sourceLabel, configure }) => {
    for (const type of ['megaman', 'bass'] as const) {
      for (const [facing, expectedSpawnX] of [[1, expectedX], [-1, expectedLeftX]] as const) {
        const { player, state } = setup(type, 16);
        player.facing = facing;
        configure(player);
        const getFrame = vi.mocked(assets.getFrame);
        handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
        expect(state.projectiles[0]).toMatchObject({ x: expectedSpawnX, y: expectedY });
        expect(getFrame).toHaveBeenCalledWith('MegaMan', sourceLabel);
        expect(player.shootAnimTimer).toBe(0.2);
    expect(player.superArmThrowTimer).toBe(0.2);
    expect(player.superArmAirThrowPose).toBe(!player.onGround);
      }
    }
  });

  it.each([
    { walkFrame: 0, megaManLabel: 'walk-1', bassLabel: 'walkShoot-1', expectedY: 37 },
    { walkFrame: 1, megaManLabel: 'walk-2', bassLabel: 'walkShoot-2', expectedY: 33 },
    { walkFrame: 2, megaManLabel: 'walk-3', bassLabel: 'walkShoot-3', expectedY: 37 },
    { walkFrame: 3, megaManLabel: 'walk-4', bassLabel: 'walkShoot-4', expectedY: 33 },
  ])('uses the original four-frame carry cycle at walkFrame $walkFrame in both directions', ({ walkFrame, megaManLabel, bassLabel, expectedY }) => {
    for (const scenario of [
      { type: 'megaman' as const, skinNum: 3, expectedLabel: megaManLabel },
      { type: 'megaman' as const, skinNum: 0, expectedLabel: bassLabel },
      { type: 'bass' as const, skinNum: 3, expectedLabel: bassLabel },
    ]) {
      for (const [facing, expectedX] of [[1, 112], [-1, 88]] as const) {
        const { player, state } = setup(scenario.type, 16);
        player.skinNum = scenario.skinNum;
        player.facing = facing;
        player.vx = 20;
        player.walkFrame = walkFrame;
        handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
        expect(state.projectiles[0]).toMatchObject({ x: expectedX, y: expectedY });
        expect(vi.mocked(assets.getFrame)).toHaveBeenCalledWith('MegaMan', scenario.expectedLabel);
      }
    }
  });

  it.each([
    { facing: 1 as const, expectedX: 113 },
    { facing: -1 as const, expectedX: 87 },
  ])('uses the shared MegaMan source stand geometry for Bass facing $facing', ({ facing, expectedX }) => {
    const { player, state } = setup('bass', 16);
    player.facing = facing;
    const getFrame = vi.mocked(assets.getFrame);

    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);

    expect(state.projectiles[0]).toMatchObject({ x: expectedX, y: 37 });
    expect(getFrame).toHaveBeenCalledWith('MegaMan', 'stand');
    expect(getFrame).not.toHaveBeenCalledWith('MegaMan', 'throw');
  });

  it('does not start a Mega Man arm shooting pose when Classic Select activates Rush Coil', () => {
    const { player, state } = setup('megaman', 16);
    player.superArmCarry = undefined;
    player.upgrades = [];
    player.megaManWeaponEnergy.rushCoil = 8;
    player.shootAnimTimer = 0;
    player.superArmRetainedArmFrame = undefined;
    state.settingsSnapshot = { powerupMode: 'classic' } as GameState['settingsSnapshot'];

    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    handlePlayerCombat(state, EMPTY_INPUT, { ...EMPTY_INPUT, select: true }, 1 / 60);

    expect(player.vy).toBe(-760);
    expect(player.shootAnimTimer).toBe(0);
    expect(player.superArmRetainedArmFrame).toBeUndefined();
  });

  it('keeps the carried Brick when a quick Classic Select invokes Rush Coil', () => {
    const { player, state } = setup('megaman', 16);
    player.upgrades = ['UPG_superArm'];
    player.unlockedWeapons = ['super_arm'];
    player.megaManWeaponEnergy.rushCoil = 112;
    state.settingsSnapshot = {
      powerupMode: 'classic',
      megaManWeapon: 'super_arm',
    } as GameState['settingsSnapshot'];

    handlePlayerCombat(state, { ...EMPTY_INPUT, select: true }, EMPTY_INPUT, 1 / 60);
    handlePlayerCombat(
      state,
      EMPTY_INPUT,
      { ...EMPTY_INPUT, select: true },
      1 / 60,
    );

    expect(state.projectiles.some(projectile => projectile.kind === 'super_arm_brick')).toBe(false);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
    expect(player.megaManWeaponEnergy.superArm).toBe(16);
    expect(player.vy).toBe(-760);
  });

  it.each(['megaman', 'bass'] as const)('does not guess a launch origin or spend energy for %s when source geometry is unavailable', (type) => {
    const { player, state } = setup(type, 16);
    vi.mocked(assets.getFrame).mockReturnValue(null);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);

    expect(state.projectiles).toHaveLength(0);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
    expect(player.megaManWeaponEnergy.superArm).toBe(16);
  });

  it('keeps the Brick and energy when the throw cost is unavailable', () => {
    const { player, state } = setup('megaman', 7);
    handlePlayerCombat(state, { ...EMPTY_INPUT, attack: true }, EMPTY_INPUT, 1 / 60);
    expect(state.projectiles).toHaveLength(0);
    expect(player.megaManWeaponEnergy.superArm).toBe(7);
    expect(player.superArmCarry).toEqual({ variant: 'brown' });
  });
});
