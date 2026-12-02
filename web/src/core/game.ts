/**
 * Game = one play session of an area: world + Mario + state, advanced one fixed step at a time.
 * The scene only feeds input and draws; tests drive this class directly (no Phaser).
 */
import type { Area } from './levelParser.ts';
import { World } from './world.ts';
import { GameState } from './gameState.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { processHeadHits } from './blocks.ts';

export class Game {
  readonly world: World;
  readonly mario: Mario;
  readonly state: GameState;

  constructor(area: Area, state: GameState = new GameState()) {
    this.state = state;
    this.world = new World(area, state);
    this.mario = new Mario(area, this.world);
  }

  step(dt: number, input: Input): void {
    this.mario.step(dt, input);
    processHeadHits(this.world, this.mario.headHits, this.mario.x, this.mario.brickState);
    // A growing/shrinking Mario freezes the rest of the world (freezeGame() in the original).
    if (!this.mario.freezesWorld) this.world.update(dt);
  }
}
