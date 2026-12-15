/**
 * Area-owned runtime state retained by the original Level.areaStatsArr when
 * leaving an area and restored by Level.rebuildLevel() when returning.
 *
 * Player identity, level-scoped timers, transient projectiles/effects and
 * global score/time are deliberately excluded.
 */
import { SCREEN_HEIGHT } from '../data/catalog';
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
  | 'lavaFireBalls'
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
    lavaFireBalls: state.lavaFireBalls,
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

  // Fly.rearm() calls landOnGround() only when grounded. That transition
  // stops horizontal motion, clears vertical motion, and restarts its 150ms
  // one-shot jump timer; airborne flies retain their current trajectory.
  for (const enemy of state.enemies) {
    if (enemy.kind !== 'fly' || enemy.state !== 'active' || !enemy.flyOnGround) continue;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.jumpTimer = 0.15;
  }

  // LavaFireBall.rearm() returns each projectile to its below-screen pose.
  for (const hazard of state.lavaFireBalls ?? []) {
    hazard.y = state.cameraY + SCREEN_HEIGHT + hazard.height / 2;
    hazard.vy = 0;
    hazard.rising = false;
    hazard.waitTimer = 0.75 + Math.random() * 1.25;
  }

  // Vine.rearm() restores the stage-start vine's player handoff. The port
  // models that handoff as a one-shot auto-climb when the vine is fully grown.
  const starterVines = state.vines.filter((vine) => vine.autoClimb);
  if (starterVines.length > 0) {
    for (const vine of starterVines) vine.autoClimbStarted = false;
    state.player.vineHidden = true;
    state.player.climbingVine = false;
    state.player.vineId = undefined;
    state.player.vineAutoClimb = false;
    state.player.vineExitPending = false;
  }
}
