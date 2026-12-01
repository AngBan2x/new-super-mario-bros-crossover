# Sprite Extraction, Rendering Layers & SWF Hitboxes

## 1. Flash SWF Extraction Fixes (`scripts/extract_smbc_assets.py`)

### Root Causes in Earlier Port
1. **Uncropped full-sheet enemy UVs (`34` frames / `9` clips)**:
   - Clips such as `Beetle`, `CheepFast`, `CheepFlying`, `CheepSlow`, `Crab`, `FireEnemy`, `Fly`, `Icicle`, and `Barrel` mask their bitmap container with an unnamed child `DefineSprite`/`DefineShape` (e.g., CID `171` / `273`) rather than `com.smbc.graphics.SkinMask`.
   - Because the extractor only paired `ordered[i + 1]["cid"] == cid_MASK`, those 34 frames fell back to full-sheet UVs (`[0, 0, sheetW, sheetH]`), stamping the entire enemy sprite sheet onto the stage.
   - **Fix**: Added `get_display_obj_local_bounds()` to recursively resolve local vector shape/sprite bounding rectangles (`DefineShape*` and `DefineSprite` child matrices) and transform all four mask corners into parent bitmap space via `invert_mat()` + `BMD_SCALE`.
2. **Missing directly-embedded `DefineSprite` game entities (`33` symbols)**:
   - Several core enemies and objects (`com.smbc.enemies.HammerBro`, `Lakitu`, `BulletBill`, `Bloopa`, `PitVacuum`, `com.smbc.projectiles.BrickPiece`, `SamusGuts`, `com.smbc.pickups.LevelExit`, `com.smbc.graphics.PullyRope`, `com.smbc.ground.Pipe`, and animated `BackgroundInfo_*` clips) are exported directly from their class `DefineSprite` rather than `com.smbc.data.MovieClipInfo_*`.
   - **Fix**: Widened `resolve_clip_short_name()` in `scripts/extract_smbc_assets.py` so every playable enemy, projectile, pickup, and animated background clip is extracted into `public/assets/extracted/sprites-manifest.json` along with its native `hRect`, `hRect2`, and frame labels.
3. **`ExplodingRabbitLogo` Boot Asset Extraction**:
   - Walked `com.smbc.graphics.ExplodingRabbitLogo` -> `DefineShape` clipped bitmap fills via `parse_shape_bitmap_cids()` to identify the embedded logo bitmap, exporting it cleanly as `exploding_rabbit_logo.png` and registering `assetsManifest.logo`.
4. **Strict `--check` Validation**:
   - `npm run extract:check` now rejects manifests missing `HammerBro`, `Lakitu`, `BulletBill`, `Bloopa`, `ExplodingRabbitLogo`, or any non-background layer still carrying an uncropped full-sheet UV (`width > 100 && height > 100`).

---

## 2. Authoritative SWF `hRect` Dimensions (2× Native Scale)

All extracted `hRect` boxes use bottom-center origin `(0, 0)` where `x = -width / 2` and `y = -height`.

| Entity | States | `hRect` `[x, y, width, height]` |
| --- | --- | --- |
| Mario / Luigi | Small / Crouch | `26 × 30` (Big crouch: `27 × 30`) |
| Mario / Luigi | Super / Fire | `26 × 56` |
| Link | Standard | `27 × 30` (`31` attack) |
| Mega Man / Bass | Stand / Jump / Slide | `27 × 48` / `27 × 55` / `27 × 30` |
| Samus | Stand / Jump / Crouch / Ball | `27 × 62` / `27 × 50` / `27 × 31` / `27 × 26` |
| Simon | Stand / Jump / Crouch | `27 × 60` / `27 × 50` / `27 × 31.5` |
| Bill Rizer | Stand / Jump / Prone | `27 × 63` / `27 × 32.5` / `27 × 30` |
| Ryu Hayabusa | Stand / Fall / Crouch | `27 × 54` / `27 × 50` / `27 × 31.5` |
| Sophia III | Standard / Wall-trans | `38 × 31` / `31 × 38` |
| Goomba | Walk | `28 × 30` |
| Koopa / Parakoopa | Walk / Shell | `28 × 28` |
| Beetle / SpikeTop | Walk / Shell | `27 × 31.9` |
| Spiny | Walk / Ball | `28 × 31.9` |
| Piranha Plant | Normal | `28 × 38` |
| Cheep-Cheep | Slow / Fast / Flying | `30 × 30` |
| Bullet Bill | Fly | `31.9 × 28` |
| Lakitu | Float / Hide | `31.9 × 31.9` |
| Bloopa (Blooper) | Stretched / Smushed | `30 × 48` / `30 × 31.9` |
| Hammer Bro | Body + Overhead (`hRect2`) | `20 × 36` + `[4, -48, 16, 20]` |
| Bowser / Fake | Walk / Jump | `29 × 48` |
