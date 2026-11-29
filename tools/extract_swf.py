#!/usr/bin/env python3
"""Extrae assets de SMBC desde el .exe (proyector de Flash) o un .swf.

Uso: python3 tools/extract_swf.py <supermariobroscrossover.exe|.swf> <dir_salida>

Salida: images/*.png, music/*.bin (NSF/SPC/GBS/...), sounds/*, level/*.xml, manifest.json
Solo stdlib + Pillow. No ejecuta el binario; solo lo parsea.
"""
import json, os, struct, sys, zlib
from PIL import Image

def load_swf(path):
    d = open(path, 'rb').read()
    if d[:2] == b'MZ':  # proyector: [swf][0xFA123456][len]
        assert d[-8:-4] == bytes.fromhex('563412fa'), 'trailer de proyector no encontrado'
        n = struct.unpack('<I', d[-4:])[0]
        d = d[len(d) - 8 - n:len(d) - 8]
    if d[:3] == b'CWS':
        d = b'FWS' + d[3:8] + zlib.decompress(d[8:])
    assert d[:3] == b'FWS', 'no es un SWF valido'
    return d

def tags(d):
    pos = 8 + (5 + (d[8] >> 3) * 4 + 7) // 8 + 4
    while pos < len(d):
        h, = struct.unpack('<H', d[pos:pos + 2]); t, l = h >> 6, h & 63; pos += 2
        if l == 63: l, = struct.unpack('<I', d[pos:pos + 4]); pos += 4
        yield t, d[pos:pos + l]; pos += l

def lossless2(b):
    cid, fmt, w, h = struct.unpack('<HBHH', b[:7]); p = 7
    ncol = 0
    if fmt == 3: ncol = b[p] + 1; p += 1
    raw = zlib.decompress(b[p:])
    if fmt == 3:
        pal = [raw[i * 4:i * 4 + 4] for i in range(ncol)]
        row = (w + 3) & ~3; idx = raw[ncol * 4:]
        px = bytearray()
        for y in range(h):
            for x in range(w):
                k = idx[y * row + x]
                r, g, bl, a = pal[k] if k < ncol else (0, 0, 0, 0)
                px += bytes((r, g, bl, a))
        im = Image.frombytes('RGBA', (w, h), bytes(px))
    else:  # ARGB premultiplicado
        a = bytearray(raw); out = bytearray(len(a))
        for i in range(0, len(a), 4):
            al, r, g, bl = a[i:i + 4]
            if 0 < al < 255: r, g, bl = min(255, r * 255 // al), min(255, g * 255 // al), min(255, bl * 255 // al)
            out[i:i + 4] = bytes((r, g, bl, al))
        im = Image.frombytes('RGBA', (w, h), bytes(out))
    return cid, im

def main(src, out):
    d = load_swf(src); T = list(tags(d)); names = {}
    for t, b in T:
        if t == 76:
            n, = struct.unpack('<H', b[:2]); p = 2
            for _ in range(n):
                i, = struct.unpack('<H', b[p:p + 2]); e = b.index(0, p + 2)
                names[i] = b[p + 2:e].decode('utf8', 'replace'); p = e + 1
    for sub in ('images', 'music', 'sounds', 'level'): os.makedirs(f'{out}/{sub}', exist_ok=True)
    man = {'images': [], 'music': [], 'sounds': [], 'level': []}
    for t, b in T:
        if t == 36:
            cid, im = lossless2(b); n = names.get(cid, f'id{cid}').replace('com.smbc.graphics.', '')
            im.save(f'{out}/images/{n}.png'); man['images'].append({'name': n, 'w': im.width, 'h': im.height})
        elif t == 87:
            cid, = struct.unpack('<H', b[:2]); data = b[6:]; n = names.get(cid, f'id{cid}')
            if n.startswith('sample.libgme'): continue  # residuo de compilacion de libgme
            if data[:6] == b'<LEVEL':
                f = n.split('LevelData_')[-1].replace('XmlData', '') + '.xml'
                open(f'{out}/level/{f}', 'wb').write(data); man['level'].append(f); continue
            f = n.split('.')[-1] + '.bin'
            open(f'{out}/music/{f}', 'wb').write(data)
            man['music'].append({'name': f, 'magic': data[:4].decode('latin1'), 'bytes': len(data)})
        elif t == 14:
            cid, flags = struct.unpack('<HB', b[:3]); fmt = flags >> 4; n = names.get(cid, f'id{cid}').split('.')[-1]
            ext = {2: 'mp3', 1: 'adpcm', 0: 'pcm'}.get(fmt, f'fmt{fmt}')
            data = b[9:] if fmt == 2 else b[7:]
            open(f'{out}/sounds/{n}.{ext}', 'wb').write(data)
            man['sounds'].append({'name': f'{n}.{ext}', 'rate': [5512, 11025, 22050, 44100][(flags >> 2) & 3], 'fmt': fmt})
    json.dump(man, open(f'{out}/manifest.json', 'w'), indent=1)
    print({k: len(v) for k, v in man.items()})

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
