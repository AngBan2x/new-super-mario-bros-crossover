/**
 * The level behind the title screen: Mario walks through it on his own and nothing hurts him.
 * AS3: level/TitleLevel.gameLoop and checkForJump. The other characters' recorded runs arrive with them (Phase 7).
 */
import type { Game } from './game.ts';
import { TILE } from './tiles.ts';
import { TITLE_WAIT } from './titleScreen.ts';

/** player.vxMax on the title screen. */
const DEMO_SPEED = 110;

export class TitleDemo {
  private time = 0;
  private jump = false;
  private game: Game;

  constructor(game: Game) {
    this.game = game;
    game.mario.invincible = true;
  }

  /** Character.flagDelayTmrLsr: on the title screen the level is beaten as soon as he lets go of the flag pole. */
  get over(): boolean { return this.game.stage !== 'play' && this.game.stage !== 'flag'; }

  step(dt: number): void {
    const g = this.game, m = g.mario;
    this.time += dt;
    const walking = this.time >= TITLE_WAIT && g.stage === 'play';
    if (walking && (m.onGround || (m.waterLevel && m.vy >= 0))) this.jump = !this.jump && this.mustJump();
    g.step(dt, { left: false, right: walking, run: false, jump: walking && this.jump });
    if (walking && m.vx > DEMO_SPEED) m.vx = DEMO_SPEED;
  }

  /** A wall one or two columns ahead, or no floor under him and none at the bottom of the next column (a pit). */
  private mustJump(): boolean {
    const { world, mario: m } = this.game;
    const col = Math.ceil(m.x / TILE), row = Math.round(m.y / TILE);
    if (world.solidAt(col, row - 1) || world.solidAt(col + 1, row - 1)) return true;
    if (!world.solidAt(col - 1, row) && !world.solidAt(col, world.area.rows - 1)) return true;
    return m.waterLevel && m.vx === 0;
  }
}
