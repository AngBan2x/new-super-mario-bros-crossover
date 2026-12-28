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

Implementation commits:
- `ebd056dbdef812fad90432ad46778f15903b381c` — process simultaneous energy pickups in source LIFO order.
- `b9f5893f049a849c91074e586810d7bc8cb2f152` — align Energy Balancer tie order with source `AMMO_ARR`.
- `d0d499bb149b9666feafa1b282b3ea8e26f1230a` and `946a4d3a87da87cc9a0530e1d9dac1871b17e7df` — expose active refill state and freeze gameplay while the independent refill timer advances.
- `11b464f8282b66bda6fcb0e14c75bca191e1d09e` and `ee9cc127b30ac844d66fb62b1407010d97651bac` — verify gameplay freeze and preserve it when frame delta is zero.

CI run 52138326412 passed tests, type-check, build and Playwright browser smoke. The browser smoke does not include local original NSF payloads.
