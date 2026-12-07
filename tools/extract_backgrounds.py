#!/usr/bin/env python3
"""Genera web/src/data/backgrounds.json (capas bg_/fg_ de BackgroundInfo.as) resolviendo, a traves del SWF, a que PNG extraido corresponde
cada clase: varias clases con la misma imagen comparten un unico bitmap y extract_swf.py solo guarda un nombre por id.

Uso: python3 tools/extract_backgrounds.py <supermariobroscrossover.exe|.swf> [BackgroundInfo.as] [salida.json]
Entrada del JSON: {kind, skin, theme, set, layer, speed, repeat, anim, short, file}; `file` es el PNG de images/ (sin extension).
"""
import json, re, struct, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from extract_swf import load_swf, tags

def main(swf, src='src/com/smbc/graphics/BackgroundInfo.as', out='web/src/data/backgrounds.json'):
    d = load_swf(swf); T = list(tags(d))
    last, alias = {}, {}  # id -> ultimo nombre (el que usa extract_swf.py), nombre de clase -> id
    for t, b in T:
        if t == 76:
            n, = struct.unpack('<H', b[:2]); p = 2
            for _ in range(n):
                i, = struct.unpack('<H', b[p:p + 2]); e = b.index(0, p + 2)
                nm = b[p + 2:e].decode('utf8', 'replace'); p = e + 1
                last[i] = nm.replace('com.smbc.graphics.', ''); alias[nm.replace('com.smbc.graphics.', '')] = i
    text = open(src, 'rb').read().decode('utf8', 'replace').replace('\r', '\n')
    speeds = {'NO_SCROLL': 0, 'REG_SCROLL': 1, 'SMA_SLOW': .25, 'SMA_MID': .525, 'SMA_FAST': .8}
    rows = []
    for m in re.finditer(r'^[^/\n]*add(?:Bg|Fg)\(\s*(bg|fg)_(\d+)_(\d+)_(\d+)_(\d+)\s*,\s*([A-Z_]+)([^)]*)\)', text, re.M):
        kind, skin, theme, st, layer, spd, rest = m.groups()
        cls = f'BackgroundInfo_{kind}_{skin}_{theme}_{st}_{layer}'
        extra = [x.strip() for x in rest.split(',')[1:] if x.strip()]
        repeat = extra[0] != 'false' if extra else True
        anim = int(extra[1]) if len(extra) > 1 and extra[1].isdigit() else 0
        short = extra[2].strip('"') if len(extra) > 2 and extra[2] != 'null' else None
        cls_ = extra[3] if len(extra) > 3 and extra[3] != 'null' else None  # special Background subclass (WaterHaze, RisingWater, WaterShiftingBg)
        blend = extra[4].replace('BlendMode.', '').lower() if len(extra) > 4 else None
        i = alias.get(cls)
        rows.append({'kind': kind, 'skin': int(skin), 'theme': int(theme), 'set': int(st), 'layer': int(layer), 'speed': speeds[spd],
                     'repeat': repeat, 'anim': anim, 'short': short, 'cls': cls_, 'blend': blend, 'file': last.get(i) if i is not None else None})
    json.dump(rows, open(out, 'w'), indent=0)
    print(len(rows), 'capas;', sum(1 for r in rows if not r['file']), 'sin imagen')

if __name__ == '__main__':
    main(*sys.argv[1:])
