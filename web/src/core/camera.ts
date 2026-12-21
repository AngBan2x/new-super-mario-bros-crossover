/**
 * Camera scroll rules of Level.scrollScreen that differ from "centre on Mario" (positions are screen x, 512 px wide view):
 *  - Bowser on screen (boss arena): the camera advances by itself at 150 px/s while Mario is right of x=51.2, up to the
 *    arena end (axe.x + 16 + 8 - 512); Mario may walk anywhere between 51.2 and 504.
 *  - After the axe (keepPlayerOnRight): Mario is kept near the right edge (512 - hWidth/2 - 8) up to the map end.
 *  - Otherwise: normal centring at 256 (the port's camera never goes backwards).
 */
export const VIEW_W = 512;
export const SCROLL_SPEED = 150;
const CENTER = 256;
const ARENA_LEFT = 51.2;
const ARENA_RIGHT = VIEW_W - 8;

export interface CamInput {
  marioX: number; marioHalfW: number;
  /** A live Bowser is (partly) visible and the game is in play. */
  bowserOnScreen: boolean;
  /** Axe present: arena scroll limit = axe.x + 16 + 8 - 512 (world x of the camera). */
  axeLimit: number | null;
  /** After the axe was touched. */
  keepOnRight: boolean;
  /** Mario touched the level exit and stopped (Level: player.touchedExit && player.vx == 0). */
  atExit?: boolean;
  mapW: number;
}

export class BossCamera {
  /** Last logic used, for tests. */
  mode: 'normal' | 'arena' | 'afterAxe' = 'normal';
  /** rightScrollPos while it slides back to the centre at the exit; `exitDone` once it passed it (the thank-you text appears). */
  private exitRight: number | null = null;
  exitDone = false;
  reset(): void { this.exitRight = null; this.exitDone = false; }

  step(cam: number, dt: number, i: CamInput): number {
    const maxScroll = i.axeLimit !== null ? Math.min(i.axeLimit, i.mapW - VIEW_W) : i.mapW - VIEW_W;
    let left = CENTER, right = CENTER;
    this.mode = 'normal';
    if (i.keepOnRight) {
      this.mode = 'afterAxe';
      right = VIEW_W - i.marioHalfW - 8;
      if (i.atExit) {
        this.exitRight = (this.exitRight ?? right) - SCROLL_SPEED * dt;
        if (this.exitRight < CENTER) this.exitDone = true; else right = this.exitRight;
        if (this.exitDone) right = CENTER;
      }
    } else if (i.bowserOnScreen) {
      this.mode = 'arena';
      right = ARENA_RIGHT; left = ARENA_LEFT;
      if (i.marioX - cam > left) cam = Math.min(cam + SCROLL_SPEED * dt, Math.max(cam, maxScroll));
    }
    const sx = i.marioX - cam;
    if (sx > right) cam += sx - right;
    return Math.max(0, Math.min(cam, Math.max(0, i.mapW - VIEW_W)));
  }
}
