import { describe, expect, it } from 'vitest';
import { extractFlashPaletteColumns, getPaletteFrameDelayFromRow } from '../engine/assets';
import { clearEnemyDeathRuntimeState } from '../engine/enemies';
import type { EnemyEntity } from '../types';
import {
  getBowserAxeLoopFrame,
  getLinkEnemyExplosionFlashPaletteColumn,
} from '../engine/renderer';

describe('source palette animation timing', () => {
  it('uses the original Link FLASH_GENERAL column sequence and 30ms counter', () => {
    // Extracted Link palette skin 0 / item 8: STANDARD, FLASH, NEW_ROW x3.
    const paletteColumns = [1, 2, 3, 4];

    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0)).toBeNull();
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.029)).toBeNull();
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.03)).toBe(2);
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.06)).toBe(3);
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.09)).toBe(4);
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.12)).toBe(1);
    expect(getLinkEnemyExplosionFlashPaletteColumn(paletteColumns, 0.15)).toBe(2);
  });

  it('honors the shorter flash runs present in other extracted Link skins', () => {
    expect(getLinkEnemyExplosionFlashPaletteColumn([1], 0.03)).toBe(1);
    expect(getLinkEnemyExplosionFlashPaletteColumn([1, 2, 3], 0.03)).toBe(2);
    expect(getLinkEnemyExplosionFlashPaletteColumn([1, 2, 3], 0.06)).toBe(3);
    expect(getLinkEnemyExplosionFlashPaletteColumn([1, 2, 3], 0.09)).toBe(1);
  });

  it('holds BowserAxe on the original map-000 start frame for four extra 130ms ticks', () => {
    // The extracted palette item 60 has COLOR_ANIM_FRAME_DELAY + four colors.
    expect(getBowserAxeLoopFrame(0, 1, 4, 4)).toBe(0);
    expect(getBowserAxeLoopFrame(0.13, 1, 4, 4)).toBe(0);
    expect(getBowserAxeLoopFrame(0.26, 1, 4, 4)).toBe(0);
    expect(getBowserAxeLoopFrame(0.39, 1, 4, 4)).toBe(0);
    expect(getBowserAxeLoopFrame(0.52, 1, 4, 4)).toBe(0);
    expect(getBowserAxeLoopFrame(0.65, 1, 4, 4)).toBe(1);
    expect(getBowserAxeLoopFrame(0.78, 1, 4, 4)).toBe(2);
    expect(getBowserAxeLoopFrame(0.91, 1, 4, 4)).toBe(3);
    expect(getBowserAxeLoopFrame(1.04, 1, 4, 4)).toBe(0);
  });

  it('does not add a palette delay when the source palette has no delay frames', () => {
    expect(getBowserAxeLoopFrame(0.13, 5, 8, 0)).toBe(5);
  });
});

describe('Enemy.die() runtime cleanup', () => {
  it('removes represented properties and stops status/combat timers before death motion', () => {
    const enemy = {
      frozenTimer: 4.5,
      stoppedTimer: 3,
      hitFlashTimer: 0.14,
      ryuHitDelayTimer: 0.2,
      shootTimer: 1.1,
      jumpTimer: 0.8,
      armored: true,
      pierceResistance: 5,
      fireImmune: true,
    } as EnemyEntity;

    clearEnemyDeathRuntimeState(enemy);

    expect(enemy.frozenTimer).toBe(0);
    expect(enemy.stoppedTimer).toBe(0);
    expect(enemy.hitFlashTimer).toBe(0);
    expect(enemy.ryuHitDelayTimer).toBe(0);
    expect(enemy.shootTimer).toBe(0);
    expect(enemy.jumpTimer).toBe(0);
    expect(enemy.armored).toBe(false);
    expect(enemy.pierceResistance).toBe(0);
    expect(enemy.fireImmune).toBe(false);
  });
});

describe('extracted palette marker readers', () => {
  it('extracts only the contiguous FLASH palette rows and NEW_ROW continuations', () => {
    expect(extractFlashPaletteColumns([
      0xffff00ff,
      0xff00ff00,
      0xffff0000,
      0xffff0000,
      0xffffff00,
      0xffff0000,
    ])).toEqual([1, 2, 3]);
    expect(extractFlashPaletteColumns([
      0xffff00ff,
      0xff00ff00,
      0xffff0000,
      0xffff0000,
      0xffff0000,
      0xffffff00,
    ])).toEqual([1, 2, 3, 4]);
  });

  it('counts the BowserAxe frame-delay colors after the turquoise marker', () => {
    expect(getPaletteFrameDelayFromRow([
      0xff00ffff,
      0xff112233,
      0xff445566,
      0,
    ])).toBe(2);
    expect(getPaletteFrameDelayFromRow([
      0xff00ffff,
      0xffffffff,
      0xffffffff,
      0xffffffff,
      0xffffffff,
      0,
    ])).toBe(4);
    expect(getPaletteFrameDelayFromRow([0xffff00ff, 0xff112233, 0])).toBeNull();
  });
});
