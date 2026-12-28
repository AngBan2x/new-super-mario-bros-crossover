import { describe, expect, it } from 'vitest';
import { drawSpriteLayer, resolveEffectiveFrameLabel, resolveVisibleLayersForClip, SpriteClipDef } from '../engine/assets';
import { getAnimatedSceneryFrame, getFlagpoleFlagFrame, getLoopingFrameFromLabels, getMegaManChargeKickGraphicFrame, getMegaManChargeProjectileFrame, getMegaManWeaponProjectileFrame, getMegaManChargeKickGraphicPosition, getRyuSwordAttackFrame, getSimonWhipAttackFrame, getSamusScrewAttackPaletteColumn, getSophiaUpgradeIconFrames } from '../engine/renderer';


describe('Mega Man Charge Kick attachment geometry', () => {
  it('tracks the source character height and facing for the attached graphic', () => {
    const slidePose = { x: 100, y: 200, facing: 1, height: 30 } as const;
    const dashPose = { x: 100, y: 200, facing: 1, height: 48 } as const;
    expect(getMegaManChargeKickGraphicPosition(slidePose)).toEqual({ x: 116, y: 185 });
    expect(getMegaManChargeKickGraphicPosition(dashPose)).toEqual({ x: 116, y: 176 });
    expect(getMegaManChargeKickGraphicPosition({ ...slidePose, facing: -1 })).toEqual({ x: 84, y: 185 });
  });

  it('loops the original Charge Kick timeline frames 10–12 at 80ms per frame', () => {
    expect(getMegaManChargeKickGraphicFrame(0)).toBe(10);
    expect(getMegaManChargeKickGraphicFrame(0.079)).toBe(10);
    expect(getMegaManChargeKickGraphicFrame(0.08)).toBe(11);
    expect(getMegaManChargeKickGraphicFrame(0.16)).toBe(12);
    expect(getMegaManChargeKickGraphicFrame(0.24)).toBe(10);
  });
});

describe('Ryu sword attack timeline', () => {
  it('renders all six source frames for standing, falling, and crouching poses', () => {
    const times = [0, 0.045, 0.09, 0.135, 0.18, 0.225];
    expect(times.map(time => getRyuSwordAttackFrame(time, 'stand'))).toEqual([
      'attackStart', 'attack-2', 'attack-3', 'attack-4', 'attack-5', 'attackEnd',
    ]);
    expect(times.map(time => getRyuSwordAttackFrame(time, 'fall'))).toEqual([
      'fallAttackStart', 'fallAttack-2', 'fallAttack-3', 'fallAttack-4', 'fallAttack-5', 'fallAttackEnd',
    ]);
    expect(times.map(time => getRyuSwordAttackFrame(time, 'crouch'))).toEqual([
      'crouchAttackStart', 'crouchAttack-2', 'crouchAttack-3', 'crouchAttack-4', 'crouchAttack-5', 'crouchAttackEnd',
    ]);
  });
});

describe('Simon whip source frame timeline', () => {
  it('renders attackStart, attack-2 and attackEnd at the original 115ms cadence', () => {
    expect(getSimonWhipAttackFrame(0.345, false, 1)).toEqual({
      label: 'attackStart', whipLabel: 'hang_1',
    });
    expect(getSimonWhipAttackFrame(0.23, false, 2)).toEqual({
      label: 'attack-2', whipLabel: 'wave_2',
    });
    expect(getSimonWhipAttackFrame(0.115, false, 3)).toEqual({
      label: 'attackEnd', whipLabel: 'straight_3',
    });
    expect(getSimonWhipAttackFrame(0.115, true, 3).label).toBe('crouchAttackEnd');
  });
});

describe('Ryu Sword Extension layer visibility', () => {
  it('keeps the main blade on frames 1–3 and enables the wave only with the upgrade', () => {
    for (const label of ['attackStart', 'attack-2', 'attack-3', 'fallAttackStart', 'fallAttack-2', 'fallAttack-3', 'crouchAttackStart', 'crouchAttack-2', 'crouchAttack-3']) {
      const normal = resolveVisibleLayersForClip('Ryu', label);
      const extended = resolveVisibleLayersForClip('Ryu', label, { swordExtension: true });
      expect(normal.hiddenLayers.has('swordStg')).toBe(false);
      expect(normal.hiddenLayers.has('swordWaveStg')).toBe(true);
      expect(extended.hiddenLayers.has('swordStg')).toBe(false);
      expect(extended.hiddenLayers.has('swordWaveStg')).toBe(false);
    }
  });

  it('keeps the late sword visible only without Sword Extension', () => {
    for (const label of ['attack-4', 'attack-5', 'fallAttack-4', 'fallAttack-5', 'crouchAttack-4', 'crouchAttack-5']) {
      const normal = resolveVisibleLayersForClip('Ryu', label);
      const extended = resolveVisibleLayersForClip('Ryu', label, { swordExtension: true });
      expect(normal.hiddenLayers.has('swordStg')).toBe(false);
      expect(normal.hiddenLayers.has('swordWaveStg')).toBe(true);
      expect(extended.hiddenLayers.has('swordStg')).toBe(true);
      expect(extended.hiddenLayers.has('swordWaveStg')).toBe(true);
    }
  });
});

describe('Samus Screw Attack palette flash', () => {
  it('cycles the original four power-up palette columns at 30fps', () => {
    expect(getSamusScrewAttackPaletteColumn(0)).toBe(2);
    expect(getSamusScrewAttackPaletteColumn(1 / 30)).toBe(3);
    expect(getSamusScrewAttackPaletteColumn(2 / 30)).toBe(4);
    expect(getSamusScrewAttackPaletteColumn(3 / 30)).toBe(1);
    expect(getSamusScrewAttackPaletteColumn(4 / 30)).toBe(2);
  });
});

describe('shared Scenery timeline frame selection', () => {
  it('animates each connected bush variant on the 280ms stream', () => {
    expect(getAnimatedSceneryFrame('bushGreenLeft', 0)).toBe(1);
    expect(getAnimatedSceneryFrame('bushGreenLeft', 1)).toBe(2);
    expect(getAnimatedSceneryFrame('bushGreenMid', 2)).toBe(7);
    expect(getAnimatedSceneryFrame('bushGreenRight', 3)).toBe(12);
    expect(getAnimatedSceneryFrame('bushGreenSmall', 4)).toBe(13);
  });

  it('animates day, night and lava waves on the 130ms stream', () => {
    expect(getAnimatedSceneryFrame('wavesDayOdd', 0)).toBe(50);
    expect(getAnimatedSceneryFrame('wavesDayEven', 1)).toBe(59);
    expect(getAnimatedSceneryFrame('wavesNight', 2)).toBe(76);
    expect(getAnimatedSceneryFrame('wavesLava', 3)).toBe(69);
    expect(getAnimatedSceneryFrame('wavesLava', 8)).toBe(66);
  });

  it('does not animate scenery without a verified timeline mapping', () => {
    expect(getAnimatedSceneryFrame('treeSmallTop', 10)).toBeNull();
  });
});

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
    expect(lateSlashNoExt.hiddenLayers.has('swordStg')).toBe(false);
    expect(lateSlashNoExt.hiddenLayers.has('swordWaveStg')).toBe(true);

    const lateSlashExt = resolveVisibleLayersForClip('Ryu', 'attack-4', { swordExtension: true });
    expect(lateSlashExt.hiddenLayers.has('swordStg')).toBe(true);
    expect(lateSlashExt.hiddenLayers.has('swordWaveStg')).toBe(true);

    for (const label of ['fallAttack-2', 'crouchAttack-2']) {
      const early = resolveVisibleLayersForClip('Ryu', label, { swordExtension: true });
      expect(early.hiddenLayers.has('swordStg')).toBe(false);
      expect(early.hiddenLayers.has('swordWaveStg')).toBe(false);
    }

    for (const label of ['attackEnd', 'fallAttackEnd', 'crouchAttackEnd']) {
      const ended = resolveVisibleLayersForClip('Ryu', label, { swordExtension: true });
      expect(ended.hiddenLayers.has('swordStg')).toBe(true);
      expect(ended.hiddenLayers.has('swordWaveStg')).toBe(true);
    }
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
  it('plays all four Scenery.flag timeline frames at 130ms intervals', () => {
    expect(getFlagpoleFlagFrame(0)).toBe(94); // zero-based manifest index for SWF frame 95: flag
    expect(getFlagpoleFlagFrame(1)).toBe(95); // next timeline frame
    expect(getFlagpoleFlagFrame(2)).toBe(96); // next timeline frame
    expect(getFlagpoleFlagFrame(3)).toBe(97); // SWF frame 98: flagEnd
    expect(getFlagpoleFlagFrame(4)).toBe(94);
  });
});


describe('Ryu source sword bitmap geometry', () => {
  it('draws the extracted sword and wave crops at the verified 2x bounds without changing source matrices', () => {
    const cases = [
      { uv: [87, 222, 20, 20] as [number, number, number, number], x: 29, y: -64 },
      { uv: [44, 222, 42, 20] as [number, number, number, number], x: 27, y: -52 },
      { uv: [87, 222, 20, 20] as [number, number, number, number], x: 23, y: -68 },
      { uv: [44, 222, 42, 20] as [number, number, number, number], x: 21, y: -56 },
      { uv: [87, 222, 20, 20] as [number, number, number, number], x: 27, y: -54 },
      { uv: [44, 222, 42, 20] as [number, number, number, number], x: 25, y: -42 },
    ];
    for (const entry of cases) {
      const calls: Array<[string, ...number[]]> = [];
      const ctx = {
        save: () => calls.push(['save']),
        translate: (x: number, y: number) => calls.push(['translate', x, y]),
        rotate: (angle: number) => calls.push(['rotate', angle]),
        scale: (x: number, y: number) => calls.push(['scale', x, y]),
        drawImage: (...args: unknown[]) => calls.push(['drawImage', ...(args.slice(1) as number[])]),
        restore: () => calls.push(['restore']),
      } as unknown as CanvasRenderingContext2D;
      const [width, height] = entry.uv.slice(2);
      drawSpriteLayer(ctx, {} as CanvasImageSource, entry.uv, {
        bmpCid: 95, uv: entry.uv, x: entry.x, y: entry.y, scaleX: 1, scaleY: 1, rotation: 0,
        transformOrigin: 'bounds',
      });
      expect(calls).toContainEqual(['drawImage', ...entry.uv, entry.x, entry.y, width * 2, height * 2]);
      expect(calls).not.toContainEqual(['scale', 2, 2]);
    }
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

 
describe('Ryu Classic projectile animation loops', () => {
  const labels = {
    shurikenStart: 9, shurikenEnd: 11,
    windmillShurikenStart: 12, windmillShurikenEnd: 14,
    fireWheelStart: 15, fireWheelEnd: 17,
  };

  it.each([
    ['shurikenStart', 'shurikenEnd', 8],
    ['windmillShurikenStart', 'windmillShurikenEnd', 11],
    ['fireWheelStart', 'fireWheelEnd', 14],
  ])('loops %s through %s at the source 30fps cadence', (start, end, firstFrame) => {
    expect(getLoopingFrameFromLabels(labels, start, end, 0, 1000 / 30)).toBe(firstFrame);
    expect(getLoopingFrameFromLabels(labels, start, end, 1 / 30, 1000 / 30)).toBe(firstFrame + 1);
    expect(getLoopingFrameFromLabels(labels, start, end, 2 / 30, 1000 / 30)).toBe(firstFrame + 2);
    expect(getLoopingFrameFromLabels(labels, start, end, 3 / 30, 1000 / 30)).toBe(firstFrame);
  });

  it('falls back to the source start label when extracted labels are unavailable', () => {
    expect(getLoopingFrameFromLabels(undefined, 'fireWheelStart', 'fireWheelEnd', 1, 1000 / 30))
      .toBe('fireWheelStart');
  });
});


describe('Mega Man charge projectile MovieClip loops', () => {
  const labels = {
    weakChargeStart: 4,
    weakChargeEnd: 5,
    strongChargeStart: 6,
    strongChargeEnd: 9,
  };

  it('loops weak charge through its two source frames at the SWF 24fps rate', () => {
    expect(getMegaManChargeProjectileFrame('mega_charge_weak', 0, labels)).toBe(3);
    expect(getMegaManChargeProjectileFrame('mega_charge_weak', 1 / 24, labels)).toBe(4);
    expect(getMegaManChargeProjectileFrame('mega_charge_weak', 2 / 24, labels)).toBe(3);
  });

  it('loops strong charge through its four source frames at the 30fps timer rate', () => {
    expect([0, 1, 2, 3, 4].map(frame =>
      getMegaManChargeProjectileFrame('mega_charge', frame / 30, labels)
    )).toEqual([5, 6, 7, 8, 5]);
  });

  it('falls back to the source start label if the extracted timeline is unavailable', () => {
    expect(getMegaManChargeProjectileFrame('mega_charge_weak', 1, undefined))
      .toBe('weakChargeStart');
    expect(getMegaManChargeProjectileFrame('mega_charge', 1, undefined))
      .toBe('strongChargeStart');
  });
});


describe('Mega Man weapon projectile MovieClip timers', () => {
  const labels = {
    metalBladeStart: 16,
    metalBladeEnd: 17,
    screwCrusherStart: 55,
    screwCrusherEnd: 56,
    flameBlastFlameStart: 26,
    flameBlastFlameEnd: 40,
  };

  it('loops Metal Blade and Screw Crusher on the source 75ms moderate timer', () => {
    expect([0, 1, 2, 3].map(tick =>
      getMegaManWeaponProjectileFrame('metal_blade', tick * 0.075, labels)
    )).toEqual([15, 16, 15, 16]);
    expect([0, 1, 2, 3].map(tick =>
      getMegaManWeaponProjectileFrame('screw_crusher', tick * 0.075, labels)
    )).toEqual([54, 55, 54, 55]);
  });

  it('advances Flame Blast ground burst at the source 50ms accurate timer', () => {
    expect([0, 1, 14, 15].map(tick =>
      getMegaManWeaponProjectileFrame('flame_blast', tick * 0.05, labels)
    )).toEqual([25, 26, 39, 25]);
  });

  it('falls back to source start labels when the extracted clip labels are unavailable', () => {
    expect(getMegaManWeaponProjectileFrame('metal_blade', 1)).toBe('metalBladeStart');
    expect(getMegaManWeaponProjectileFrame('screw_crusher', 1)).toBe('screwCrusherStart');
    expect(getMegaManWeaponProjectileFrame('flame_blast', 1)).toBe('flameBlastFlameStart');
  });
});
