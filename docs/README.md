# Super Mario Bros. Crossover — Web Port Documentation

Welcome to the engineering documentation for the React / TypeScript / HTML5 Canvas web port of **Super Mario Bros. Crossover v3.1.21** (originally created by Jay Pavlina / Exploding Rabbit).

This folder tracks the design, ActionScript 3 parity audits, bug root causes, and verification suites used to align the web engine with the original Flash implementation.

## Index

1. **[System Architecture](./architecture.md)** — Module breakdown across the Python SWF extractor, TypeScript asset/palette registry, 60Hz deterministic simulation loop, input/gamepad capture, Web Audio synthesizer/buffer mixer, and 512×480 viewport UI.
2. **[AS3 Parity Audit](./as3-parity-audit.md)** — Root-cause analysis of sprite extraction defects, MovieClip layer/subClip visibility bugs, hitbox/collision discrepancies, and outer-page UI clutter, along with the target parity plan.
3. **[Sprites & Hitboxes](./sprites-and-hitboxes.md)** *(added alongside Milestone 4–5 fixes)* — Exact `SkinMask` UV extraction rules, `CustomMovieClip.removeObjsFromFrames` visibility rules, and Flash `hRect` hitbox synchronization.
4. **[Collision & Physics](./collision-and-physics.md)** *(added alongside Milestone 5 fixes)* — Tile corner rounding, headroom crouch-lock checks, enemy multi-row wall checks, shell physics, and melee/projectile AABB collision.
5. **[Boot Flow & Menus](./menus-and-boot-flow.md)** *(added alongside Milestone 6 fixes)* — `ExplodingRabbitLogo` boot splash, `DisclaimerMessageBox`, `TitleLevel` auto-demo, `StartMenu`, grouped `OptionsMenu`, `NewGameOptionsMenu`, `CharacterSelect`, and `InformativeBlackScreen`.
6. **[Testing Strategy](./testing.md)** *(added alongside test milestones)* — Automated `vitest` suite, SWF extractor verification (`--check`), TypeScript strict checks, and manual verification matrix.

## Engineering Rules on `gemini/web-port`

- **Copyright & Repository Hygiene**: Never commit extracted PNGs, WAV/MP3s, XMLs under `public/assets/extracted/`, Flash binaries (`.exe`, `.swf`, `.zip`), or user secrets. Every contributor runs `npm run extract -- <path-to-smbc-swf-or-exe>` locally.
- **Original AS3 Reference Read-Only**: Files under `src/com/`, `assets/`, and `Info Files/` serve strictly as canonical behavior references and are never altered.
- **Atomic Commits & Continuous Testing**: Every logical milestone is backed by automated unit tests, `npm run lint`, and `npm run build` before committing cleanly to `gemini/web-port`.
