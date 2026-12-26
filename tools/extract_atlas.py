#!/usr/bin/env python3
"""Genera atlas.json con los clips `MovieClipInfo_*` del SWF de SMBC.

Cada clip es una lista de frames con etiqueta. Por frame se simula la lista de visualizacion de Flash
(profundidades, PlaceObject2/3, RemoveObject) y se interpreta:
  - "contenedor" (sin clase): hoja de sprites desplazada por (-srcX, -srcY)
  - SkinMask (1x1 escalado): recorte w x h en coordenadas locales (x, y)
  - HRect / SecondaryHRect / ARect (8x8 escalados): cajas de colision/ataque
Resultado por frame: layers[{srcX, srcY, w, h, offX, offY}] y boxes[{kind, x, y, w, h}].

Uso: python3 tools/extract_atlas.py <exe|swf> <salida.json>
"""
import json, struct, sys
sys.path.insert(0, __import__('os').path.dirname(__file__))
from extract_swf import load_swf, tags

def raw_tags(b, p=0):
    """Itera etiquetas SWF en un buffer sin cabecera (cuerpo de DefineSprite)."""
    while p + 2 <= len(b):
        h, = struct.unpack('<H', b[p:p + 2]); t, l = h >> 6, h & 63; p += 2
        if l == 63: l, = struct.unpack('<I', b[p:p + 4]); p += 4
        yield t, b[p:p + l]; p += l

class BitReader:
    def __init__(s, b, p=0): s.b, s.p, s.bit = b, p, 0
    def u(s, n):
        v = 0
        for _ in range(n):
            v = (v << 1) | ((s.b[s.p] >> (7 - s.bit)) & 1); s.bit += 1
            if s.bit == 8: s.bit = 0; s.p += 1
        return v
    def sg(s, n):
        v = s.u(n); return v - (1 << n) if n and v >> (n - 1) else v
    def align(s):
        if s.bit: s.bit = 0; s.p += 1

def matrix(b, p):
    r = BitReader(b, p); sx = sy = 1.0; r0 = r1 = 0.0
    if r.u(1): n = r.u(5); sx = r.sg(n) / 65536; sy = r.sg(n) / 65536
    if r.u(1): n = r.u(5); r0 = r.sg(n) / 65536; r1 = r.sg(n) / 65536
    n = r.u(5); tx = r.sg(n) / 20; ty = r.sg(n) / 20; r.align()
    return {'sx': sx, 'sy': sy, 'r0': r0, 'r1': r1, 'tx': tx, 'ty': ty}, r.p

def cstr(b, p):
    e = b.index(0, p); return b[p:e].decode('utf8', 'replace'), e + 1

def place(t, x):
    """-> (flags dict, depth, charId|None, matrix|None)"""
    if t == 26:
        f = x[0]; depth, = struct.unpack('<H', x[1:3]); p = 3; f2 = 0
    else:
        f, f2 = x[0], x[1]; depth, = struct.unpack('<H', x[2:4]); p = 4
        if f2 & 0x08: _, p = cstr(x, p)  # HasImage alone carries no class name, whatever the spec says
    ch = m = None
    if f & 2: ch, = struct.unpack('<H', x[p:p + 2]); p += 2
    if f & 4: m, p = matrix(x, p)
    return f, depth, ch, m

EXTRA_CLIPS = {'BrickPiece', 'Bloopa', 'Lakitu', 'HammerBro', 'BulletBill'}

def main(src, out):
    d = load_swf(src); top = list(tags(d)); names = {}; anim_bg = {}
    for t, b in top:
        if t == 76:
            n, = struct.unpack('<H', b[:2]); p = 2
            for _ in range(n):
                i, = struct.unpack('<H', b[p:p + 2]); nm, p = cstr(b, p + 2); names[i] = nm.split('.')[-1]
                # Animated backgrounds are also exported as BackgroundInfo_* (which wins as last name): remember their clip name.
                if names[i].startswith(('MovieClipInfo_bg_', 'MovieClipInfo_fg_')): anim_bg[i] = names[i]
    # Some clips (Beetle) use an unnamed sprite wrapping a plain shape as crop mask: size = shape bounds.
    shape_b = {}
    for t, b in top:
        if t in (2, 22, 32, 83):
            r = BitReader(b, 2); n = r.u(5); xa, xb, ya, yb = (r.sg(n) / 20 for _ in range(4)); shape_b[struct.unpack('<H', b[:2])[0]] = (xb - xa, yb - ya)
    wrap_b = {}
    for t, b in top:
        if t == 39:
            sub = [place(tt, x)[2] for tt, x in raw_tags(b[4:]) if tt in (26, 70)]
            if len(sub) == 1 and sub[0] in shape_b: wrap_b[struct.unpack('<H', b[:2])[0]] = shape_b[sub[0]]
    kind = {'SkinMask': 'mask', 'HRect': 'hit', 'SecondaryHRect': 'hit2', 'ARect': 'attack'}
    # Background clips cut their frames from a sprite that wraps one bitmap: record the image (same name extract_swf.py gives it).
    full = {}
    for t, b in top:
        if t == 76:
            n, = struct.unpack('<H', b[:2]); p = 2
            for _ in range(n):
                i, = struct.unpack('<H', b[p:p + 2]); full[i], p = cstr(b, p + 2)
    bitmaps = {struct.unpack('<H', b[:2])[0] for t, b in top if t in (20, 36)}
    wrapped = {}
    for t, b in top:
        if t == 39:
            sub = [place(tt, x)[2] for tt, x in raw_tags(b[4:]) if tt in (26, 70)]
            if len(sub) == 1 and sub[0] in bitmaps: wrapped[struct.unpack('<H', b[:2])[0]] = full.get(sub[0], f'id{sub[0]}').replace('com.smbc.graphics.', '')
    clips = {}
    for t, b in top:
        if t != 39: continue
        cid, = struct.unpack('<H', b[:2]); nm = anim_bg.get(cid) or names.get(cid, '')
        # Besides the MovieClipInfo_* clips, a few bitmap clips are exported under their own class name.
        if not nm.startswith('MovieClipInfo_') and nm not in EXTRA_CLIPS: continue
        dl = {}; frames = []; label = None
        for tt, x in raw_tags(b[4:]):
            if tt == 43: label = x[:-1].decode('utf8', 'replace')
            elif tt in (26, 70):
                f, depth, ch, m = place(tt, x)
                cur = dl.get(depth)
                if f & 2 and not (f & 1): cur = {'ch': ch, 'm': m}          # objeto nuevo
                elif f & 1 and cur is not None:                              # mover/reemplazar
                    cur = dict(cur)
                    if ch is not None: cur['ch'] = ch
                    if m is not None: cur['m'] = m
                if cur is not None: dl[depth] = cur
            elif tt == 28: dl.pop(struct.unpack('<H', x[:2])[0], None)
            elif tt == 1:
                layers, boxes, cont = [], [], None
                for depth in sorted(dl):
                    o = dl[depth]; k = kind.get(names.get(o['ch'], '')); m = o['m']
                    if m is None: continue
                    if k is None and names.get(o['ch'], '') == '' and cont and o['ch'] in wrap_b:
                        bw, bh = wrap_b[o['ch']]
                        # Keep the crop above the next sheet cell: the sprite never extends more than 4 px below its origin (Koopa: +4).
                        bh = min(bh * m['sy'], 4 - m['ty']) / m['sy']
                        layers.append({'srcX': -cont[1]['tx'] + m['tx'], 'srcY': -cont[1]['ty'] + m['ty'],
                                       'w': bw * m['sx'], 'h': bh * m['sy'], 'offX': m['tx'], 'offY': m['ty'], 'sheet': cont[0]})
                    elif k is None and names.get(o['ch'], '') == '': cont = (o['ch'], m)
                    elif k == 'mask' and cont:
                        layers.append({'srcX': cont[1]['tx'] * -1 + m['tx'], 'srcY': -cont[1]['ty'] + m['ty'],
                                       'w': m['sx'], 'h': m['sy'], 'offX': m['tx'], 'offY': m['ty'], 'sheet': cont[0]})
                    elif k in ('hit', 'hit2', 'attack'):
                        boxes.append({'kind': k, 'x': m['tx'], 'y': m['ty'], 'w': 8 * m['sx'], 'h': 8 * m['sy']})
                frames.append({'label': label, 'layers': layers, 'boxes': boxes}); label = None
        key = nm[len('MovieClipInfo_'):] if nm.startswith('MovieClipInfo_') else nm
        clips[key] = {'frames': frames}
        sheet = next((l['sheet'] for f in frames for l in f['layers']), None)
        if key.startswith(('bg_', 'fg_')) and sheet in wrapped: clips[key]['bitmap'] = wrapped[sheet]
    json.dump({'clips': clips}, open(out, 'w'), separators=(',', ':'))
    print(f'{len(clips)} clips, {sum(len(c["frames"]) for c in clips.values())} frames -> {out}')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
