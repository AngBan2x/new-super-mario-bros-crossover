import { describe, expect, it } from 'vitest';
import { drawSpriteLayer, resolveEffectiveFrameLabel, resolveVisibleLayersForClip, SpriteClipDef } from '../engine/assets';
import { getFlagpoleFlagFrame, getSophiaUpgradeIconFrames } from '../engine/renderer';


describe('Sophia collected-upgrade HUD order', () => {
  it('shows only collected upgrades in the original Sophia.ICON_ORDER_ARR order', () => {
    expect(getSophiaUpgradeIconFrames([
      'UPG_wallClimb', 'UPG_missile', 'UPG_hover', 'UPG_ceilingClimb',
    ])).toEqual(['missile', 'hover', 'wallClimb', 'ceilingClimb']);
  });
});

describe('AS3 CustomMovieClip layer & subClip visibility parity', () => {
  it('does not render the SkinMask subclip used only as a Flash display mask', () => {
    const hidden = resolveVisibleLayersForClip('SophiaBullet', 'missile').hiddenSubClips;
    expect(hidden.has('SkinMask')).toBe(true);
    expect(hidden.has('HRect')).toBe(true);
  });


  it('hides Mario featherStg unless capeFeather is active on a valid feather frame', () => {
    expect(resolveVisibleLayersForClip('Mario', 'stand_2', { hasFeather: false }).hiddenLayers.has('featherStg')).toBe(true);
    expect(resolveVisibleLayersForClip('Mario', 'crouch_2', { hasFeather: true }).hiddenLayers.has('featherStg')).toBe(true);
    expect(resolveVisibleLayersForClip('Mario', 'stand_2', { hasFeather: true }).hiddenLayers.has('featherStg')).toBe(false);
  });

  it('hides Ryu swordStg and swordWaveStg outside attack frames', () => {
    const idle = resolveVisibleLayersForClip('Ryu', 'standStart');
    expect(idle.hiddenLayers.has('swordStg')).toBe(true);
    expect(idle.hiddenLayers.has('swordWaveStg')).toBe(true);

    const slashNoExt = resolveVisibleLayersForClip('Ryu', 'attack-2', { swordExtension: false });
    expect(slashNoExt.hiddenLayers.has('swordStg')).toBe(false);
    expect(slashNoExt.hiddenLayers.has('swordWaveStg')).toBe(true);

    const slashExt = resolveVisibleLayersForClip('Ryu', 'attack-2', { swordExtension: true });
    expect(slashExt.hiddenLayers.has('swordStg')).toBe(false);
    expect(slashExt.hiddenLayers.has('swordWaveStg')).toBe(false);

    const lateSlashNoExt = resolveVisibleLayersForClip('Ryu', 'attack-4', { swordExtension: false });
    expect(lateSlashNoExt.hiddenLayers.has('swordStg')).toBe(true);
  });

  it('hides Sophia raw bitmap skins on main and hides subClips on wall transitions', () => {
    const main = resolveVisibleLayersForClip('Sophia', 'main');
    expect(main.hiddenLayers.has('baseSkin')).toBe(true);
    expect(main.hiddenLayers.has('frontWheelSkin')).toBe(true);
    expect(main.hiddenLayers.has('backWheelSkin')).toBe(true);
    expect(main.hiddenSubClips.has('SkinMask')).toBe(true);

    const trans = resolveVisibleLayersForClip('Sophia', 'wallTransStart');
    expect(trans.hiddenLayers.size).toBe(0);
    expect(trans.hiddenSubClips.has('SophiaBase')).toBe(true);
    expect(trans.hiddenSubClips.has('SophiaFrontWheel')).toBe(true);
    expect(trans.hiddenSubClips.has('SophiaBackWheel')).toBe(true);
  });

  it('hides Bill fullBody on main and hides BillLegs/BillTorso on crouch/jump frames', () => {
    const main = resolveVisibleLayersForClip('Bill', 'main');
    expect(main.hiddenLayers.has('billFullBody')).toBe(true);
    expect(main.hiddenSubClips.has('SkinMask')).toBe(true);
    expect(main.hiddenSubClips.has('HRect')).toBe(true);

    const crouch = resolveVisibleLayersForClip('Bill', 'crouch');
    expect(crouch.hiddenLayers.size).toBe(0);
    expect(crouch.hiddenSubClips.has('BillLegs')).toBe(true);
    expect(crouch.hiddenSubClips.has('BillTorso')).toBe(true);
  });

  it('toggles LinkSword, LinkShield, SimonWhip, and MegaManHead/MegaManArm faithfully', () => {
    expect(resolveVisibleLayersForClip('Link', 'stand', { isAttacking: false }).hiddenSubClips.has('LinkSword')).toBe(true);
    const linkUp = resolveVisibleLayersForClip('Link', 'attackUpEnd', { isAttacking: true });
    expect(linkUp.hiddenSubClips.has('LinkSword')).toBe(false);
    expect(linkUp.hiddenSubClips.has('LinkShield')).toBe(true);

    expect(resolveVisibleLayersForClip('Simon', 'attack-2', { isWhipping: false }).hiddenSubClips.has('SimonWhip')).toBe(true);
    expect(resolveVisibleLayersForClip('Simon', 'attack-2', { isWhipping: true }).hiddenSubClips.has('SimonWhip')).toBe(false);

    expect(resolveVisibleLayersForClip('MegaMan', 'jump').hiddenSubClips.has('MegaManArm')).toBe(true);
    expect(resolveVisibleLayersForClip('MegaMan', 'walk-2').hiddenSubClips.has('MegaManArm')).toBe(false);
    expect(resolveVisibleLayersForClip('MegaMan', 'teleportStart').hiddenSubClips.has('MegaManHead')).toBe(true);
  });

  it('resolves nearest preceding keyframe label for unlabeled timeline frames', () => {
    const mockClip: SpriteClipDef = {
      labels: { start: 1, crouch: 2 },
      frames: [
        { frame: 1, label: 'start' },
        { frame: 2, label: 'crouch' },
        { frame: 3, label: null },
      ],
    };
    expect(resolveEffectiveFrameLabel(mockClip, mockClip.frames[2])).toBe('crouch');
  });
});


describe('original flagpole scenery animation', () => {
  it('alternates Scenery.flag and flagEnd every 130ms', () => {
    expect(getFlagpoleFlagFrame(0)).toBe('flag');
    expect(getFlagpoleFlagFrame(0.129)).toBe('flag');
    expect(getFlagpoleFlagFrame(0.13)).toBe('flagEnd');
    expect(getFlagpoleFlagFrame(0.259)).toBe('flagEnd');
    expect(getFlagpoleFlagFrame(0.26)).toBe('flag');
  });
});


describe('Flash bitmap layer transforms', () => {
  it('applies negative scale as a real transform for SophiaBase.turnStart', () => {
    const calls: Array<[string, ...number[]]> = [];
    const ctx = {
      save: () => calls.push(['save']),
      translate: (x: number, y: number) => calls.push(['translate', x, y]),
      rotate: (angle: number) => calls.push(['rotate', angle]),
      scale: (x: number, y: number) => calls.push(['scale', x, y]),
      drawImage: (...args: unknown[]) => calls.push(['drawImage', ...(args.slice(1) as number[])]),
      restore: () => calls.push(['restore']),
    } as unknown as CanvasRenderingContext2D;

    drawSpriteLayer(ctx, {} as CanvasImageSource, [106, 7, 41, 41], {
      bmpCid: 1, uv: [106, 7, 41, 41], x: -40, y: -66, scaleX: 1, scaleY: -1, rotation: 180,
      transformOrigin: 'bounds',
    });

    expect(calls).toEqual([
      ['save'], ['translate', 1, -25], ['rotate', Math.PI], ['scale', 1, -1],
      ['drawImage', 106, 7, 41, 41, -41, -41, 82, 82], ['restore'],
    ]);
  });

  it('keeps direct bitmap transforms anchored to their matrix translation', () => {
    const calls: Array<[string, ...number[]]> = [];
    const ctx = {
      save: () => calls.push(['save']),
      translate: (x: number, y: number) => calls.push(['translate', x, y]),
      rotate: (angle: number) => calls.push(['rotate', angle]),
      scale: (x: number, y: number) => calls.push(['scale', x, y]),
      drawImage: (...args: unknown[]) => calls.push(['drawImage', ...(args.slice(-4) as number[])]),
      restore: () => calls.push(['restore']),
    } as unknown as CanvasRenderingContext2D;

    drawSpriteLayer(ctx, {} as CanvasImageSource, [0, 0, 24, 15], {
      bmpCid: 4, uv: [0, 0, 24, 15], x: -24, y: -14, scaleX: 1, scaleY: -1, rotation: 0,
      transformOrigin: 'matrix',
    });

    expect(calls).toContainEqual(['translate', -24, -14]);
    expect(calls).toContainEqual(['drawImage', 0, 0, 48, 30]);
  });

  it('keeps Sophia wall-transition layers centered in their rotated bounds', () => {
    const calls: Array<[string, ...number[]]> = [];
    const ctx = {
      save: () => calls.push(['save']),
      translate: (x: number, y: number) => calls.push(['translate', x, y]),
      rotate: (angle: number) => calls.push(['rotate', angle]),
      scale: (x: number, y: number) => calls.push(['scale', x, y]),
      drawImage: (...args: unknown[]) => calls.push(['drawImage', ...(args.slice(-4) as number[])]),
      restore: () => calls.push(['restore']),
    } as unknown as CanvasRenderingContext2D;

    drawSpriteLayer(ctx, {} as CanvasImageSource, [64, 7, 41, 41], {
      bmpCid: 103, uv: [64, 7, 41, 41], x: -52, y: -65.98, scaleX: 1, scaleY: 1, rotation: -90,
      transformOrigin: 'bounds',
    });

    expect(calls).toContainEqual(['translate', -11, -24.98]);
    expect(calls).toContainEqual(['rotate', -Math.PI / 2]);
    expect(calls).toContainEqual(['drawImage', -41, -41, 82, 82]);
  });
});

describe('Wave 1: Extracted vector shapes and blank strobe frames', () => {
  it('extracts solid DefineShape/DefineShape4 frames for Scenery.colorBlue/colorBlack and PullyRopeEnd', async () => {
    const fs = await import('node:fs');
    const manifest = JSON.parse(
      fs.readFileSync('public/assets/extracted/sprites-manifest.json', 'utf8')
    ) as Record<string, SpriteClipDef>;

    const sceneryBlue = manifest.Scenery.frames.find((f) => f.label === 'colorBlue');
    expect(sceneryBlue?.layers.length).toBe(1);
    expect(sceneryBlue?.layers[0]?.uv).toEqual([0, 0, 16, 16]);

    const sceneryBlack = manifest.Scenery.frames.find((f) => f.label === 'colorBlack');
    expect(sceneryBlack?.layers.length).toBe(1);
    expect(sceneryBlack?.layers[0]?.uv).toEqual([0, 0, 16, 16]);

    const pullyPink = manifest.PullyRopeEnd.frames.find((f) => f.label === 'pink');
    const pullyGray = manifest.PullyRopeEnd.frames.find((f) => f.label === 'gray');
    expect(pullyPink?.layers.length).toBe(1);
    expect(pullyGray?.layers.length).toBe(1);
    expect(manifest.CastleFlag.frames.length).toBeGreaterThanOrEqual(5);
    expect(manifest.PullyRope.labels.pullyRope).toBe(1);
  });
});

describe('Wave 3: Hero suits, flash palettes, poses, and animated projectiles', () => {
  const baseHero = (overrides: Partial<import('../types').HeroEntity> = {}): import('../types').HeroEntity => ({
    type: 'mario',
    skinNum: 0,
    x: 100,
    y: 300,
    vx: 0,
    vy: 0,
    facing: 1,
    width: 24,
    height: 32,
    onGround: true,
    inWater: false,
    crouching: false,
    powerTier: 0,
    subWeapon: 'none',
    ammo: 0,
    weaponEnergy: {},
    upgrades: [],
    invulnTimer: 0,
    starTimer: 0,
    wingTimer: 0,
    hammerTimer: 0,
    attackTimer: 0,
    shootAnimTimer: 0,
    chargeTimer: 0,
    dashTimer: 0,
    slideTimer: 0,
    jumpSpinTimer: 0,
    wallClinging: false,
    wallDir: 0,
    climbingVine: false,
    morphBall: false,
    hoverFuel: 100,
    maxHoverFuel: 100,
    sophiaMissileAmmo: 0,
    sophiaHomingMissileAmmo: 0,
    aimX: 0,
    aimY: 0,
    walkFrame: 0,
    dead: false,
    deathTimer: 0,
    bounceCount: 0,
    ...overrides,
  } as import('../types').HeroEntity);

  const baseEnv: import('../engine/renderer').DrawEnv = {
    charId: 'mario',
    charSkin: 0,
    charVariantCol: 1,
    charFlashItem: 0,
    charFlashCol: 0,
    mapSkin: 0,
    enemySkin: 0,
    interfaceSkin: 0,
    themeNum: 1,
    setNum: 1,
    gameBoyFilter: false,
  };

  it('resolves suit columns and Star/ScrewAttack/Charge/Sophia flash items via buildHeroDrawEnv', async () => {
    const { buildHeroDrawEnv } = await import('../engine/renderer');

    // Fire Mario -> col 3; Starman -> item 3
    const fireMario = buildHeroDrawEnv(baseHero({ type: 'mario', powerTier: 2, subWeapon: 'fire_flower' }), baseEnv, 0.1, false);
    expect(fireMario.charVariantCol).toBe(3);
    expect(fireMario.charFlashItem).toBe(0);

    const starMario = buildHeroDrawEnv(baseHero({ type: 'mario', starTimer: 5 }), baseEnv, 0.1, false);
    expect(starMario.charFlashItem).toBe(3);
    expect(starMario.charFlashCol).toBeGreaterThanOrEqual(1);

    // Link Red/Blue rings
    expect(buildHeroDrawEnv(baseHero({ type: 'link', upgrades: ['blueRing'] }), baseEnv, 0, false).charVariantCol).toBe(2);
    expect(buildHeroDrawEnv(baseHero({ type: 'link', upgrades: ['redRing'] }), baseEnv, 0, false).charVariantCol).toBe(3);

    // Samus Varia + Missile + Screw Attack flash
    const variaMissile = buildHeroDrawEnv(
      baseHero({ type: 'samus', upgrades: ['variaSuit'], subWeapon: 'missile' }),
      baseEnv,
      0,
      false
    );
    expect(variaMissile.charVariantCol).toBe(4);
    const screwFlash = buildHeroDrawEnv(
      baseHero({ type: 'samus', onGround: false, jumpSpinTimer: 0.4, upgrades: ['screwAttack'] }),
      baseEnv,
      0.1,
      false
    );
    expect(screwFlash.charFlashItem).toBe(4);

    // MegaMan subWeapon suit + charge kick dash + magma bazooka charge
    const mmMetal = buildHeroDrawEnv(baseHero({ type: 'megaman', subWeapon: 'metal_blade' }), baseEnv, 0, false);
    expect(mmMetal.charVariantCol).toBe(4);
    expect(buildHeroDrawEnv(baseHero({ type: 'megaman', subWeapon: 'charge_kick', dashTimer: 0 }), baseEnv, 0, false).charVariantCol).toBe(1);
    expect(buildHeroDrawEnv(baseHero({ type: 'megaman', subWeapon: 'charge_kick', dashTimer: 0.2 }), baseEnv, 0, false).charVariantCol).toBe(7);

    const magmaCharge = buildHeroDrawEnv(
      baseHero({ type: 'megaman', subWeapon: 'magma_bazooka', chargeTimer: 0.95 }),
      baseEnv,
      0.05,
      false,
      true
    );
    expect(magmaCharge.charFlashItem).toBe(5);
    expect(magmaCharge.charFlashCol).toBeGreaterThanOrEqual(4);

    // Sophia damage palette item 2
    const sophiaHurt = buildHeroDrawEnv(baseHero({ type: 'sophia', invulnTimer: 1.0 }), baseEnv, 0.2, false);
    expect(sophiaHurt.charVariantCol).toBe(0);
    expect(sophiaHurt.charFlashItem).toBe(2);
  });

  it('resolves Mario/MegaMan/Bass/Link/Simon/Bill/Ryu poses with AS3 subClip & offset parity', async () => {
    const { resolvePlayerClipPose } = await import('../engine/renderer');

    // Mario swim vs climb
    const marioSwim = resolvePlayerClipPose(
      baseHero({ type: 'mario', powerTier: 1, onGround: false, inWater: true, vy: 0, vx: 0 }),
      0,
      baseEnv,
      false
    );
    expect(marioSwim.label).toBe('swimStillStart_2');

    // Bass hides MegaManHead while MegaMan keeps head blink
    const bassPose = resolvePlayerClipPose(baseHero({ type: 'bass' }), 0, baseEnv, false);
    expect(bassPose.hiddenSubClips).toContain('MegaManHead');
    const mmClimbShoot = resolvePlayerClipPose(
      baseHero({ type: 'megaman', climbingVine: true, shootAnimTimer: 0.1, aimY: -1 }),
      0,
      baseEnv,
      false
    );
    expect(mmClimbShoot.label).toBe('climbShootUp');

    // Link down-thrust & sword/shield tiers
    const linkDown = resolvePlayerClipPose(
      baseHero({ type: 'link', onGround: false, attackTimer: 0.2, aimY: 1, upgrades: ['magicSword', 'magicShield'] }),
      0,
      baseEnv,
      false
    );
    expect(linkDown.label).toBe('dwnThrustStart');
    expect(linkDown.overrideSubClipFrames?.LinkSword).toBe('sword_3');
    expect(linkDown.overrideSubClipFrames?.LinkShield).toBe('side_2');

    // Simon fall + whip wave_3
    const simonWhip = resolvePlayerClipPose(
      baseHero({ type: 'simon', attackTimer: 0.12, upgrades: ['whipLevel3'] }),
      0,
      baseEnv,
      false
    );
    expect(simonWhip.label).toBe('attack-2');
    expect(simonWhip.overrideSubClipFrames?.SimonWhip).toBe('wave_3');
    expect(resolvePlayerClipPose(baseHero({ type: 'simon', onGround: false, vy: 40 }), 0, baseEnv, false).label).toBe('fall');

    // Bill walk torso-down offset (+2px) & airborne fall subclips
    const billWalk2 = resolvePlayerClipPose(baseHero({ type: 'bill', vx: 120, walkFrame: 1 }), 0, baseEnv, false);
    expect(billWalk2.overrideSubClipFrames?.BillLegs).toBe('walk-2');
    expect(billWalk2.overrideSubClipOffsets?.BillTorso?.y).toBe(2);
    const billFall = resolvePlayerClipPose(baseHero({ type: 'bill', onGround: false, jumpSpinTimer: 0 }), 0, baseEnv, false);
    expect(billFall.overrideSubClipFrames).toEqual({ BillLegs: 'fall', BillTorso: 'fall' });

    // Ryu 5-frame walk & jumpSlash
    const ryuWalk5 = resolvePlayerClipPose(baseHero({ type: 'ryu', vx: 100, walkFrame: 4 }), 0, baseEnv, false);
    expect(ryuWalk5.label).toBe('walkEnd');
    const ryuJumpSlash = resolvePlayerClipPose(
      baseHero({ type: 'ryu', onGround: false, jumpSpinTimer: 0.2, attackTimer: 0.15, upgrades: ['jumpSlash'] }),
      0,
      baseEnv,
      false
    );
    expect(ryuJumpSlash.label).toContain('jumpSlash');
  });

  it('resolves animated projectile labels across MegaMan, Samus, Link, Simon, Ryu, Hammer, and Sophia', async () => {
    const { resolveProjectileClipSpec } = await import('../engine/renderer');
    const mkProj = (kind: import('../types').ProjectileEntity['kind'], extra: Partial<import('../types').ProjectileEntity> = {}) =>
      ({
        id: 1,
        kind,
        x: 0,
        y: 0,
        vx: 100,
        vy: 0,
        width: 16,
        height: 16,
        facing: 1,
        damage: 1,
        age: 0,
        maxAge: 2,
        bounces: 0,
        fromEnemy: false,
        ...extra,
      } as import('../types').ProjectileEntity);

    expect(resolveProjectileClipSpec(mkProj('mega_charge'), 0).label).toBe(5);
    expect(resolveProjectileClipSpec(mkProj('flame_blast', { age: 0.3, vy: 0 }), 0.3)).toEqual({
      clip: 'MegaManProjectile',
      label: 31,
    });
    expect(resolveProjectileClipSpec(mkProj('holy_water', { bounces: 1, vy: 0, age: 0.2 }), 0.2).label).toBeGreaterThanOrEqual(8);
    expect(resolveProjectileClipSpec(mkProj('sophia_missile'), 0)).toEqual({ clip: 'SophiaBullet', label: 4 });
    expect(resolveProjectileClipSpec(mkProj('homing_missile'), 0)).toEqual({ clip: 'SophiaBullet', label: 3 });
    expect(resolveProjectileClipSpec(mkProj('bowser_fire'), 0).clip).toBe('BowserFireBall');
    expect(resolveProjectileClipSpec(mkProj('enemy_hammer', { age: 0.2 }), 0.2).clip).toBe('Hammer');
  });
});

describe('Wave 4: Bitmap HUD parity, ammo icons, MegaManEnergyBar, and CoinSymbol timing', () => {
  it('orders passive and active upgrade icons by AS3 HERO_UPGRADE_ICON_ORDER and deduplicates UPG_/legacy aliases', async () => {
    const { getHeroOrderedUpgradeIconFrames } = await import('../engine/bitmapUi');

    expect(
      getHeroOrderedUpgradeIconFrames('link', [
        'UPG_magicSword',
        'upgLinkRedRing',
        'UPG_bow',
        'UPG_magicSword',
        'UPG_magicBoomerang',
      ])
    ).toEqual(['magicBoomerang', 'bow', 'redRing', 'magicSword']);

    expect(
      getHeroOrderedUpgradeIconFrames('samus', [
        'UPG_screwAttack',
        'upgSamusVariaSuit',
        'UPG_iceBeam',
        'UPG_missile',
      ])
    ).toEqual(['missile', 'iceBeam', 'variaSuit', 'screwAttack']);

    expect(
      getHeroOrderedUpgradeIconFrames('simon', [
        'UPG_axe',
        'UPG_triple',
        'upgSimonWhipLevel3',
      ])
    ).toEqual(['whipLevel3', 'triple', 'axe']);

    expect(
      getHeroOrderedUpgradeIconFrames('ryu', [
        'UPG_scroll',
        'UPG_fireDragonBall',
        'UPG_shuriken',
      ])
    ).toEqual(['shuriken', 'fireDragonBall', 'scroll']);

    expect(
      getHeroOrderedUpgradeIconFrames('bill', [
        'UPG_spread',
        'upgBillRapid2',
        'UPG_rapid1',
      ])
    ).toEqual(['rapid1', 'rapid2', 'spread']);

    expect(
      getHeroOrderedUpgradeIconFrames('megaman', [
        'UPG_energyBalancer',
        'upgMmMetalBlade',
        'UPG_superArm',
      ])
    ).toEqual(['superArm', 'metalBlade', 'energyBalancer']);
  });

  it('resolves exact AS3 HUD ammo icons, x alignment, and numeric counter visibility across all heroes', async () => {
    const { resolveHudAmmoDisplay } = await import('../engine/bitmapUi');

    expect(resolveHudAmmoDisplay({ charId: 'simon', subWeapon: 'dagger', powerupMode: 'modern' })).toEqual({
      frame: 'heartsAmmo',
      x: 6,
      showText: true,
    });
    expect(resolveHudAmmoDisplay({ charId: 'ryu', subWeapon: 'none', powerupMode: 'modern' })).toEqual({
      frame: 'ninjitsuAmmo',
      x: 6,
      showText: true,
    });
    expect(resolveHudAmmoDisplay({ charId: 'link', subWeapon: 'boomerang', powerupMode: 'modern' })).toEqual({
      frame: 'shortBoomerangAmmo',
      x: 10,
      showText: false,
    });
    expect(resolveHudAmmoDisplay({ charId: 'link', subWeapon: 'magic_boomerang', powerupMode: 'modern' })).toEqual({
      frame: 'magicBoomerangAmmo',
      x: 10,
      showText: false,
    });
    expect(resolveHudAmmoDisplay({ charId: 'link', subWeapon: 'boomerang', powerupMode: 'classic' })).toBeNull();
    expect(resolveHudAmmoDisplay({ charId: 'link', subWeapon: 'bow', powerupMode: 'classic' })).toEqual({
      frame: 'bowAmmo',
      x: 6,
      showText: true,
    });
    expect(resolveHudAmmoDisplay({ charId: 'link', subWeapon: 'bomb', powerupMode: 'modern' })).toEqual({
      frame: 'bombAmmo',
      x: 6,
      showText: true,
    });
    expect(resolveHudAmmoDisplay({ charId: 'samus', subWeapon: 'missile', powerupMode: 'modern' })).toEqual({
      frame: 'missileAmmo',
      x: 6,
      showText: true,
    });
    expect(resolveHudAmmoDisplay({ charId: 'sophia', subWeapon: 'homing_missile', powerupMode: 'modern' })).toEqual({
      frame: 'homingMissile',
      x: 6,
      showText: true,
    });
    expect(resolveHudAmmoDisplay({ charId: 'megaman', subWeapon: 'metal_blade', powerupMode: 'modern' })).toEqual({
      frame: 'metalBlade',
      x: 10,
      showText: false,
    });
    expect(resolveHudAmmoDisplay({ charId: 'megaman', subWeapon: 'none', powerupMode: 'modern' })).toBeNull();
  });

  it('computes MegaManEnergyBar frame 0..28 non-inverted and shifts y=78 on tall-head skins', async () => {
    const { getMegaManEnergyBarFrameAndPos } = await import('../engine/bitmapUi');

    expect(getMegaManEnergyBarFrameAndPos('megaman', 0, 112)).toEqual({ frameIdx: 28, x: 32, y: 70 });
    expect(getMegaManEnergyBarFrameAndPos('megaman', 0, 0)).toEqual({ frameIdx: 0, x: 32, y: 70 });
    expect(getMegaManEnergyBarFrameAndPos('megaman', 0, 56)).toEqual({ frameIdx: 14, x: 32, y: 70 });
    expect(getMegaManEnergyBarFrameAndPos('megaman', 1, 112)).toEqual({ frameIdx: 28, x: 32, y: 78 });
    expect(getMegaManEnergyBarFrameAndPos('bass', 4, 80)).toEqual({ frameIdx: 20, x: 32, y: 78 });
    expect(getMegaManEnergyBarFrameAndPos('bass', 2, 80)).toEqual({ frameIdx: 20, x: 32, y: 70 });
  });

  it('reads CoinSymbol turquoise palette delay (4 frames) from bmd_palette_000.png and holds frame 0 before cycling', async () => {
    const fs = await import('node:fs');
    const { vi } = await import('vitest');
    const { decodePngRgba } = await import('../engine/pngDecode');
    const { parsePaletteSheet, readAnimStartFrameDelay, PALETTE_TYPE_INTERFACE } = await import('../engine/paletteSheet');
    const { assets } = await import('../engine/assets');
    const { getCoinSymbolAnimFrame } = await import('../engine/bitmapUi');

    const palPng = decodePngRgba(fs.readFileSync('public/assets/extracted/images/bmd_palette_000.png'));
    const parsedPal = parsePaletteSheet(palPng, true);
    expect(readAnimStartFrameDelay(parsedPal, 1, PALETTE_TYPE_INTERFACE)).toBe(4);

    const spy = vi.spyOn(assets, 'getParsedMainPaletteSync').mockReturnValue(parsedPal);
    try {
      const seq = [0, 1, 2, 3, 4, 5, 6, 7].map((step) => getCoinSymbolAnimFrame(step * 130, 0));
      expect(seq).toEqual([0, 0, 0, 0, 0, 1, 2, 3]);
    } finally {
      spy.mockRestore();
    }
  });

  it('never falls back to system canvas fillText when bitmap font sheet is not yet decoded', async () => {
    const { drawBitmapTextLayout } = await import('../engine/bitmapFont');
    let fillTextCalled = false;
    const ctx = {
      fillText: () => {
        fillTextCalled = true;
      },
      drawImage: () => {},
    } as unknown as CanvasRenderingContext2D;

    drawBitmapTextLayout(
      ctx,
      {
        glyphs: [{ char: 'A', x: 0, y: 0, uv: [0, 0, 8, 8], visible: true }],
        width: 16,
        height: 16,
        cellHeight: 16,
        sheet: null,
      },
      10,
      10
    );
    expect(fillTextCalled).toBe(false);
  });
});



