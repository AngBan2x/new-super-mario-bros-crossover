# Super Mario Bros. Crossover — Web Port Documentation

Welcome to the engineering documentation for the React / TypeScript / HTML5 Canvas web port of **Super Mario Bros. Crossover v3.1.21** (originally created by Jay Pavlina / Exploding Rabbit).

This folder tracks the design, ActionScript 3 parity audits, bug root causes, and verification suites used to align the web engine with the original Flash implementation.

## Index

1. **[System Architecture](./architecture.md)** — Module breakdown across the Python SWF extractor, TypeScript asset/palette registry, 60Hz deterministic simulation loop, input/gamepad capture, Web Audio synthesizer/buffer mixer, and 512×480 viewport UI.
2. **[AS3 Parity Audit](./as3-parity-audit.md)** — Root-cause analysis of sprite extraction defects, MovieClip layer/subClip visibility bugs, hitbox/collision discrepancies, and outer-page UI clutter, along with the target parity plan.
3. **[Sprites & Hitboxes](./sprites-and-hitboxes.md)** — Exact `SkinMask` UV extraction rules, `CustomMovieClip.removeObjsFromFrames` visibility rules, and Flash `hRect` hitbox synchronization.
4. **[Collision & Physics](./collision-and-physics.md)** — Tile corner rounding, headroom crouch-lock checks, enemy multi-row wall checks, shell physics, and melee/projectile AABB collision.
5. **[Boot Flow & Menus](./menus-and-boot-flow.md)** — `ExplodingRabbitLogo` boot splash, `DisclaimerMessageBox`, `TitleLevel` auto-demo, `StartMenu`, grouped `OptionsMenu`, `NewGameOptionsMenu`, 2×6 `CharacterSelect`, Konami cheat hooks, and `InformativeBlackScreen`.
6. **[Testing Strategy](./testing.md)** — Automated `vitest` suite (27 tests across 5 files), SWF extractor verification (`--check`), TypeScript strict checks, and verification matrix.
7. **[Progress Report — 2026-12-01](./progress-report-2026-12-01.md)** — Initial extraction and validation baseline.
8. **[Progress Report — 2026-12-02](./progress-report-2026-12-02.md)** — Camera, movement, depth, Bass, audio, and title banner changes.

## Engineering Rules on `gpt/web-port`

- **Copyright & Repository Hygiene**: Never commit extracted PNGs, WAV/MP3s, XMLs under `public/assets/extracted/`, Flash binaries (`.exe`, `.swf`, `.zip`), or user secrets. Every contributor runs `bun run extract -- <path-to-smbc-swf-or-exe>` locally.
- **Original AS3 Reference Read-Only**: Files under `src/com/`, `assets/`, and `Info Files/` serve strictly as canonical behavior references and are never altered.
- **Atomic Commits & Continuous Testing**: Every logical milestone is backed by automated unit tests, `bun run lint`, and `bun run build` before committing cleanly to `gpt/web-port`.
