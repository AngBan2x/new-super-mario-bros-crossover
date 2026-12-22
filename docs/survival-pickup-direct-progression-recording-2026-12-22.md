# Survival direct pickup progression recording — 2026-12-22

## Change

- The shared `applyPickupToHero()` dispatcher now records canonical `UPG_*` source IDs after dispatch, but only for character/pickup pairs in the verified direct-effect allowlist.
- Runtime aliases remain untouched: Link's `bow` / `bombBag` / `quiver`, Samus's `missileExpansion`, and Ryu's `scroll` remain in `HeroEntity.upgrades`; the Survival snapshot separately retains the original pickup IDs.
- Duplicate pickups do not duplicate the progression record.
- The obtained-ID snapshot is carried only when reconstructing the same character. Switching characters starts with an empty per-hero snapshot.
- Revealed/viewed Sophia upgrades remain in their existing separate `sophiaViewedUpgrades` state; this change does not mark a revealed upgrade as obtained.

## Boundaries

- Bundle-only Mushroom/Fire Flower grants and upgrades without implemented individual pickup effects are not added to this direct record.
- This is a pickup-boundary foundation only. Modern damage response, complete available/viewed/tier state, and runtime restoration remain unconnected until their lifecycle can be carried and verified end to end.

## Verification

- Unit tests cover canonical source-ID recording, character matching, duplicate suppression, and exclusion of bundle-only entries.
