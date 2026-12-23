# Details to review after the 1:1 port

List of minor differences, approximations and known doubts that are **not** fixed now. They are reviewed once the whole original game is ported (Phases 4-8). Each entry: what is observed, why it was left, how to check it.

| # | Topic | Current state | Why it is left / how to review it |
|---|---|---|---|
| 1 | Flash palettes in all skins | All 16 skins verified against a literal model of the original (L17); not yet compared visually with the running original | Compare every skin on screen (especially 5, 7, 8, 10, 12, whose first flash step is "plain colours"). |
| 2 | The original's "per frame" constants | 30 fps (`FRAME_RATE_LOCKED`, the default) is assumed for `STUCK_IN_WALL_SHIFT` (90 px/s) | Look for other constants the original applies per frame without `dt` and convert them to time at 30 fps. |
| 3 | Mario's stop at castle ends | Empirical approximation (buttons released when the slide leaves him at `exit.x`) | The original's exact mechanism (contact ~45 px earlier) was not located; review 4-4 and 8-4 (Peach). |
| 4 | Pipe enter/exit speed (50 px/s) and time -> score conversion | Approximations | Measure against the original. |
| 5 | Feather in `pipe_2` (skins 2, 12, 14) | Repositioned over the head (L19); the exported data has it at the crouch position | Confirm against the running original |
| 6 | Sky transparency in skins 6 and 15 | Black sky: indistinguishable from outlines, not made transparent | Find the original's exact mechanism |
| 7 | Backgrounds | Only fixed and level-scrolling layers; parallax (Phase 10), animated layers and Game Boy recolor are missing | Phase 10 |
