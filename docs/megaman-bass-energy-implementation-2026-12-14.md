# Mega Man / Bass weapon-energy implementation   2026-12-14

## Source contract
Pinned original AS3 revision: 83974eb7b3d554b9c8c5da07f64bfd608f3f65fc.
MegaManBase.MAX_WPN_ENGY is 112; ENERGY_TMR_DUR is 50 ms; each tick restores MegaManEnergyBar.NUM_UNITS_PER_BAR = 4. Small and big pickups represent 8 and 40 energy. MegaManBase prioritizes the primary energy weapon, then secondary, then the least-filled owned weapon when Energy Balancer is active.

## Implemented in the web port
- Adds independent 112-unit weapon pools for all 11 Mega Man weapons and the 9 Bass weapons; Bass has no Rush Coil or Rush Jet pool.
- Preserves those pools across level reconstruction.
- Maps implemented secondary weapons to independent pools and original depletion costs: Metal Blade 2, Pharaoh Shot 4, Flame Blast 4, Hard Knuckle 8, Screw Crusher 2, Water Shield 16, Rush Coil 4.
- Mega Man starts with Rush Coil unlocked; it is not auto-selected. Bass cannot gain Rush Coil through the shared Fire Flower path.
- Small/big energy pickups queue 8/40 units and refill at 4 units per 50 ms tick, clamped to 112. Current selected subweapon acts as secondary-energy selection; an explicit primary-energy key is retained for future weapon-selection UI. Energy Balancer chooses the least-filled unlocked supported pool.

## Limits still open
- Original primary/secondary weapon selection UI and HUD energy-bar rendering are not yet ported; current gameplay routes the selected subweapon as secondary.
- Original pickup refill freezes the gameplay level while the 50 ms timer runs. This implementation advances the refill timer from the simulation update; exact full-level freeze semantics remain to be integrated and tested.
- Original Energy Balancer acquisition and remaining weapon firing behaviors are not implemented. Unsupported weapons remain resource-only and cannot be fired.
- No manual browser comparison has been performed for this change.

## Verification
Deterministic tests cover pool membership, independent depletion, source costs, refill cadence/cap, primary-before-secondary priority, pickup queuing, and Energy Balancer selection. See src/__tests__/megaManEnergy.test.ts.
