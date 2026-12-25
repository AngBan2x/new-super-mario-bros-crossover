# Survival Two-Upgrade Strengthening Runtime — 2026-12-25

## Source contract

\`CharacterSelectBox.reviveCharacter()\` invokes \`Character.hitRandomUpgrade(charNum, false)\` twice when the selected character is already living. A fallen character is revived without these strengthening calls. The selector excludes characters for which \`StatManager.charIsFullyUpgraded(charNum)\` returns true.

## Runtime integration

- \`SurvivalState.upgradeProgress\` stores an independent \`SurvivalUpgradeProgress\` for each character: source tier definitions, available IDs, obtained IDs, viewed IDs, current tier and supported replacement mappings.
- Initial progress uses each source catalog's \`startWithUpgrades\` list, including Simon's Dagger, Ryu's Shuriken and Samus's Morph Ball.
- \`strengthenSurvivalCharacter()\` executes the two selections sequentially. It updates progression after each selected pickup before selecting the next, preserving replacement eligibility and Mushroom/Fire Flower priority rules.
- The selected canonical IDs are stored in \`pendingUpgradePickups\`. \`App.tsx\` passes them to \`GameCanvas\`; once the hero has been constructed, \`applyPickupToHero()\` applies the actual effects. The progression model does not substitute for the gameplay effect dispatcher.
- Modern full-upgrade detection follows the source available-upgrade exhaustion rule. Classic mode follows the source Mushroom + Fire Flower rule.
- Saved Survival progress and pending pickups are restored. Older saves without progress rebuild it from the saved per-character upgrade carry, while preserving the active character's living status.
- Pending pickups are cleared after the effects have been applied and the stage clears, or if that character dies before completing the stage.

## Boundaries

Only source catalog entries with explicit character-specific pickup effects are admitted to direct strengthening. Generic bundle pickups and metadata-only replacement IDs without verified standalone effects are not added to the direct effect allowlist. In particular, Bill's Rapid 1/2 IDs remain excluded: the active source obtainable tier contains only Laser, Flare, Machine and Spread; Rapid IDs occur in replacement/never-lose metadata, not the active obtainable tier.

## Verification

GitHub Actions run \`51804717534\` for commit \`4ec69e193812be6de12afb98523f02173035483e\` completed successfully:

- 39 Vitest files passed.
- 1,019 tests passed; 5 skipped.
- TypeScript check passed.
- Production build passed.
- Playwright: 11 passed.

Manual comparison against the original Flash game remains pending. No release, deployment or tag is authorized by this work.
