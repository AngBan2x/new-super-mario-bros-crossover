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
}
