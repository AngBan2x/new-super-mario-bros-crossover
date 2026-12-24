# Campaign XML runtime loading — 2026-12-24

## Root cause

The browser E2E trace showed requests for /assets/extracted/campaigns/levelDataSmb.xml receiving Vite's 1,093-byte HTML fallback (HTTP 200, Content-Type: text/html). The extracted public/assets tree is intentionally ignored by Git, while the three canonical campaign XML files are tracked under assets/documents/. loadCampaignLevels() therefore rejected the fallback as HTML and left the active level map empty; the pre-level overlay still rendered, masking the missing campaign data until gameplay began.

## Correction

loadCampaignLevels() now fetches Vite asset URLs imported from the tracked XML source files with ?url. Vite serves these files in development and emits hashed static assets for production builds. The existing XML sanitizer/parser remains responsible for handling the source XML; no copied campaign files or proprietary SWF assets are required.

The Survival browser regression now waits for the successful SMB campaign XML response before loading the saved run. A unit regression covers all three campaign URL mappings.

## Verification

- bun run test
- bun run lint
- bun run build
- bun run test:e2e

The Survival death/reselection E2E is only considered verified when the browser test passes after the campaign response is confirmed. This change does not alter Survival gameplay rules.
