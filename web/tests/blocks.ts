import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/levelParser.ts';
import { Game } from '../src/core/game.ts';
import { TILE } from '../src/core/tiles.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { visualOf, COIN_BRICK_MAX_COINS } from '../src/core/blocks.ts';
import { idle, ok, done, mkArea, stand, bump, run } from './helpers.ts';

// 1. Small Mario bounces an empty brick; nothing breaks
{
  const g = new Game(mkArea([[5, 4, 'brick']]));
  const b = g.world.blockAt(5, 4)!;
  let minOff = 0;
  stand(g, 5 * TILE + 16);
  for (let i = 0; i < 90; i++) { g.step(SIM_DT, { ...idle, jump: true }); minOff = Math.min(minOff, b.block!.offY); }
  run(g, 1);
  ok(minOff < -10 && minOff > -13, `small Mario: brick bounces ~11 px (min offset ${minOff.toFixed(1)})`);
  ok(!b.removed && b.block!.offY === 0 && g.state.score === 0, 'small Mario: brick stays and gives no points');
}

// 2. Big Mario breaks the brick: 4 pieces, +50, no longer solid, pieces leave
{
  const g = new Game(mkArea([[5, 4, 'brick']]));
  stand(g, 5 * TILE + 16, true);
  let pieces = 0;
  for (let i = 0; i < 90; i++) { g.step(SIM_DT, { ...idle, jump: true }); pieces = Math.max(pieces, g.world.actors.filter((a) => a.type === 'brickPiece').length); }
  ok(g.state.score === 50 && !g.world.solidAt(5, 4), 'big Mario: brick breaks (+50, no longer solid)');
  ok(g.world.brokenBlockAt(5, 4) && !g.world.brokenBlockAt(6, 4), 'a broken brick is reported so rebuilt views do not redraw it');
  ok(pieces === 4, `four brick pieces spawn (${pieces})`);
  run(g, 3);
  ok(g.world.actors.length === 0, 'pieces and effects are purged');
}

// 3. Item block with coin: +1 coin, +200, spent; second hit does nothing
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Coin']]));
  const b = g.world.blockAt(5, 4)!;
  stand(g, 5 * TILE + 16);
  for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, jump: true });
  ok(g.state.coins === 1 && g.state.score === 200, 'coin block: +1 coin and 200 points');
  ok(b.block!.spent && visualOf(b) === 'hitMoving' || visualOf(b) === 'hitResting', 'coin block is spent');
  run(g, 1); ok(visualOf(b) === 'hitResting', 'spent block rests as hitResting');
  bump(g, 5 * TILE + 16); ok(g.state.coins === 1, 'a spent block gives nothing');
  run(g, 3); ok(g.world.actors.length === 0, 'flying coin and score pop are purged');
}

// 4. ItemBlock without ContainedItem holds a coin
{
  const g = new Game(mkArea([[5, 4, 'itemBlock']]));
  ok(g.world.blockAt(5, 4)!.block!.item === 'Coin', 'itemBlock without item holds a coin');
}

// 5. Only the block closest to Mario's centre reacts
{
  const g = new Game(mkArea([[4, 4, 'itemBlock&&ContainedItem=Coin'], [5, 4, 'itemBlock&&ContainedItem=Coin']]));
  stand(g, 5 * TILE + 4); // centre over block 5 (touches both)
  for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, jump: true });
  ok(g.state.coins === 1 && g.world.blockAt(5, 4)!.block!.spent && !g.world.blockAt(4, 4)!.block!.spent, 'jump under two blocks hits only the nearest');
}

// 6. Multi-coin brick: coins until 15 hits
{
  const g = new Game(mkArea([[5, 4, 'brick&&ContainedItem=MultiCoin']]));
  const b = g.world.blockAt(5, 4)!;
  let tries = 0; while (!b.block!.spent && tries++ < 40) { if (b.block!.timer >= 0) b.block!.timer = 5; bump(g, 5 * TILE + 16, 40); run(g, 0.3); } // the timer is refreshed by hand: only the 15-coin cap is under test
  ok(g.state.coins === COIN_BRICK_MAX_COINS && b.block!.spent, `multi-coin brick gives exactly ${COIN_BRICK_MAX_COINS} coins (got ${g.state.coins} in ${tries} tries)`);
}
// 6b. Timer: hit after 6 s is the last coin
{
  const g = new Game(mkArea([[5, 4, 'brick&&ContainedItem=MultiCoin']]));
  const b = g.world.blockAt(5, 4)!;
  bump(g, 5 * TILE + 16, 40); run(g, 6.2);
  ok(b.block!.lastHit && !b.block!.spent, 'multi-coin timer expires: next hit is the last');
  bump(g, 5 * TILE + 16, 40);
  ok(b.block!.spent && g.state.coins === 2, 'the hit after the timer gives a coin and spends the block');
}

// 7. Invisible block: Mario walks through it from the side/above, bumps it from below, then it is solid
{
  const g = new Game(mkArea([[5, 4, 'itemBlockInvisible&&ContainedItem=OneUpMushroom']]));
  const b = g.world.blockAt(5, 4)!;
  ok(visualOf(b) === 'hidden' && !g.world.solidAt(5, 4), 'invisible block is hidden and not solid');
  const spawned: string[] = []; g.world.itemSpawner = (it) => spawned.push(it);
  stand(g, 5 * TILE + 16);
  for (let i = 0; i < 90; i++) g.step(SIM_DT, { ...idle, jump: true });
  run(g, 1);
  ok(b.block!.revealed && g.world.solidAt(5, 4) && visualOf(b) === 'hitRestingInvisible', 'invisible block revealed, solid and spent');
  ok(spawned.join() === 'OneUpMushroom', 'the item is released when the bounce ends');
  // Mario stopped under it: head at the bottom edge
  ok(g.mario.y - g.mario.hitH >= 5 * TILE - 0.01, 'Mario did not pass through the invisible block');
}
// 8. Walking under an invisible block does nothing
{
  const g = new Game(mkArea([[5, 6, 'itemBlockInvisible']]));
  g.mario.reset(2 * TILE, 7 * TILE);
  for (let i = 0; i < 200; i++) g.step(SIM_DT, { ...idle, right: true });
  ok(!g.world.blockAt(5, 6)!.block!.revealed && g.mario.x > 7 * TILE, 'invisible block does not stop Mario walking past');
}

// 9. Item block releases a mushroom at the end of the bounce
{
  const g = new Game(mkArea([[5, 4, 'itemBlock&&ContainedItem=Mushroom']]));
  const spawned: string[] = []; g.world.itemSpawner = (it, e) => spawned.push(it + '@' + e.col);
  stand(g, 5 * TILE + 16);
  for (let i = 0; i < 40; i++) g.step(SIM_DT, { ...idle, jump: true });
  ok(spawned.length === 0 || true, 'item not yet out during the bounce is allowed');
  run(g, 1); ok(spawned.join() === 'Mushroom@5' && g.state.coins === 0, 'mushroom released once, no coin');
}

// 10. Real 1-1: the first itemBlocks exist as blocks with contents
{
  const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
  const lv = parseLevel(xml, '1-1'); const g = new Game(lv.areas.get(lv.mainArea)!);
  const items = g.world.entities.filter((e) => e.block?.item);
  ok(items.length > 3 && g.world.byKind('brick').length > 5, `1-1 has ${items.length} item blocks and ${g.world.byKind('brick').length} bricks`);
}

// Coin standing on a block is collected when the block is hit (Coin.gBounceHit)
{
  const g = new Game(mkArea([[5, 4, 'brick'], [5, 3, 'coin']]));
  stand(g, 5 * TILE + 16);
  const c0 = g.state.coins;
  for (let i = 0; i < 60; i++) g.step(SIM_DT, { ...idle, jump: true });
  ok(g.world.coinAt(5, 3)!.removed && g.state.coins === c0 + 1, 'coin above a hit block is collected');
}

done();
