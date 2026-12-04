import { describe, expect, it } from 'vitest';
import { resolveEffectiveFrameLabel, resolveVisibleLayersForClip, SpriteClipDef } from '../engine/assets';
import { getFlagpoleFlagFrame } from '../engine/renderer';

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
