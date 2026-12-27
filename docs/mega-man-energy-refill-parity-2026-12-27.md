# Mega Man / Bass weapon-energy refill parity — 2026-12-27

## Original behavior

The upstream `MegaManBase.weaponEnergyTouch()` establishes the refill contract:

- Refill advances in **50ms** timer ticks.
- Each tick restores **4 energy units**.
- While a refill is active, the level calls `freezeGame(false)`; the gameplay loop, player/enemy updates and shared scenery timers stop, while the independent energy timer continues.
- Energy pickups collected during an active refill are queued in `energiesGottenSimultaneously`. Completion processes the queue with `pop()`, so simultaneous pickups are **LIFO**, not FIFO.
- Refill target priority is the current primary weapon, then the secondary weapon; with Energy Balancer, the least-filled active weapon is selected.

Source references:
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/characters/base/MegaManBase.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/characters/MegaMan.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/characters/Bass.as
- https://github.com/JayPavlina/super-mario-bros-crossover/blob/83974eb7b3d554b9c8c5da07f64bfd608f3f65fc/src/com/smbc/level/Level.as

## Port corrections

- The refill queue now uses `pop()` to preserve source LIFO order.
- Energy Balancer's stable tie-break order now follows the source `AMMO_ARR` order for the supported Mega Man/Bass weapons.
- `updateMegaManEnergyRefill()` reports whether a refill remains active. `updateGameState()` advances that independent 50ms refill timer and returns early while it remains active, freezing gameplay, scenery and other game timers. When the final refill tick completes, normal gameplay resumes.
- The refill timer continues even if the frame delta is zero; gameplay remains frozen until the refill actually ends.

Regression coverage:
- `megaManEnergy.test.ts`: simultaneous pickups are processed LIFO; Energy Balancer ties use source ammo order.
- `physicsCollision.test.ts`: energy advances while gameplay elapsed time and player movement remain frozen, then gameplay resumes after the final tick.

The supported per-weapon energy pools and primary/secondary/Energy Balancer selection remain in place. Browser acceptance and any weapon not obtainable in the source build remain separate scope items.
