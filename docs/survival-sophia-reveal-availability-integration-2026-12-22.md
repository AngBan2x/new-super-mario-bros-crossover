# Survival Sophia reveal availability integration — 2026-12-22

## Change

Connected the existing Sophia ItemBlock reveal path to an explicit available-upgrade pool:

- The pool starts from Sophia's source catalog tier zero.
- Revealing an upgrade removes it from available and records its canonical ID in the viewed list immediately, before collection, matching `StatManager.prepareNextUpgrade()`.
- Obtaining the directly implemented `UPG_wallClimb` pickup makes its source replacement `UPG_ceilingClimb` available, matching `addCharUpgrade()` and the catalog replacement declaration.
- Available and viewed snapshots are copied through death and same-character stage reconstruction; switching characters resets the Sophia-only pool.

## Scope and limits

This is intentionally limited to Sophia's currently implemented modern ItemBlock upgrade flow. Other characters' catalog tiers are not wired into runtime selection yet. It does not change the damage response path or infer obtained state from gameplay aliases.

## Verification

Regression tests cover availability consumption at reveal, viewed state before collection, and carry across same-character reconstruction. CI is the executable verification gate for this commit.
