import { afterEach, describe, expect, it } from 'vitest';
import { assets } from '../engine/assets';
import { damageEnemy } from '../engine/enemies';
import { spawnSophiaExplosion, updateEffects } from '../engine/effects';
import { makeEnemy, createHeroEntity } from '../engine/levels';
import { damagePlayer } from '../engine/physics';
import { GameState } from '../types';

const previousManifest = () => assets.spritesManifest;

function installExplosionManifest(): void {
  assets.spritesManifest = {
    SophiaExplosion: {
      labels: {
        bulletExplodeStart: 2,
        bulletExplodeEnd: 4,
        enemyDieStart: 5,
        enemyDieEnd: 8,
        playerDieStart: 9,
        playerDieEnd: 12,
      },
      frames: Array.from({ length: 12 }, () => ({ layers: [] })),
    },
  } as unknown as typeof assets.spritesManifest;
}

describe('SophiaExplosion timeline', () => {
  const originalManifest = previousManifest();

  afterEach(() => {
    assets.spritesManifest = originalManifest;
  });

  it('uses each original label range and advances at 30 fps', () => {
    installExplosionManifest();
    const state = { effects: [] } as unknown as GameState;

    expect(spawnSophiaExplosion(state, 'bullet', 10, 20)).toBe(true);
    expect(spawnSophiaExplosion(state, 'enemy', 30, 40)).toBe(true);
    expect(spawnSophiaExplosion(state, 'player', 50, 60)).toBe(true);

    expect(state.effects).toMatchObject([
      { kind: 'sophia_explosion', sophiaExplosionType: 'bullet', x: 10, y: 20, frameStart: 1, frameEnd: 3, maxAge: 3 / 30 },
      { kind: 'sophia_explosion', sophiaExplosionType: 'enemy', x: 30, y: 40, frameStart: 4, frameEnd: 7, maxAge: 4 / 30 },
      { kind: 'sophia_explosion', sophiaExplosionType: 'player', x: 50, y: 60, frameStart: 8, frameEnd: 11, maxAge: 4 / 30 },
    ]);
  });

  it('falls back without inventing frame ranges when the extracted clip labels are missing', () => {
    assets.spritesManifest = {
      SophiaExplosion: { labels: {}, frames: [{ layers: [] }] },
    } as unknown as typeof assets.spritesManifest;
    const state = { effects: [] } as unknown as GameState;

    expect(spawnSophiaExplosion(state, 'bullet', 12, 24)).toBe(false);
    expect(state.effects[0]).toMatchObject({ kind: 'explosion', x: 12, y: 24 });
  });

  it('removes an enemy immediately and creates the dedicated enemy-death sequence', () => {
    installExplosionManifest();
    const enemy = makeEnemy('goomba', 120, 160);
    const state = {
      enemies: [enemy],
      effects: [],
      score: 0,
    } as unknown as GameState;

    damageEnemy(state, enemy, enemy.hp, [], 100, 'sophia');

    expect(state.enemies).toHaveLength(0);
    expect(state.effects).toContainEqual(expect.objectContaining({
      kind: 'sophia_explosion',
      sophiaExplosionType: 'enemy',
      x: enemy.x,
      y: enemy.y - enemy.height / 2,
    }));
    expect(state.score).toBe(enemy.scoreValue);
  });

  it('uses the player-death sequence for Sophia instead of the generic death cue', () => {
    installExplosionManifest();
    const player = createHeroEntity('sophia', 0, 100, 100);
    player.hp = 1;
    player.powerTier = 0;
    const state = { player, effects: [] } as unknown as GameState;

    damagePlayer(state);

    expect(player.dead).toBe(true);
    expect(state.effects).toContainEqual(expect.objectContaining({
      kind: 'sophia_explosion',
      sophiaExplosionType: 'player',
      x: player.x,
      y: player.y,
    }));
  });

  it('removes the sequence when its terminal frame duration elapses', () => {
    installExplosionManifest();
    const state = { effects: [] } as unknown as GameState;
    spawnSophiaExplosion(state, 'bullet', 10, 20);

    updateEffects(state, 3 / 30);

    expect(state.effects).toHaveLength(0);
  });
});
