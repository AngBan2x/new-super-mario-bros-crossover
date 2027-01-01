/**
 * Port of Level.scrollScreen (positions are screen x in a 512 px wide view; `cam` is the world x of the left edge).
 *  - Default: Mario is centred at 256 (`DEFAULT_*_SCROLL_POS`). With "classic screen scroll" ON (`scrollsLeft` false) the camera never goes back
 *    and Mario pushes it at 240 (`DEFAULT_RIGHT_SCROLL_POS_NO_LEFT_SCROLL`); with it OFF the camera follows him both ways.
 *  - Bowser on screen (arena, only when it scrolls left): the camera advances by itself at 150 px/s while Mario is right of x=51.2 (Mario can
 *    move between 51.2 and 504); once Bowser is gone Mario is re-centred smoothly (`playerUncentered`).
 *  - The camera never goes past the axe while it exists (`screenMaxRightScroll`).
 *  - After the axe (keepPlayerOnRight): Mario is kept near the right edge; at the exit the right limit slides back to 256 at 150 px/s.
 */
export const VIEW_W = 512;
export const SCROLL_SPEED = 150;
const CENTER = 256;
const NO_LEFT_RIGHT = 240;
const ARENA_LEFT = VIEW_W * 0.1;
const ARENA_RIGHT = VIEW_W - 8;

export interface CamInput {
  marioX: number; marioHalfW: number;
  /** A Bowser (alive or falling) is (partly) visible and the game is in play. */
  bowserOnScreen: boolean;
  /** Axe present: arena scroll limit = axe.x + width/2 + 8 - 512 (world x of the camera). */
  axeLimit: number | null;
  /** After the axe was touched. */
  keepOnRight: boolean;
  /** Mario touched the level exit and stopped (Level: player.touchedExit && player.vx == 0). */
  atExit?: boolean;
  marioVx?: number;
  /** The camera also scrolls left (classic screen scroll off). */
  scrollsLeft: boolean;
  mapW: number;
}

export class BossCamera {
  mode: 'normal' | 'arena' | 'afterAxe' = 'normal';
  private left = CENTER; private right = CENTER;
  private uncentered = false;
  /** Mario's auto-walk speed before the exit: the camera keeps exactly this speed until it is done, whether or not he slows down. */
  private walkSpeed = SCROLL_SPEED;
  /** True once the right limit slid past the centre at the exit (the thank-you text appears). */
  exitDone = false;
  reset(): void { this.left = CENTER; this.right = CENTER; this.uncentered = false; this.exitDone = false; this.walkSpeed = SCROLL_SPEED; }

  step(cam: number, dt: number, i: CamInput): number {
    const maxScroll = Math.max(0, i.axeLimit !== null ? i.axeLimit : i.mapW - VIEW_W);
    let sx = i.marioX - cam;
    this.mode = 'normal';
    if (!i.keepOnRight) {
      if (!i.bowserOnScreen) {
        if (!this.uncentered) { this.left = CENTER; this.right = CENTER; }
        else if (sx < CENTER) this.left += SCROLL_SPEED * dt;
        else { this.left = CENTER; this.right = CENTER; this.uncentered = false; }
      } else {
        this.mode = 'arena';
        if (i.scrollsLeft) {
          this.right = ARENA_RIGHT; this.left = ARENA_LEFT;
          if (sx > this.left) { cam = Math.min(cam + SCROLL_SPEED * dt, Math.max(cam, maxScroll)); sx = i.marioX - cam; }
          this.uncentered = true;
        }
      }
    } else {
      this.mode = 'afterAxe';
      this.left = CENTER;
      this.right = VIEW_W - i.marioHalfW - 8;
      if (i.atExit) {
        // Port decision (user): the camera keeps the speed it had while following Mario until Mario is centred, even if he brakes.
        // (The original slides at 150 px/s once Mario stops; it only differs while he is still slowing down.)
        if (!this.exitDone) {
          const follow = i.marioX - cam > this.right ? i.marioX - cam - this.right : 0;
          const target = i.marioX - (i.scrollsLeft ? CENTER : NO_LEFT_RIGHT);
          cam = Math.min(Math.max(cam + this.walkSpeed * dt, cam + follow), Math.max(cam, target), maxScroll);
          if (cam >= target || cam >= maxScroll) this.exitDone = true;
        }
        this.right = this.exitDone ? CENTER : VIEW_W;
        this.left = -VIEW_W;
      } else if (i.marioVx !== undefined && i.marioVx > 0) this.walkSpeed = i.marioVx;
      sx = i.marioX - cam;
    }
    // With the invisible wall the camera is pushed at 240, but not after the axe: there the original's jump to 240 is replaced by the same
    // edge-following as without the wall (port decision, the jump looked abrupt).
    if (!i.scrollsLeft && !i.keepOnRight) this.right = NO_LEFT_RIGHT;
    if (sx > this.right) cam += sx - this.right;
    else if (sx < this.left && i.scrollsLeft) cam += sx - this.left;
    return Math.max(0, Math.min(cam, maxScroll));
  }
}
