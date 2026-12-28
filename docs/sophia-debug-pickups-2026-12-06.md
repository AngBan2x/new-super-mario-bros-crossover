# Sophia debug pickup collision fix — 2026-12-06

## Report

Enemy-dropped Sophia ammo pickups increased the dedicated missile reserves, while ammo pickups spawned from the keyboard debug controls did not reliably collect.

## Cause

`spawnDebugPickup()` positioned pickups using `player.height / 2` and a fixed 72px horizontal offset. That placement assumes the upright character AABB. Sophia's collision rectangle rotates when attached to a wall, so the spawned pickup could be outside the active HRect despite appearing close to the vehicle.

## Change

- Compute the active player collision bounds through `getHeroCollisionBounds()`.
- Position debug pickups beside Sophia and vertically centered against the current oriented hitbox.
- Keep collection and ammo mutation on the normal pickup-collision path; no direct debug-only ammo grant was added.

## Regression coverage

`sophiaDrops.test.ts` spawns regular and homing ammo through the debug helper while Sophia is attached to a wall, verifies both pickup AABBs overlap the oriented hitbox, then runs `collectPickups()` and asserts the independent reserves increase by 6 and 2.
