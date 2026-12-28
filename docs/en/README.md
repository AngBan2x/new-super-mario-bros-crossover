> English mirror of the Spanish canonical docs in `docs/`; generated at the close of Phase 3 (2026-12-04). If they differ, the Spanish version wins.

# Project documentation

Index. The main rule (keep these documents up to date in the same commit as each change) is in [`process/DEVELOPMENT.md`](process/DEVELOPMENT.md).

| Folder | Contents |
|---|---|
| [`process/`](process/) | Development rules, pre-commit checklist, verification, git, assets and legality. Details to review after the 1:1 port: [`POST_PORT_REVIEW.md`](process/POST_PORT_REVIEW.md). |
| [`guide/`](guide/) | How to prepare assets, run, controls and debug keys/parameters ([`RUNNING.md`](guide/RUNNING.md)). |
| [`architecture/`](architecture/) | Stack and timing decisions, asset pipeline, AS3 -> TS map, phase status and backlog ([`ARCHITECTURE.md`](architecture/ARCHITECTURE.md)); cross-cutting decisions such as [`I18N.md`](architecture/I18N.md). |
| [`phases/`](phases/) | One folder per phase with its plan/status and, if needed, its problem log. |

## Phases
| Phase | Status | Documents |
|---|---|---|
| 1. Playable base (simulation, levels, Mario physics) | Closed | [`phase1/PHASE1.md`](phases/phase1/PHASE1.md) |
| 2. Graphics (atlas, Mario, palettes, themes, skins) | Closed (with deferred items) | [`phase2/PHASE2.md`](phases/phase2/PHASE2.md), [`phase2/PHASE2_LOG.md`](phases/phase2/PHASE2_LOG.md) |
| 3. Level objects | Closed (with deferred items: vines 3F.3 -> Phase 4, parallax backgrounds 3I.2 -> Phase 10, cannons 3H.2 -> Phase 4) | [`phase3/PHASE3.md`](phases/phase3/PHASE3.md), [`phase3/PHASE3_LOG.md`](phases/phase3/PHASE3_LOG.md) |
| 4. Enemies, projectiles and remaining pickups | In progress (4A to 4K done, tests pending) | [`phase4/PHASE4.md`](phases/phase4/PHASE4.md), [`phase4/PHASE4_LOG.md`](phases/phase4/PHASE4_LOG.md) |
| 5. Audio | Closed (2026-12-28) | [`phase5/PHASE5.md`](phases/phase5/PHASE5.md), [`phase5/PHASE5_LOG.md`](phases/phase5/PHASE5_LOG.md) |
| 6. Interface and flow | In progress | [`phase6/PHASE6.md`](phases/phase6/PHASE6.md), [`phase6/PHASE6_LOG.md`](phases/phase6/PHASE6_LOG.md) |
| 7-8 | Not planned in detail | List in [`ARCHITECTURE.md`](architecture/ARCHITECTURE.md) |
| 9. Level collections (Lost Levels, Special) | Planned | [`phase9/PHASE9.md`](phases/phase9/PHASE9.md) |
| 10. Backgrounds and ambience (parallax, animated layers, water motion) | Planned | List in [`ARCHITECTURE.md`](architecture/ARCHITECTURE.md) |

## Conventions
- Structure of each phase: `phases/phase<N>/PHASE<N>.md` (plan, findings with their AS3 source, status) and `PHASE<N>_LOG.md` (problems: symptom, diagnosis, cause, solution, verification, files).
- Checkboxes: `[x]` done, `[~]` partial or deferred (with destination), `[ ]` pending.
- When a folder grows, keep this file's index up to date.
