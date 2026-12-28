# Mega Man charge projectile parity — 2026-12-28

## Source evidence

The port is checked against these original AS3 implementations:

- `MegaManBase.as`: charge states and their timer boundaries.
- `MegaManProjectile.as`: weak/strong projectile setup, movement speed, skin-specific passthrough, Ice Man freeze effect, and frame-loop labels.
- `MegaMan.as`: `FREEZE_DUR = 2000`.
- `Projectile.as`: `PR_PASSTHROUGH_ALWAYS` and `PR_PASSTHROUGH_DEFEAT` contact semantics.
- `AnimationTimers.as`: fast animation timer is 1000/30 ms.

## Changes in this slice

- Charge shots now spawn at the source muzzle: X offset 38 px and source Y offsets 26/34 px (ground/air), 19/31 px for Proto Man and Game Boy variants, and 22/32 px for Rokko Chan. The port reuses its already source-audited Mega Man skin-offset helper.
- Weak charge retains the original Cut Man NES/SNES always-pass-through exception.
- Full charge now uses a distinct `pierce_on_defeat` property for the original `PR_PASSTHROUGH_DEFEAT` behavior: it continues only after defeating an enemy; a surviving enemy consumes the shot.
- Full charge with Ice Man skin now carries the source freeze effect for 2 seconds. Freeze no longer suppresses the same hit's damage, matching the original projectile's combined damage and status-property contact.
- Added regression coverage for muzzle placement, Proto Man/Rokko offsets, Cut Man passthrough, Ice Man freeze-plus-damage, and the lethal/non-lethal pass-through boundary.

## Verified source constants and limitations

- Mega Man projectile speed is 450 px/s.
- `MegaMan.FREEZE_DUR` is 2000 ms.
- Strong charge uses `ANIM_FAST_TMR` (30 fps). Weak and strong clips loop from their respective `*Start` to `*End` labels in `MegaManProjectile.checkFrame()`.
- The current renderer still selects the clip start labels rather than advancing through the original label-bounded frame ranges. Exact frame-loop parity remains open until the extracted `MegaManProjectile` timeline manifest is available to the runtime validation.
- The checked-in binary sound inventory records 13 DefineSound exports and does not include `MegaManChargeShotWeakSnd`, `MegaManChargeShotSnd`, `MegaManIceSlasherSnd`, or `MegaManIceSlasherHitSnd`. The current generic charge cue is therefore not claimed as original audio parity; recovering those sounds requires a source that actually contains those exports.

This slice closes projectile origin, pass-through-on-defeat, and Ice Man freeze-duration/contact semantics. It does not claim full charge-shot visual or audio parity.


## Follow-up — 2026-12-28: source charge MovieClip frame loops

The supplied offline SWF was parsed directly and byte-compared with the SWF embedded in the supplied executable: both are 42,699,698 bytes with SHA-256 `978d4a9b07d5b08256efff194717239339b546007053da0b9b66e973ccd6045c`. Its `SymbolClass` maps character ID 137 to `com.smbc.data.MovieClipInfo_MegaManProjectileMc`; the sprite has 57 frames. The reproducible metadata is stored in `docs/data/megaman-projectile-source-timeline-2026-12-28.json`. The relevant `FrameLabel` values are:

- `weakChargeStart`: frame 4; `weakChargeEnd`: frame 5.
- `strongChargeStart`: frame 6; `strongChargeEnd`: frame 9.

The SWF header frame rate is 24 fps. The source code explicitly assigns `ANIM_FAST_TMR` (30 fps) to strong charge, while weak charge does not override the SWF timeline rate. The renderer now uses the extracted clip's label indices and loops the exact inclusive ranges at their respective rates. If the local extracted clip manifest is absent, it safely falls back to the original start label rather than inventing frame numbers.

Regression tests assert the complete weak and strong frame cycles, including wraparound. This closes the previously documented static-start-frame gap; it does not validate the art pixels against the original runtime.


## Follow-up — 2026-12-28: exact charge projectile HRect

The original SWF's `MegaManProjectile` frame 1 places `HRect` symbol 16. The HRect's 8×8 px child shape is transformed by the MovieClip timeline when each charge clip begins:

- Weak charge (frame 4): 18.00048828125 × 15.00048828125 px, center offset (-0.999755859375, 0.000244140625) px.
- Strong charge (frame 6): 30.00146484375 × 25.0009765625 px, center offset (-1.999267578125, 0.00048828125) px.

The source root MovieClip is mirrored for left-facing shots, so the horizontal offset mirrors with facing. The port now stores collision dimensions/offsets separately from the rendered MovieClip bounds and applies the offset to tile and enemy AABB contacts. This prevents the renderer's sprite size from being used as a substitute for the original HRect.

Regression tests cover the extracted dimensions, facing mirror, and an edge contact that is detected only when the source offset is applied.
