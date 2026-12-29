# Development rules

## 1. Documentation is kept up to date (project rule)
Every change that alters behavior, data format, controls, tools, decisions or the status of a phase **updates the documentation in the same commit**. This way nobody (person or AI) has to guess how something works.

Which document to touch:
| Change | Document |
|---|---|
| Architecture decision, stack, asset pipeline, phase status | `docs/architecture/` (`ARCHITECTURE.md`, `I18N.md`...) |
| Tasks, findings and risks of a specific phase | `docs/phases/phase<N>/PHASE<N>.md` (mark `[x]`, `[~]` partial, `[ ]` pending) |
| Controls, debug keys, URL parameters, how to run | `docs/guide/RUNNING.md` |
| Problems found, cause and solution (history) | `docs/phases/phase<N>/PHASE<N>_LOG.md` |
| Process rules | this file |

Checklist before each commit:
- [ ] The phase checkboxes reflect what was actually done (nothing is marked done if something is missing; partial work is called out).
- [ ] New findings about the original (constants, rules, formats) are written with their AS3 source (`file`, class/method).
- [ ] Known limitations and pending items are listed, not omitted.
- [ ] New controls/keys/parameters are in `docs/guide/RUNNING.md`.
- [ ] User decisions and their date/context are in `docs/architecture/ARCHITECTURE.md`.
- [ ] New comments and commit messages are in English; player-facing texts use `t('key')`.
- [ ] After closing a stable phase: refresh the `docs/en/` mirror (when it exists).

## 2. Testing and verification
- `npm test` and `npx tsc --noEmit` in `web/` must pass before committing.
- Visual changes are verified with a screenshot (Chromium/Playwright) and no console errors.
- Constants are ported from the AS3 as-is; if one deviates, the reason is documented.
- Do not read canvas pixels (`getImageData`/`toDataURL`) for logic: some browsers (Brave) alter them. Use `core/png.ts`.
- Camera and sprites are drawn at integer pixels.
- Every fixed bug is recorded in `PHASE<N>_LOG.md`: symptom, diagnosis, cause, solution, verification, files. Browser-dependent bugs are tested by simulating the difference (like the altered `getImageData`).

## 2b. Language (decided 2026-12-01, see `docs/architecture/I18N.md`)
- **New** code comments and commit messages **in English**; existing ones are translated when each file is touched.
- Canonical documentation stays in Spanish; the `docs/en/` mirror is generated at the close of Phase 3 and then at the close of each phase.
- All player-facing text goes through `web/src/i18n/` (`t('key')`, English by default), never hardcoded. The debug HUD is excluded (except the input screen labels).
- From Phase 3 onward, each subphase ends with a short verification video (recorded by Claude) when it is visual.

## 3. Assets and legality
- Third-party assets are never versioned (`web/public/assets/`, `original/` are in `.gitignore`).
- The original binary is not executed: it is only parsed.

## 4. Git
- Working branch: `claude/web-port-scaffold`. Small, descriptive commits.
