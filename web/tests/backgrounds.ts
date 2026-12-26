import { existsSync, readFileSync } from 'node:fs';
import rows from '../src/data/backgrounds.json' with { type: 'json' };
import { backgroundLayers, waveVeil, wavesInFront } from '../src/graphics/backgrounds.ts';
import { ok, done } from './helpers.ts';
const l = backgroundLayers(0, 1, 1);
ok(l.length === 1 && l[0]!.speed === 0 && l[0]!.layer === 0, 'skin 0 overworld: one fixed layer');
ok(backgroundLayers(1, 1, 1).every((x) => x.speed === 0 || x.speed === 1), 'parallax layers (speed .25 / .525) are not drawn yet');
ok(backgroundLayers(1, 1, 1).length < (rows as { skin: number; theme: number; set: number; kind: string }[]).filter((r) => r.skin === 1 && r.theme === 1 && r.set === 1 && r.kind === 'bg').length, 'skin 1 overworld has parallax layers that are skipped');
ok(backgroundLayers(0, 99, 1).length === 0, 'unknown theme: no layers');
const all = (rows as { skin: number; theme: number; set: number }[]).flatMap((r) => [...backgroundLayers(r.skin, r.theme, r.set, 'bg'), ...backgroundLayers(r.skin, r.theme, r.set, 'fg')]);
const missing = [...new Set(all.map((x) => x.file))].filter((f) => !existsSync(`public/assets/images/${f}.png`));
ok(missing.length === 0, `every drawn background image was extracted (${missing.slice(0, 3).join(',')})`);
const w = backgroundLayers(1, 4, 1, 'fg');
ok(w.length === 1 && w[0]!.screen && w[0]!.haze, 'SNES water: the fg haze uses SCREEN blending (opaque otherwise, it hid the tiles)');
ok(backgroundLayers(1, 4, 1).every((x) => !x.haze), 'special animated water classes are not drawn as plain layers');
// Scenery.WATER_LAYERED_SKIN_NUM: in SMB SNES and SMB2 SNES the water surfaces are drawn in front of the characters (under the haze).
ok(wavesInFront(1, 'wavesDay') && wavesInFront(13, 'wavesLava'), 'layered water skins');
ok(!wavesInFront(0, 'wavesDay') && !wavesInFront(13, 'wavesNight') && !wavesInFront(13, 'bushGreen'), 'other skins and scenery stay behind');
// Water areas also draw the parallax and animated layers: without them SMW had no sea and SMB3 SNES no surface.
const atlas = JSON.parse(readFileSync('public/assets/atlas.json', 'utf8'));
const smw = backgroundLayers(10, 2, 4, 'bg', atlas);
ok(smw.length === 1 && smw[0]!.speed === 0.25 && smw[0]!.anim?.ms === 120 && smw[0]!.anim.frames.length === 4, 'SMW water: animated parallax layer');
ok(smw[0]!.anim!.frames[1]!.y === 248 && smw[0]!.anim!.frames[1]!.w === 512 && smw[0]!.anim!.frames[1]!.h === 240, 'frames are 1x rects of the bitmap');
ok(existsSync(`public/assets/images/${smw[0]!.file}.png`), 'its bitmap was extracted');
const smb3 = backgroundLayers(4, 4, 1, 'fg', atlas);
ok(smb3.length === 1 && smb3[0]!.screen && smb3[0]!.anim?.ms === 140, 'SMB3 SNES water surface (screen blended)');
ok(backgroundLayers(4, 4, 1, 'bg', atlas).some((x) => x.speed === 0.525), 'SMB3 SNES underwater rocks');
ok(backgroundLayers(1, 4, 1, 'bg', atlas).length === 2, 'SMB SNES water: the shifting floor is drawn (without the distortion)');
ok(backgroundLayers(10, 2, 4).length === 0, 'outside water areas parallax and animated layers stay for later');
// The waves above the haze band are tinted so that they join the veiled water. In SMB SNES the art already matches the water below.
ok(waveVeil(13, 'wavesDay') !== null && waveVeil(1, 'wavesDay') === null && waveVeil(13, 'wavesLava') === null, 'only SMB2 SNES day waves are tinted');
done();
