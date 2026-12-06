// Mirrored atlas layers (negative w/h) become positive rects + flip flags covering the right area (CoinExplosionMc right half).
import { readFileSync } from 'node:fs';
import { normalizeFlips } from '../src/graphics/atlasFlip.ts';
import { ok, done } from './helpers.ts';
const data = JSON.parse(readFileSync('public/assets/atlas.json', 'utf8'));
normalizeFlips(data);
const f = data.clips['CoinExplosionMc'].frames[3];
const [l, r] = f.layers;
ok(l.offX === -32 && l.w > 0 && !l.flipX, 'left half untouched');
ok(r.flipX === true && r.w > 0 && r.srcX > 0 && Math.round(r.offX) === 0, `right half: flipped copy covering x 0..32 (off ${r.offX}, srcX ${r.srcX}, w ${r.w})`);
done();
