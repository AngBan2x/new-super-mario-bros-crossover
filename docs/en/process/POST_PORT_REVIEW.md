# Details to review after the 1:1 port

List of minor differences, approximations and known doubts that are **not** fixed now. They are reviewed once the whole original game is ported (Phases 4-8). Each entry: what is observed, why it was left, how to check it.

| # | Topic | Current state | Why it is left / how to review it |
|---|---|---|---|
| 1 | Mario's feather in the Super Mario Land 2 skins (skin 2 "Mario" and 14 "Space Mario") during the big -> fire flash | The feather (`featherStg`, frame layer 2) does not alternate palette; the rest of Mario does | Consistent with the original: recolouring uses the rectangles of `MarioBase.IND_CI_Mario` (`[36,1,454,230]`, `[36,232,104,49]`, `[456,232,34,49]`) and the feather sits at (176,257) 34x24 on the sheet, outside them. Check against the running original (the user has not compared the flash exhaustively per skin); if it differs, extend `MARIO_RECTS`. |
| 2 | Flash palettes in all skins | SNES case fixed (simultaneous replacement, L15); other skins not compared exhaustively | Compare every skin (16) frame by frame with the original. |
| 3 | The original's "per frame" constants | 30 fps (`FRAME_RATE_LOCKED`, the default) is assumed for `STUCK_IN_WALL_SHIFT` (90 px/s) | Look for other constants the original applies per frame without `dt` and convert them to time at 30 fps. |
| 4 | Mario's stop at castle ends | Empirical approximation (buttons released when the slide leaves him at `exit.x`) | The original's exact mechanism (contact ~45 px earlier) was not located; review 4-4 and 8-4 (Peach). |
| 5 | Pipe enter/exit speed (50 px/s) and time -> score conversion | Approximations | Measure against the original. |
