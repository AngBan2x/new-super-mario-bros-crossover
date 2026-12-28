# SWF music extractor integration audit — 2026-12-14

## Scope

Audited the local changes to `scripts/extract_swf_music.py`, the untracked root-level duplicate `extract_swf_music.py`, its `.bak` snapshot, and the zero-byte `candidate'` artifact.

## Findings

- The root-level extractor was byte-identical to the modified canonical script and had no independent callers; it was a duplicate entry point.
- The backup was the earlier, tracked-baseline implementation saved as an untracked file. The Git history already preserves that baseline, so the backup is not required as a project artifact.
- The `candidate'` file was empty (0 bytes). A repository search found no code or configuration dependency on that filename; the only tracked text match was the unrelated English word “candidate” in Sophia review notes.
- The modified extractor added nested SWF and LZMA support, but independently implemented SWF parsing and used unbounded `zlib.decompress` / `lzma.decompress`. This duplicated the bounded validation already implemented by `scripts/swf_container.py`.

## Changes

- The extractor now uses `iter_embedded_swfs`, `iter_swf_tags`, and `parse_swf_definitions` from the shared SWF container module.
- Music resources are collected across validated SWF layers, preserving the original outer-to-inner traversal order.
- Duplicate identical SymbolClass resources are emitted once. Conflicting payloads for the same SymbolClass fail explicitly rather than silently overwriting output or producing an invalid catalog.
- Output files are staged in a temporary sibling directory; the manifest is replaced last and acts as the publication marker. Existing output files not named by the new manifest are left untouched.
- Empty extraction is rejected before creating or modifying the output directory.
- Regression tests cover direct nested SWFs, the LZMA Matryoshka wrapper, ordinary extraction, empty output protection, and conflicting duplicate classes.

## Verification

Executed locally on `gpt/web-port`:

- `python -m unittest discover -s scripts -p "test_*.py"`: 35 tests passed.
- `bun run test`: 580 tests passed across 18 files.
- `bun run lint`: passed.
- `bun run build`: passed; existing Vite warning remains for the 587.88 kB minified JavaScript chunk.
- `bun run test:e2e`: 3 Playwright tests passed.
- `bun run extract:check`: verified 573 images, 189 clips, 23 sounds and 3 campaigns.
- Extracted `original/smbc-original-extracted.swf` into a temporary audit output: 436 music resources (371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP, 1 KSS).
- Compared the new extraction with the existing canonical music manifest: all 436 SymbolClass names matched, with zero missing/new classes and zero SHA-256 differences.
- The direct-script invocation (`python scripts/extract_swf_music.py`) was tested against the real source SWF, not only through module imports.

The first test iteration exposed fixture byte-escaping errors and a direct-execution import-path issue; both were corrected before the successful runs above.

## Remaining limitations

- The manifest-last strategy prevents consumers from observing a new manifest before all referenced resource files have been staged and moved, but replacing several files is not a filesystem-wide atomic directory swap.
- Manual verification of the resulting audio playback remains separate from successful extraction and catalog validation.
