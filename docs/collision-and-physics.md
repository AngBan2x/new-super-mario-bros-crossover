# Hitboxes, Physics & Collision Parity

This document captures the Milestone 5 alignment between the TypeScript engine (`src/data/catalog.ts`, `src/engine/levels.ts`, `src/engine/physics.ts`, `src/engine/enemies.ts`, `src/engine/combat.ts`) and the ActionScript 3 SWF reference (`src/com/smbc/`).

## 1. SWF `hRect` Hero & Enemy Hitboxes

Every playable hero and enemy now uses exact SWF `hRect` dimensions measured from the extracted character and enemy sprite definitions (with bottom-center `x, y` anchoring):

| Entity | Standing `w × h` | Crouch / Morph / Shell Height | Source |
| --- | --- | --- | --- |
| Mario / Luigi | `26 × 30` (Big: `26 × 56`) | `30` | `CHAR_META` (`src/data/catalog.ts`) |
| Link | `27 × 30` | `30` | `CHAR_META` |
| Mega Man / Bass | `27 × 48` | `30` (Slide) | `CHAR_META` |
| Samus Aran | `27 × 62` | `31` (Crouch) / `26` (Morph Ball) | `CHAR_META` |
| Simon Belmont | `27 × 60` | `31` | `CHAR_META` |
| Bill Rizer | `27 × 63` | `30` | `CHAR_META` |
| Ryu Hayabusa | `27 × 54` | `31` | `CHAR_META` |
| Sophia III | `38 × 31` | `31` | `CHAR_META` |
| Goomba | `28 × 30` | — | `getEnemyDimensions` (`src/engine/levels.ts`) |
| Koopa / Parakoopa | `28 × 28` | `26` | `getEnemyDimensions` |
| Beetle / SpikeTop / Special | `27 × 32` | `26` (Beetle) | `getEnemyDimensions` |
| Spiny | `28 × 26` | — | `getEnemyDimensions` |
| Piranha Plant | `28 × 38` | — | `getEnemyDimensions` |
| Cheep / Fire Enemy / Podoboo | `30 × 30` | — | `getEnemyDimensions` |
| Bullet Bill | `32 × 28` | — | `getEnemyDimensions` |
| Lakitu | `32 × 32` | — | `getEnemyDimensions` |
| Blooper | `30 × 48` | — | `getEnemyDimensions` |
| Hammer Bro | `20 × 36` | — | `getEnemyDimensions` |
| Bowser | `29 × 48` | — | `getEnemyDimensions` |

## 2. Physics & Collision Fixes

1. **Uncrouch / Unmorph Headroom Lock (`canOccupyBox`)**:
   - Before releasing `crouching`, `morphBall`, or ending a `slideTimer`, `updatePlayerPhysics` checks `canOccupyBox(state, p.x, p.y, meta.baseWidth, standingHeight)`.
   - Heroes remain crouched/morphed under 1-tile ceilings instead of clipping upward into solid tiles, and can crawl out horizontally when `forcedCrouch` is active.
2. **Overhead Single-Block Priority & Corner Rounding (`CORNER_ROUNDING_AMOUNT = 9`)**:
   - When grazing the outer edge (`<= 9px` horizontal overlap) of a single overhead solid tile whose neighbor is open, the hero is smoothly nudged past the corner without halting upward momentum.
   - When multiple solid blocks are struck on an upward jump, non-`sophia` heroes trigger `hitBlockFromBelow` on only the single block whose center is closest to `p.x`.
3. **Downward Moving Platform Carry**:
   - Landing bounds include `Math.max(4, Math.abs(plat.vy) * dt + 4)` vertical slack so players stay stably grounded on descending platforms instead of oscillating airborne every frame.
4. **Enemy Wall, Ledge & Shell Rules (`src/engine/enemies.ts`)**:
   - Separated Bullet Bill blaster timer into `tile.blasterCooldown` (removing conflict with `tile.bumpVel`).
   - Replaced single-pixel `midRow` enemy horizontal wall checks with full `[topRow..botRow]` scanning and snapped enemies outside the struck tile prior to reversing.
   - Kicked sliding shells break adjacent `brick` tiles via `hitBlockFromBelow(..., true)` upon horizontal impact.
   - Red Koopas check ground support directly beneath their leading foot only while grounded, and waking shells restore their native `getEnemyDimensions(kind).height` (`28px` / `32px`) instead of `44px`.
   - Player-vs-enemy downward stomp detection uses AS3 `STOMP_PADDING = 15`.
5. **Projectile AABB & Melee Tile Interaction (`src/engine/combat.ts`)**:
   - `findOverlappingSolidTiles` checks full projectile bounding boxes (`pr.width × pr.height`) against solid tiles, distinguishing floor bounce surfaces from side/ceiling walls for bouncing Mario/Luigi fireballs.
   - Link's sword (including aerial up/down thrusts), Simon's whip, and Ryu's Dragon Sword trigger `hitBlockFromBelow` on intersecting `brick` and `qblock` tiles once per swing.
