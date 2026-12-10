/**
 * Area-owned runtime state retained by the original Level.areaStatsArr when
 * leaving an area and restored by Level.rebuildLevel() when returning.
 *
 * Player identity, level-scoped timers, transient projectiles/effects and
 * global score/time are deliberately excluded.
 */
import { GameState } from '../types';

export type CachedAreaRuntime = Pick<
  GameState,
  | 'tiles'
  | 'scenery'
  | 'pipeWarps'
  | 'teleporters'
  | 'spawners'
  | 'platforms'
  | 'springs'
  | 'vines'
  | 'fireBars'
  | 'flagpole'
  | 'axe'
  | 'castleDoor'
  | 'castleFlag'
  | 'checkpoint'
  | 'playerStart'
  | 'enemies'
  | 'pickups'
  | 'nextSceneryWaveVariant'
>;

export function captureAreaRuntime(state: GameState): CachedAreaRuntime {
  return {
    tiles: state.tiles,
    scenery: state.scenery,
    pipeWarps: state.pipeWarps,
    teleporters: state.teleporters,
    spawners: state.spawners,
    platforms: state.platforms,
    springs: state.springs,
    vines: state.vines,
    fireBars: state.fireBars,
    flagpole: state.flagpole,
    axe: state.axe,
    castleDoor: state.castleDoor,
    castleFlag: state.castleFlag,
    checkpoint: state.checkpoint,
    playerStart: state.playerStart,
    enemies: state.enemies,
    pickups: state.pickups,
    nextSceneryWaveVariant: state.nextSceneryWaveVariant,
  };
}

export function restoreAreaRuntime<T extends GameState>(
  state: T,
  cached: CachedAreaRuntime
): void {
  Object.assign(state, cached);

  // PiranhaGreen.rearm() in the original explicitly returns the plant below
  // its pipe, resets its rise state and zeroes vertical velocity. In this
  // data-driven port, animTimer=0 is the hidden phase of updateEnemyAI().
  for (const enemy of state.enemies) {
    if (!enemy.kind.startsWith('piranha')) continue;
    enemy.animTimer = 0;
    enemy.vy = 0;
    enemy.y = enemy.baseY;
  }
}
