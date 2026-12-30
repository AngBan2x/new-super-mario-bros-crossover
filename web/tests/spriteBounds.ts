// Visible bounds of a sprite frame: InformativeBlackScreen centers the character by what is drawn, not by the frame.
import { opaqueBounds } from '../src/core/spriteBounds.ts';
import { ok, done } from './helpers.ts';

// 4x4 sheet (1x) with opaque pixels at (1,2) and (2,3); layers are given at 2x, relative to the sprite's anchor.
const data = new Uint8ClampedArray(4 * 4 * 4);
data[(2 * 4 + 1) * 4 + 3] = 255; data[(3 * 4 + 2) * 4 + 3] = 255;
const raw = { width: 4, height: 4, data };
const layer = { raw, x: 0, y: 0, w: 8, h: 8, offX: -4, offY: -8, flipX: false, flipY: false };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

ok(same(opaqueBounds([layer]), { x0: -2, y0: -4, x1: 2, y1: 0 }), 'only the drawn pixels count, transparent padding does not');
ok(same(opaqueBounds([{ ...layer, flipX: true }]), { x0: -2, y0: -4, x1: 2, y1: 0 }) && same(opaqueBounds([{ ...layer, flipY: true }]), { x0: -2, y0: -8, x1: 2, y1: -4 }), 'mirrored layers');
ok(same(opaqueBounds([layer, { ...layer, offX: 6 }]), { x0: -2, y0: -4, x1: 12, y1: 0 }), 'union of the layers');
ok(opaqueBounds([{ ...layer, raw: { width: 4, height: 4, data: new Uint8ClampedArray(64) } }]) === null, 'nothing drawn');
done();
