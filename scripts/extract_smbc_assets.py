#!/usr/bin/env python3
"""
Extract sprites, backgrounds, sprite-timeline manifests, sound effects,
and sanitized campaign XMLs from an original Super Mario Bros. Crossover
Flash projector (.exe), Shockwave Flash (.swf), or .zip archive containing one.

Usage:
  python3 scripts/extract_smbc_assets.py [path/to/smbc.swf|.exe|.zip]
  python3 scripts/extract_smbc_assets.py --check
"""

import argparse
import json
import lzma
import math
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
XML_SRC_DIR = ROOT / "assets" / "documents"
OUT_DIR = ROOT / "public" / "assets" / "extracted"
IMG_DIR = OUT_DIR / "images"
SFX_DIR = OUT_DIR / "sfx"
MUSIC_DIR = OUT_DIR / "music"
CAMP_DIR = OUT_DIR / "campaigns"

BMD_SCALE = 2.0

REQUIRED_XML_FILES = [
    ("smb", "Super Mario Bros.", "levelDataSmb.xml"),
    ("lostLevels", "SMB: The Lost Levels", "levelDataLostLevels.xml"),
    ("special", "SMB Special", "levelDataSpecial.xml"),
]

SMBC_REQUIRED_SYMBOLS = {
    "com.smbc.data.HRect",
    "com.smbc.graphics.SkinMask",
    "com.smbc.graphics.BmdInfo_Mario000",
    "com.smbc.graphics.BmdInfo_Map000",
}


class BitReader:
    def __init__(self, data: bytes, offset: int = 0):
        self.data = data
        self.bitpos = offset * 8

    def read_bits(self, n: int) -> int:
        if n == 0:
            return 0
        val = 0
        for _ in range(n):
            byte_i = self.bitpos >> 3
            if byte_i >= len(self.data):
                return val << (n)
            bit_i = 7 - (self.bitpos & 7)
            val = (val << 1) | ((self.data[byte_i] >> bit_i) & 1)
            self.bitpos += 1
        return val

    def read_sbits(self, n: int) -> int:
        if n == 0:
            return 0
        v = self.read_bits(n)
        if v & (1 << (n - 1)):
            v -= 1 << n
        return v

    def align(self):
        if self.bitpos & 7:
            self.bitpos = (self.bitpos & ~7) + 8

    def read_rect_px(self):
        n = self.read_bits(5)
        xmin = self.read_sbits(n) / 20.0
        xmax = self.read_sbits(n) / 20.0
        ymin = self.read_sbits(n) / 20.0
        ymax = self.read_sbits(n) / 20.0
        self.align()
        return (xmin, xmax, ymin, ymax)

    def read_matrix(self):
        has_scale = self.read_bits(1)
        sx = sy = 1.0
        if has_scale:
            nb = self.read_bits(5)
            sx = self.read_sbits(nb) / 65536.0
            sy = self.read_sbits(nb) / 65536.0
        has_rot = self.read_bits(1)
        r0 = r1 = 0.0
        if has_rot:
            nb = self.read_bits(5)
            r0 = self.read_sbits(nb) / 65536.0
            r1 = self.read_sbits(nb) / 65536.0
        nb = self.read_bits(5)
        tx = self.read_sbits(nb) / 20.0
        ty = self.read_sbits(nb) / 20.0
        self.align()
        # Flash Matrix: a=sx, b=r0, c=r1, d=sy, tx=tx, ty=ty
        # x' = a*x + c*y + tx ; y' = b*x + d*y + ty
        return {"a": sx, "b": r0, "c": r1, "d": sy, "tx": tx, "ty": ty}


def encode_png_rgba(width: int, height: int, rgba_rows: bytes) -> bytes:
    """Encode packed RGBA bytes (width * height * 4) into a valid PNG."""
    stride = width * 4
    raw = bytearray((stride + 1) * height)
    for y in range(height):
        row_start = y * (stride + 1)
        raw[row_start] = 0  # Filter type 0 (None)
        src_start = y * stride
        raw[row_start + 1 : row_start + 1 + stride] = rgba_rows[src_start : src_start + stride]

    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), 6)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def decode_define_bits_lossless2(body: bytes):
    """Decode SWF DefineBitsLossless2 (tag 36) -> (width, height, rgba_bytes)."""
    fmt = body[2]
    width, height = struct.unpack_from("<HH", body, 3)
    pos = 7
    color_table_size = 0
    if fmt == 3:
        color_table_size = body[pos] + 1
        pos += 1
    raw = zlib.decompress(body[pos:])

    out = bytearray(width * height * 4)
    if fmt == 3:
        # Color table: RGBA (premultiplied RGB in Flash)
        palette = []
        off = 0
        for _ in range(color_table_size):
            r, g, b, a = raw[off], raw[off + 1], raw[off + 2], raw[off + 3]
            off += 4
            if a == 0:
                palette.append((0, 0, 0, 0))
            elif a < 255:
                r = min(255, round(r * 255 / a))
                g = min(255, round(g * 255 / a))
                b = min(255, round(b * 255 / a))
                palette.append((r, g, b, a))
            else:
                palette.append((r, g, b, 255))
        padded_w = (width + 3) & ~3
        for y in range(height):
            row_off = off + y * padded_w
            dst_row = y * width * 4
            for x in range(width):
                idx = raw[row_off + x]
                r, g, b, a = palette[idx] if idx < len(palette) else (0, 0, 0, 0)
                d = dst_row + x * 4
                out[d] = r
                out[d + 1] = g
                out[d + 2] = b
                out[d + 3] = a
    elif fmt == 5:
        # 32-bit ARGB (premultiplied RGB)
        for i in range(width * height):
            s = i * 4
            a = raw[s]
            r = raw[s + 1]
            g = raw[s + 2]
            b = raw[s + 3]
            if a == 0:
                continue
            if a < 255:
                r = min(255, round(r * 255 / a))
                g = min(255, round(g * 255 / a))
                b = min(255, round(b * 255 / a))
            out[s] = r
            out[s + 1] = g
            out[s + 2] = b
            out[s + 3] = a
    else:
        raise ValueError(f"Unsupported DefineBitsLossless2 format: {fmt}")

    return width, height, bytes(out)


# SWF ADPCM tables (Adobe SWF Spec v19)
ADPCM_INDEX_TABLE_2 = [-1, 2]
ADPCM_INDEX_TABLE_3 = [-1, -1, 2, 4]
ADPCM_INDEX_TABLE_4 = [-1, -1, -1, -1, 2, 4, 6, 8]
ADPCM_INDEX_TABLE_5 = [-1, -1, -1, -1, -1, -1, -1, -1, 1, 2, 4, 6, 8, 10, 13, 16]
ADPCM_INDEX_TABLES = {
    2: ADPCM_INDEX_TABLE_2,
    3: ADPCM_INDEX_TABLE_3,
    4: ADPCM_INDEX_TABLE_4,
    5: ADPCM_INDEX_TABLE_5,
}
ADPCM_STEP_SIZE_TABLE = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17,
    19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
    50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
    130, 143, 157, 173, 190, 209, 230, 253, 279, 307,
    337, 371, 408, 449, 494, 544, 598, 658, 724, 796,
    876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
    2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358,
    5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
    15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
]


def decode_swf_adpcm(data: bytes, sample_count: int, stereo: bool) -> bytes:
    """Decode SWF ADPCM byte stream into 16-bit signed LE PCM bytes."""
    br = BitReader(data)
    nbits = br.read_bits(2) + 2
    index_table = ADPCM_INDEX_TABLES[nbits]
    sign_mask = 1 << (nbits - 1)
    mag_mask = sign_mask - 1

    pcm = bytearray()
    channels = 2 if stereo else 1
    samples_decoded = 0
    total_bits = len(data) * 8

    while samples_decoded < sample_count and br.bitpos + 22 <= total_bits:
        vals = []
        idxs = []
        for _ in range(channels):
            init_val = br.read_sbits(16)
            init_idx = br.read_bits(6)
            if init_idx >= len(ADPCM_STEP_SIZE_TABLE):
                init_idx = len(ADPCM_STEP_SIZE_TABLE) - 1
            vals.append(init_val)
            idxs.append(init_idx)
            pcm.extend(struct.pack("<h", max(-32768, min(32767, init_val))))
        samples_decoded += 1

        for _ in range(4095):
            if samples_decoded >= sample_count or br.bitpos + nbits * channels > total_bits:
                break
            for c in range(channels):
                delta = br.read_bits(nbits)
                step = ADPCM_STEP_SIZE_TABLE[idxs[c]]
                diff = step >> (nbits - 1)
                for bit_i in range(nbits - 1):
                    if delta & (1 << (nbits - 2 - bit_i)):
                        diff += step >> bit_i
                if delta & sign_mask:
                    vals[c] -= diff
                else:
                    vals[c] += diff
                vals[c] = max(-32768, min(32767, vals[c]))
                idxs[c] = max(0, min(len(ADPCM_STEP_SIZE_TABLE) - 1, idxs[c] + index_table[delta & mag_mask]))
                pcm.extend(struct.pack("<h", vals[c]))
            samples_decoded += 1

    return bytes(pcm)


def wrap_wav(pcm_bytes: bytes, sample_rate: int, channels: int, bits_per_sample: int) -> bytes:
    byte_rate = sample_rate * channels * bits_per_sample // 8
    block_align = channels * bits_per_sample // 8
    data_size = len(pcm_bytes)
    riff_size = 36 + data_size
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        riff_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        channels,
        sample_rate,
        byte_rate,
        block_align,
        bits_per_sample,
        b"data",
        data_size,
    )
    return header + pcm_bytes


def parse_sprite(body: bytes):
    cid = struct.unpack_from("<H", body, 0)[0]
    fcount = struct.unpack_from("<H", body, 2)[0]
    p = 4
    subtags = []
    while p < len(body):
        rc = struct.unpack_from("<H", body, p)[0]
        p += 2
        st = rc >> 6
        sl = rc & 0x3F
        if sl == 0x3F:
            sl = struct.unpack_from("<I", body, p)[0]
            p += 4
        sb = body[p : p + sl]
        p += sl
        subtags.append((st, sb))
        if st == 0:
            break
    return cid, fcount, subtags


def invert_mat(m):
    det = m["a"] * m["d"] - m["b"] * m["c"]
    if abs(det) < 1e-9:
        return {"a": 1.0, "b": 0.0, "c": 0.0, "d": 1.0, "tx": -m["tx"], "ty": -m["ty"]}
    inv_a = m["d"] / det
    inv_b = -m["b"] / det
    inv_c = -m["c"] / det
    inv_d = m["a"] / det
    inv_tx = -(inv_a * m["tx"] + inv_c * m["ty"])
    inv_ty = -(inv_b * m["tx"] + inv_d * m["ty"])
    return {"a": inv_a, "b": inv_b, "c": inv_c, "d": inv_d, "tx": inv_tx, "ty": inv_ty}


def apply_mat(m, x, y):
    return (m["a"] * x + m["c"] * y + m["tx"], m["b"] * x + m["d"] * y + m["ty"])


def mat_rotation_deg(m):
    return round(math.degrees(math.atan2(m["b"], m["a"])) * 2) / 2


def mat_scale(m):
    sx = math.hypot(m["a"], m["b"])
    det = m["a"] * m["d"] - m["b"] * m["c"]
    sy = math.hypot(m["c"], m["d"]) * (-1 if det < 0 else 1)
    return (round(sx, 4), round(sy, 4))


def sanitize_smbc_xml(raw_xml: str) -> str:
    # Escape bare '&' characters (e.g. '&&HideOnDifficulties=...') while preserving existing entities
    return re.sub(r"&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)", "&amp;", raw_xml)


def parse_shape_bitmap_cids(tag_type: int, body: bytes) -> list[int]:
    """Return bitmap CIDs referenced by clipped/tiled bitmap fills in a DefineShape* tag."""
    if tag_type not in (2, 22, 32, 83) or len(body) < 4:
        return []
    br = BitReader(body, 2)
    br.read_rect_px()
    if tag_type == 83:
        br.read_rect_px()
        br.read_bits(8)
    p = br.bitpos >> 3
    if p >= len(body):
        return []
    fill_count = body[p]
    p += 1
    if fill_count == 0xFF and p + 2 <= len(body):
        fill_count = struct.unpack_from("<H", body, p)[0]
        p += 2
    out = []
    for _ in range(fill_count):
        if p >= len(body):
            break
        ft = body[p]
        p += 1
        if ft == 0x00:
            p += 4 if tag_type in (32, 83) else 3
        elif ft in (0x10, 0x12, 0x13):
            mbr = BitReader(body, p)
            mbr.read_matrix()
            p = mbr.bitpos >> 3
            if ft == 0x13:
                p += 2
            if p < len(body):
                grad_count = body[p] & 0x0F
                p += 1 + grad_count * (5 if tag_type in (32, 83) else 4)
        elif ft in (0x40, 0x41, 0x42, 0x43):
            if p + 2 > len(body):
                break
            bcid = struct.unpack_from("<H", body, p)[0]
            p += 2
            mbr = BitReader(body, p)
            mbr.read_matrix()
            p = mbr.bitpos >> 3
            out.append(bcid)
    return out


def parse_solid_shape_rgba(tag_type: int, body: bytes):
    """Return (xmin, xmax, ymin, ymax, (r, g, b, a)) for solid-fill or solid-stroke DefineShape* tags."""
    if tag_type not in (2, 22, 32, 83) or len(body) < 6:
        return None
    br = BitReader(body, 2)
    xmin, xmax, ymin, ymax = br.read_rect_px()
    if tag_type == 83:
        br.read_rect_px()
        br.read_bits(8)
    p = br.bitpos >> 3
    if p >= len(body):
        return None
    fill_count = body[p]
    p += 1
    if fill_count == 0xFF and tag_type in (22, 32, 83) and p + 2 <= len(body):
        fill_count = struct.unpack_from("<H", body, p)[0]
        p += 2
    has_alpha = tag_type in (32, 83)
    for _ in range(fill_count):
        if p >= len(body):
            break
        ft = body[p]
        p += 1
        if ft == 0x00:
            if has_alpha and p + 4 <= len(body):
                r, g, b, a = body[p], body[p + 1], body[p + 2], body[p + 3]
                return (xmin, xmax, ymin, ymax, (r, g, b, a))
            if not has_alpha and p + 3 <= len(body):
                r, g, b = body[p], body[p + 1], body[p + 2]
                return (xmin, xmax, ymin, ymax, (r, g, b, 255))
            break
        elif ft in (0x10, 0x12, 0x13):
            mbr = BitReader(body, p)
            mbr.read_matrix()
            p = mbr.bitpos >> 3
            if ft == 0x13:
                p += 2
            if p < len(body):
                grad_count = body[p] & 0x0F
                p += 1 + grad_count * (5 if has_alpha else 4)
        elif ft in (0x40, 0x41, 0x42, 0x43):
            if p + 2 > len(body):
                break
            p += 2
            mbr = BitReader(body, p)
            mbr.read_matrix()
            p = mbr.bitpos >> 3

    if p < len(body):
        line_count = body[p]
        p += 1
        if line_count == 0xFF and tag_type in (22, 32, 83) and p + 2 <= len(body):
            line_count = struct.unpack_from("<H", body, p)[0]
            p += 2
        if line_count > 0:
            if tag_type in (2, 22) and p + 5 <= len(body):
                r, g, b = body[p + 2], body[p + 3], body[p + 4]
                return (xmin, xmax, ymin, ymax, (r, g, b, 255))
            if tag_type == 32 and p + 6 <= len(body):
                r, g, b, a = body[p + 2], body[p + 3], body[p + 4], body[p + 5]
                return (xmin, xmax, ymin, ymax, (r, g, b, a))
            if tag_type == 83 and p + 4 <= len(body):
                flags0 = body[p + 2]
                p += 4
                join_style = (flags0 >> 4) & 0x03
                has_fill = (flags0 >> 3) & 0x01
                if join_style == 2:
                    p += 2
                if not has_fill and p + 4 <= len(body):
                    r, g, b, a = body[p], body[p + 1], body[p + 2], body[p + 3]
                    return (xmin, xmax, ymin, ymax, (r, g, b, a))
    return None


def get_display_obj_local_bounds(
    cid: int,
    tags_by_cid: dict,
    sprite_parsed: dict,
    cache: dict,
    depth: int = 0,
):
    """Resolve (xmin, xmax, ymin, ymax) pixel bounds for a DefineShape or first frame of a DefineSprite."""
    if cid in cache:
        return cache[cid]
    if depth > 4 or cid not in tags_by_cid:
        return None
    t, b = tags_by_cid[cid]
    if t in (2, 22, 32, 83):
        br = BitReader(b, 2)
        rect = br.read_rect_px()
        cache[cid] = rect
        return rect
    if t == 39 and cid in sprite_parsed:
        _, subs = sprite_parsed[cid]
        dl = {}
        all_pts = []
        for st, sb in subs:
            if st == 28:
                dl.pop(struct.unpack_from("<H", sb, 0)[0], None)
            elif st == 26:
                flags, d, ch, mat, _ = parse_place_object2(sb)
                if (flags & 0x01) and not (flags & 0x02):
                    if d in dl and mat is not None:
                        dl[d]["mat"] = mat
                else:
                    dl[d] = {
                        "cid": ch,
                        "mat": mat or {"a": 1.0, "b": 0.0, "c": 0.0, "d": 1.0, "tx": 0.0, "ty": 0.0},
                    }
            elif st == 1:
                for ent in dl.values():
                    cb = get_display_obj_local_bounds(ent["cid"], tags_by_cid, sprite_parsed, cache, depth + 1)
                    if cb:
                        x0, x1, y0, y1 = cb
                        for cx, cy in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
                            all_pts.append(apply_mat(ent["mat"], cx, cy))
                break
        if all_pts:
            xs = [pt[0] for pt in all_pts]
            ys = [pt[1] for pt in all_pts]
            rect = (min(xs), max(xs), min(ys), max(ys))
            cache[cid] = rect
            return rect
    cache[cid] = None
    return None


def parse_place_object2(sb: bytes):
    flags = sb[0]
    depth = struct.unpack_from("<H", sb, 1)[0]
    p = 3
    ch = None
    mat = None
    name = None
    if flags & 0x02:
        ch = struct.unpack_from("<H", sb, p)[0]
        p += 2
    if flags & 0x04:
        br = BitReader(sb, p)
        mat = br.read_matrix()
        p = br.bitpos >> 3
    if flags & 0x08:
        # ColorTransformWithAlpha
        br = BitReader(sb, p)
        has_add = br.read_bits(1)
        has_mult = br.read_bits(1)
        nb = br.read_bits(4)
        if has_mult:
            for _ in range(4):
                br.read_sbits(nb)
        if has_add:
            for _ in range(4):
                br.read_sbits(nb)
        br.align()
        p = br.bitpos >> 3
    if flags & 0x10:
        p += 2  # ratio
    if flags & 0x20:
        end = sb.index(0, p)
        name = sb[p:end].decode("utf-8", errors="replace")
        p = end + 1
    return flags, depth, ch, mat, name


def find_embedded_swf(raw: bytes) -> bytes:
    """Locate an embedded FWS/CWS/ZWS SWF payload inside a .swf, .exe projector, or raw binary."""
    if raw[:3] in (b"FWS", b"CWS", b"ZWS"):
        return raw

    # Flash projector EXEs append the SWF near the end of the binary; search backwards
    candidates = []
    for sig in (
        b"FWS\x11", b"CWS\x11", b"ZWS\x11",
        b"FWS\x0e", b"CWS\x0e", b"ZWS\x0e",
        b"FWS\x0d", b"CWS\x0d", b"ZWS\x0d",
        b"FWS", b"CWS", b"ZWS",
    ):
        pos = raw.rfind(sig)
        while pos != -1:
            if pos + 8 <= len(raw):
                version = raw[pos + 3]
                file_len = struct.unpack_from("<I", raw, pos + 4)[0]
                if 6 <= version <= 50 and 1024 <= file_len <= 150_000_000:
                    candidates.append((pos, raw[pos : pos + file_len] if sig[:3] == b"FWS" else raw[pos:]))
                    break
            pos = raw.rfind(sig, 0, pos)
        if candidates:
            break

    if not candidates:
        raise RuntimeError(
            "Could not find an embedded Flash SWF (FWS/CWS/ZWS) header in the provided file. "
            "Please provide an authentic Super Mario Bros. Crossover .swf, .exe, or .zip archive."
        )

    return decompress_swf_if_needed(candidates[0][1])


def decompress_swf_if_needed(swf: bytes) -> bytes:
    if len(swf) < 8:
        raise RuntimeError("Invalid SWF data (truncated header).")
    sig = swf[:3]
    if sig == b"FWS":
        return swf
    if sig == b"CWS":
        try:
            body = zlib.decompress(swf[8:])
            return b"FWS" + swf[3:8] + body
        except zlib.error as exc:
            raise RuntimeError(f"Failed to decompress CWS SWF body: {exc}") from exc
    if sig == b"ZWS":
        if len(swf) < 17:
            raise RuntimeError("Invalid ZWS SWF header (truncated LZMA properties).")
        ulen = struct.unpack_from("<I", swf, 4)[0]
        props = swf[12:17]
        lzma_stream = props + struct.pack("<Q", max(0, ulen - 8)) + swf[17:]
        try:
            body = lzma.decompress(lzma_stream, format=lzma.FORMAT_ALONE)
            return b"FWS" + swf[3:8] + body
        except lzma.LZMAError as exc:
            raise RuntimeError(f"Failed to decompress ZWS SWF body: {exc}") from exc
    raise RuntimeError(f"Invalid SWF header {sig!r} (expected FWS, CWS, or ZWS).")


def parse_swf_symbol_aliases(swf: bytes) -> dict:
    """Return mapping cid -> list[str] preserving ALL SymbolClass (Tag 76) names per CID."""
    pos = 8
    nbits = swf[pos] >> 3
    pos += (5 + 4 * nbits + 7) // 8 + 4
    aliases = {}
    while pos < len(swf):
        rc = struct.unpack_from("<H", swf, pos)[0]
        pos += 2
        t = rc >> 6
        l = rc & 0x3F
        if l == 0x3F:
            l = struct.unpack_from("<I", swf, pos)[0]
            pos += 4
        b = swf[pos : pos + l]
        pos += l
        if t == 76:
            num = struct.unpack_from("<H", b, 0)[0]
            p = 2
            for _ in range(num):
                cid = struct.unpack_from("<H", b, p)[0]
                p += 2
                end = b.index(0, p)
                name = b[p:end].decode("utf-8", errors="replace")
                p = end + 1
                aliases.setdefault(cid, []).append(name)
        if t == 0:
            break
    return aliases


def parse_swf_sections(swf: bytes):
    """Parse SWF body tags into character definitions, Tag 87 binary blobs, and Tag 76 symbols."""
    pos = 8
    nbits = swf[pos] >> 3
    pos += (5 + 4 * nbits + 7) // 8 + 4

    tags_by_cid = {}
    tags87_by_cid = {}
    sym_map = {}
    while pos < len(swf):
        rc = struct.unpack_from("<H", swf, pos)[0]
        pos += 2
        t = rc >> 6
        l = rc & 0x3F
        if l == 0x3F:
            l = struct.unpack_from("<I", swf, pos)[0]
            pos += 4
        b = swf[pos : pos + l]
        pos += l
        if t in (2, 14, 22, 32, 36, 39, 83):
            cid = struct.unpack_from("<H", b, 0)[0]
            tags_by_cid[cid] = (t, b)
        elif t == 87:
            cid = struct.unpack_from("<H", b, 0)[0]
            tags87_by_cid[cid] = b[6:]
        elif t == 76:
            num = struct.unpack_from("<H", b, 0)[0]
            p = 2
            for _ in range(num):
                cid = struct.unpack_from("<H", b, p)[0]
                p += 2
                end = b.index(0, p)
                name = b[p:end].decode("utf-8", errors="replace")
                p = end + 1
                sym_map[cid] = name
        if t == 0:
            break
    return tags_by_cid, tags87_by_cid, sym_map


def is_authentic_smbc_core(tags_by_cid: dict, sym_map: dict) -> bool:
    symbols = set(sym_map.values())
    if not SMBC_REQUIRED_SYMBOLS.issubset(symbols):
        return False
    mc_count = sum(1 for s in symbols if s.startswith("com.smbc.data.MovieClipInfo_"))
    bmd_count = sum(1 for s in symbols if s.startswith("com.smbc.graphics.BmdInfo_"))
    bmp_count = sum(1 for (t, _) in tags_by_cid.values() if t == 36)
    return mc_count >= 100 and bmd_count >= 50 and bmp_count >= 250


def try_unwrap_binary_payload(payload: bytes) -> bytes | None:
    """Attempt to interpret a Tag 87 binary blob as a nested SWF (FWS/CWS/ZWS or raw LZMA)."""
    if len(payload) < 32:
        return None
    if payload[:3] in (b"FWS", b"CWS", b"ZWS"):
        try:
            return decompress_swf_if_needed(payload)
        except Exception:
            return None
    # Matryoshka embeds raw FORMAT_ALONE LZMA (properties byte typically 0x5d)
    if payload[0] == 0x5D and len(payload) > 13:
        try:
            raw = lzma.decompress(payload, format=lzma.FORMAT_ALONE)
            if raw[:3] in (b"FWS", b"CWS", b"ZWS"):
                return decompress_swf_if_needed(raw)
        except Exception:
            return None
    return None


def unwrap_smbc_swf(swf: bytes, max_depth: int = 5):
    """
    Unwrap nested Flash loaders (e.g. SmbcPreloader -> Matryoshka -> Core SMBC SWF)
    until the core SMBC asset payload is reached.
    """
    cur = decompress_swf_if_needed(swf)
    layer_trail = []
    for depth in range(max_depth):
        tags_by_cid, tags87_by_cid, sym_map = parse_swf_sections(cur)
        layer_trail.append({
            "depth": depth,
            "size": len(cur),
            "symbols": len(sym_map),
            "bitmaps": sum(1 for (t, _) in tags_by_cid.values() if t == 36),
            "rootSym": sym_map.get(0, ""),
        })
        if is_authentic_smbc_core(tags_by_cid, sym_map):
            return cur, tags_by_cid, tags87_by_cid, sym_map, layer_trail

        # Prioritize likely loader container symbols, then fall back to any large Tag 87 payload
        ranked = sorted(
            tags87_by_cid.items(),
            key=lambda kv: (
                0 if any(k in sym_map.get(kv[0], "") for k in ("MainSwf", "Matryoshka", "byteArrayAsset")) else 1,
                -len(kv[1]),
            ),
        )
        next_swf = None
        for _, payload in ranked:
            cand = try_unwrap_binary_payload(payload)
            if cand is not None:
                next_swf = cand
                break
        if next_swf is None:
            break
        cur = next_swf

    tags_by_cid, tags87_by_cid, sym_map = parse_swf_sections(cur)
    return cur, tags_by_cid, tags87_by_cid, sym_map, layer_trail


def _version_sort_key(filename: str):
    nums = [int(n) for n in re.findall(r"\d+", Path(filename).stem)]
    return (1 if filename.lower().endswith(".swf") else 0, nums, filename)


def load_swf_from_source(source_path: Path):
    """
    Load and unwrap the primary SMBC core SWF from a .swf, .exe, or .zip archive.
    Returns (swf_bytes, tags_by_cid, tags87_by_cid, sym_map, layer_trail, extra_meta).
    """
    if not source_path.exists():
        raise FileNotFoundError(f"Source file not found: {source_path}")

    extra_meta = {"archiveMembers": [], "cheatsText": None}
    suffix = source_path.suffix.lower()
    if suffix == ".zip":
        with zipfile.ZipFile(source_path) as zf:
            members = [n for n in zf.namelist() if not n.startswith("__MACOSX") and not n.endswith("/")]
            extra_meta["archiveMembers"] = members
            txt_members = [n for n in members if n.lower().endswith(".txt")]
            if txt_members:
                extra_meta["cheatsText"] = zf.read(txt_members[0]).decode("utf-8", errors="replace").strip()

            candidates = [
                n for n in members
                if n.lower().endswith((".swf", ".exe"))
            ]
            if not candidates:
                raise RuntimeError(f"No .swf or .exe found inside zip archive: {source_path}")
            candidates.sort(key=_version_sort_key, reverse=True)

            last_err = None
            for cand_name in candidates:
                try:
                    raw = zf.read(cand_name)
                    embedded = find_embedded_swf(raw)
                    swf, tags_by_cid, tags87_by_cid, sym_map, trail = unwrap_smbc_swf(embedded)
                    validate_smbc_swf(tags_by_cid, sym_map)
                    print(f"Loaded '{cand_name}' from archive {source_path} (unwrapped {len(trail)} layer(s))...")
                    extra_meta["selectedArchiveMember"] = cand_name
                    return swf, tags_by_cid, tags87_by_cid, sym_map, trail, extra_meta
                except Exception as exc:
                    last_err = exc
            raise RuntimeError(f"Could not validate an SMBC v3.x SWF inside {source_path}: {last_err}")
    else:
        print(f"Reading Flash data from {source_path}...")
        raw = source_path.read_bytes()
        embedded = find_embedded_swf(raw)
        swf, tags_by_cid, tags87_by_cid, sym_map, trail = unwrap_smbc_swf(embedded)
        validate_smbc_swf(tags_by_cid, sym_map)
        extra_meta["selectedArchiveMember"] = source_path.name
        return swf, tags_by_cid, tags87_by_cid, sym_map, trail, extra_meta


def discover_default_source() -> Path | None:
    search_dirs = [
        (ROOT / "original", True),
        (ROOT / "Super Mario Bros Crossover Trilogy", True),
        (ROOT / "public", False),
        (ROOT, False),
    ]
    skip_parts = {"node_modules", ".git", "dist", "extracted", "aistudio", "__MACOSX"}
    for d, recursive in search_dirs:
        if not d.exists():
            continue
        candidates: list[Path] = []
        for ext in ("*.swf", "*.exe", "*.zip"):
            iterator = d.rglob(ext) if recursive else d.glob(ext)
            for p in iterator:
                if p.name.startswith(".") or any(part in skip_parts for part in p.parts):
                    continue
                candidates.append(p)
        if candidates:
            candidates.sort(key=lambda p: _version_sort_key(p.name), reverse=True)
            return candidates[0]
    return None


def validate_smbc_swf(tags_by_cid: dict, sym_map: dict) -> None:
    """Verify the parsed SWF genuinely contains Super Mario Bros. Crossover assets."""
    symbols = set(sym_map.values())
    missing_core = [s for s in sorted(SMBC_REQUIRED_SYMBOLS) if s not in symbols]
    mc_count = sum(1 for s in symbols if s.startswith("com.smbc.data.MovieClipInfo_"))
    bmd_count = sum(1 for s in symbols if s.startswith("com.smbc.graphics.BmdInfo_"))
    bmp_count = sum(1 for (t, _) in tags_by_cid.values() if t == 36)
    sfx_count = sum(1 for (t, _) in tags_by_cid.values() if t == 14)

    if missing_core or mc_count < 100 or bmd_count < 50 or bmp_count < 250 or sfx_count < 1:
        raise RuntimeError(
            "The provided file does not appear to be an authentic Super Mario Bros. Crossover (v3.x) Flash build.\n"
            f"  Detected: {mc_count} MovieClipInfo symbols, {bmd_count} BmdInfo sheets, "
            f"{bmp_count} lossless bitmaps, {sfx_count} sounds.\n"
            f"  Missing core markers: {missing_core or 'none'}"
        )


def check_extracted_assets() -> bool:
    required_files = [
        OUT_DIR / "assets-manifest.json",
        OUT_DIR / "sprites-manifest.json",
        OUT_DIR / "sfx-manifest.json",
        OUT_DIR / "music-manifest.json",
        OUT_DIR / "campaigns-index.json",
        CAMP_DIR / "levelDataSmb.xml",
        CAMP_DIR / "levelDataLostLevels.xml",
        CAMP_DIR / "levelDataSpecial.xml",
    ]
    missing = [str(p.relative_to(ROOT)) for p in required_files if not p.exists()]
    if missing:
        print("Extracted SMBC assets are incomplete. Missing files:")
        for m in missing:
            print(f"  - {m}")
        return False

    try:
        am = json.loads((OUT_DIR / "assets-manifest.json").read_text(encoding="utf-8"))
        sm = json.loads((OUT_DIR / "sprites-manifest.json").read_text(encoding="utf-8"))
        ci = json.loads((OUT_DIR / "campaigns-index.json").read_text(encoding="utf-8"))
        sfx = json.loads((OUT_DIR / "sfx-manifest.json").read_text(encoding="utf-8"))
        mus = json.loads((OUT_DIR / "music-manifest.json").read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"Failed to parse extracted JSON manifests: {exc}")
        return False

    has_core_bmd = isinstance(am.get("bmd"), dict) and "Mario000" in am["bmd"] and "Map000" in am["bmd"]
    has_clips = isinstance(sm, dict) and len(sm) >= 100
    has_campaigns = isinstance(ci, list) and len(ci) >= 3
    has_sfx = isinstance(sfx, dict) and len(sfx) >= 120
    has_music = isinstance(mus, dict) and len(mus) >= 400
    required_direct_clips = [
        "HammerBro", "Lakitu", "BulletBill", "Bloopa", "CastleFlag",
        "PullyRope", "PullyRopeEnd",
        "Sophia", "SophiaBase", "SophiaFrontWheel", "SophiaBackWheel",
        "SophiaBullet", "SophiaExplosion", "SophiaPickup", "SophiaHoverBar",
    ]
    missing_direct = [name for name in required_direct_clips if name not in sm or not sm[name].get("frames")]
    required_clip_labels = {
        "PullyRope": ["pullyRope"],
        "PullyRopeEnd": ["pink", "gray"],
        "SophiaBase": ["horz", "turnStart", "turn-2", "turnEnd", "diag", "up", "open"],
        "SophiaFrontWheel": ["start", "roll-1", "roll-3", "roll-4", "end", "water-1", "water-2", "hoverTrans", "hover", "hoverBigFlame", "hoverSmallFlame"],
        "SophiaBackWheel": ["start", "roll-1", "roll-3", "roll-4", "end", "water-1", "water-2", "hoverTrans", "hover", "hoverBigFlame", "hoverSmallFlame"],
        "SophiaBullet": ["normalStart", "normalEnd", "missile", "missileFlameStart", "missileFlameEnd", "hyperStart", "crusherStart", "crusherEnd"],
        "SophiaExplosion": ["bulletExplodeStart", "bulletExplodeEnd", "enemyDieStart", "enemyDieEnd", "playerDieStart", "playerDieEnd"],
        "SophiaPickup": ["hyper", "crusher", "hover", "wallClimb", "ceilingClimb", "homingMissile", "missile", "thunder", "homingMissileAmmo", "missileAmmo", "thunderAmmo", "hoverAmmo", "power"],
    }
    for clip_name, labels in required_clip_labels.items():
        available = sm.get(clip_name, {}).get("labels", {})
        missing_labels = [label for label in labels if label not in available]
        if missing_labels:
            missing_direct.append(f"{clip_name} labels: {', '.join(missing_labels)}")
    for rope_end_label in ("pink", "gray"):
        re_fnum = sm.get("PullyRopeEnd", {}).get("labels", {}).get(rope_end_label)
        re_frame = sm.get("PullyRopeEnd", {}).get("frames", [])[re_fnum - 1] if re_fnum else None
        if not re_frame or not re_frame.get("layers"):
            missing_direct.append(f"PullyRopeEnd.{rope_end_label} layers")
    if len(sm.get("SophiaHoverBar", {}).get("frames", [])) < 9:
        missing_direct.append("SophiaHoverBar (expected 9 hover-meter frames)")
    if not (has_core_bmd and has_clips and has_campaigns and has_sfx and has_music) or missing_direct:
        print(
            f"Extracted SMBC manifests failed structural validation. "
            f"Missing clips: {missing_direct}, sfxCount={len(sfx) if isinstance(sfx, dict) else 0}, musicCount={len(mus) if isinstance(mus, dict) else 0}"
        )
        return False

    missing_sfx_files = [
        name for name, entry in sfx.items()
        if not entry.get("url") or not (ROOT / "public" / entry["url"].lstrip("/")).exists()
    ]
    if missing_sfx_files:
        print(f"Extracted SMBC SFX files missing on disk: {missing_sfx_files[:5]}")
        return False

    logo_url = am.get("logo", "")
    if not logo_url or not (ROOT / "public" / logo_url.lstrip("/")).exists():
        print("Extracted SMBC assets missing ExplodingRabbitLogo image.")
        return False

    # Verify at least core music binaries exist on disk
    sample_track = mus.get("GameSuperMarioBros_NSF") or next(iter(mus.values()), None)
    if not sample_track or not (ROOT / "public" / sample_track["url"].lstrip("/")).exists():
        print("Extracted SMBC music binaries missing from public/assets/extracted/music/.")
        return False

    full_sheet_leaks = []
    sheets_by_cid = am.get("spritesheetsByCid", {})
    for clip_name, clip_data in sm.items():
        if clip_name.startswith("bg_") or clip_name.startswith("fg_"):
            continue
        for f in clip_data.get("frames", []):
            for layer in f.get("layers", []):
                info = sheets_by_cid.get(str(layer.get("bmpCid")))
                uv = layer.get("uv")
                if info and uv and info.get("width", 0) > 100 and info.get("height", 0) > 100:
                    if uv[2] == info["width"] and uv[3] == info["height"]:
                        full_sheet_leaks.append((clip_name, f.get("frame"), layer.get("name")))
    if full_sheet_leaks:
        print(f"Found {len(full_sheet_leaks)} sprite frames with uncropped full-sheet UVs: {full_sheet_leaks[:5]}")
        return False

    print(
        f"Verified extracted SMBC assets: {len(sheets_by_cid)} images, "
        f"{len(sm)} clips, {len(sfx)} sounds, {len(mus)} music tracks, {len(ci)} campaigns."
    )
    return True


def main():
    parser = argparse.ArgumentParser(
        description="Extract & verify Super Mario Bros. Crossover assets from an original Flash file (.swf/.exe/.zip)."
    )
    parser.add_argument(
        "source",
        nargs="?",
        help="Path to the original SMBC .swf, .exe, or .zip archive (optional if placed in ./original/ or ./public/).",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify whether extracted assets in public/assets/extracted/ are already present and valid.",
    )
    parser.add_argument(
        "--ensure",
        action="store_true",
        help="Extract assets automatically if missing and a source archive/SWF exists on disk.",
    )
    args = parser.parse_args()

    if args.check:
        sys.exit(0 if check_extracted_assets() else 1)

    if args.ensure:
        if check_extracted_assets():
            sys.exit(0)
        source_path = discover_default_source()
        if source_path is None:
            print("SMBC assets not extracted and no source .swf/.exe/.zip found; skipping auto-extract.")
            sys.exit(0)
    else:
        source_path = Path(args.source).expanduser().resolve() if args.source else discover_default_source()

    if source_path is None:
        print(
            "Error: Could not find an SMBC Flash source file (.swf, .exe, or .zip).\n"
            "Usage:\n"
            "  npm run extract -- /path/to/SuperMarioBrosCrossover.swf\n"
            "or place the .swf/.exe/.zip inside ./original/ or ./public/ and run `npm run extract`.",
            file=sys.stderr,
        )
        sys.exit(1)

    for _, _, xml_name in REQUIRED_XML_FILES:
        if not (XML_SRC_DIR / xml_name).exists():
            raise FileNotFoundError(f"Required level XML missing from {XML_SRC_DIR / xml_name}")

    IMG_DIR.mkdir(parents=True, exist_ok=True)
    SFX_DIR.mkdir(parents=True, exist_ok=True)
    MUSIC_DIR.mkdir(parents=True, exist_ok=True)
    CAMP_DIR.mkdir(parents=True, exist_ok=True)

    swf, tags_by_cid, tags87_by_cid, sym_map, layer_trail, extra_meta = load_swf_from_source(source_path)
    sym_aliases_by_cid = parse_swf_symbol_aliases(swf)
    all_sym_pairs = [
        (cid, s)
        for cid, names in sym_aliases_by_cid.items()
        for s in names
    ]
    print(f"Validated authentic Super Mario Bros. Crossover SWF payload ({len(swf):,} bytes, {len(all_sym_pairs)} SymbolClass bindings).")

    # Map sprite children back to symbols so unnamed bitmaps get clean descriptive names
    sprite_to_bitmap = {}
    bitmap_to_sprites = {}
    sprite_parsed = {}
    for cid, (t, b) in tags_by_cid.items():
        if t == 39:
            _, fc, subs = parse_sprite(b)
            sprite_parsed[cid] = (fc, subs)
            for st, sb in subs:
                ch = None
                if st == 26 and (sb[0] & 0x02):
                    ch = struct.unpack_from("<H", sb, 3)[0]
                elif st == 70 and (sb[0] & 0x02):
                    ch = struct.unpack_from("<H", sb, 4)[0]
                if ch is not None and ch in tags_by_cid and tags_by_cid[ch][0] == 36:
                    sprite_to_bitmap[cid] = ch
                    bitmap_to_sprites.setdefault(ch, []).append(cid)

    # Reverse symbol map for MovieClip/Background references
    parent_of_sprite = {}
    for cid, (_, subs) in sprite_parsed.items():
        for st, sb in subs:
            if st == 26 and (sb[0] & 0x02):
                ch = struct.unpack_from("<H", sb, 3)[0]
                if ch in tags_by_cid and tags_by_cid[ch][0] == 39:
                    parent_of_sprite.setdefault(ch, []).append(cid)

    # Discover ExplodingRabbitLogo bitmap CID(s) from its DefineSprite -> DefineShape chain
    logo_bmp_cids = set()
    for cid, sym in all_sym_pairs:
        if sym == "com.smbc.graphics.ExplodingRabbitLogo" and cid in sprite_parsed:
            _, subs = sprite_parsed[cid]
            for st, sb in subs:
                if st == 26 and (sb[0] & 0x02):
                    ch = struct.unpack_from("<H", sb, 3)[0]
                    if ch in tags_by_cid:
                        for bcid in parse_shape_bitmap_cids(tags_by_cid[ch][0], tags_by_cid[ch][1]):
                            if bcid in tags_by_cid and tags_by_cid[bcid][0] == 36:
                                logo_bmp_cids.add(bcid)

    # 1. Extract all DefineBitsLossless2 images
    assets_manifest = {
        "bmd": {},
        "backgrounds": {},
        "spritesheetsByCid": {},
        "gbPalette": "",
        "logo": "",
        "allImages": {},
    }
    used_filenames = set()

    def make_unique_filename(stem: str) -> str:
        clean = re.sub(r"[^A-Za-z0-9._-]", "_", stem)
        cand = f"{clean}.png"
        i = 2
        while cand in used_filenames:
            cand = f"{clean}_{i}.png"
            i += 1
        used_filenames.add(cand)
        return cand

    img_count = 0
    for cid, (t, b) in sorted(tags_by_cid.items()):
        if t != 36:
            continue
        w, h, rgba = decode_define_bits_lossless2(b)
        png_bytes = encode_png_rgba(w, h, rgba)
        syms = sym_aliases_by_cid.get(cid, [])
        sym = sym_map.get(cid, "")

        bmd_shorts = [
            s[len("com.smbc.graphics.BmdInfo_") :]
            for s in syms
            if s.startswith("com.smbc.graphics.BmdInfo_")
        ]
        bg_shorts = [
            s[len("com.smbc.graphics.BackgroundInfo_") :]
            for s in syms
            if s.startswith("com.smbc.graphics.BackgroundInfo_")
        ]
        is_gb_pal = "com.smbc.graphics.Palette_GbPalettesClass" in syms

        if bmd_shorts:
            fname = make_unique_filename(f"bmd_{bmd_shorts[0]}")
            url = f"/assets/extracted/images/{fname}"
            for short in dict.fromkeys(bmd_shorts):
                assets_manifest["bmd"][short] = url
        elif bg_shorts:
            fname = make_unique_filename(bg_shorts[0])
            url = f"/assets/extracted/images/{fname}"
            for short in dict.fromkeys(bg_shorts):
                assets_manifest["backgrounds"][short] = url
        elif is_gb_pal:
            fname = make_unique_filename("gb_palettes")
            url = f"/assets/extracted/images/{fname}"
            assets_manifest["gbPalette"] = url
        elif cid in logo_bmp_cids:
            fname = make_unique_filename("exploding_rabbit_logo")
            url = f"/assets/extracted/images/{fname}"
            assets_manifest["logo"] = url
            assets_manifest["allImages"]["com.smbc.graphics.ExplodingRabbitLogo"] = url
        else:
            # Check if embedded via skin sprite for a Background or Character group
            parent_sprites = bitmap_to_sprites.get(cid, [])
            bg_names = []
            for ps in parent_sprites:
                for ps_sym in sym_aliases_by_cid.get(ps, []):
                    if ps_sym.startswith("com.smbc.graphics.BackgroundInfo_"):
                        bg_names.append(ps_sym[len("com.smbc.graphics.BackgroundInfo_") :])
                    elif ps_sym.startswith("com.smbc.data.MovieClipInfo_bg_") or ps_sym.startswith("com.smbc.data.MovieClipInfo_fg_"):
                        bg_names.append(ps_sym[len("com.smbc.data.MovieClipInfo_") :])
                for gp in parent_of_sprite.get(ps, []):
                    for gp_sym in sym_aliases_by_cid.get(gp, []):
                        if gp_sym.startswith("com.smbc.graphics.BackgroundInfo_"):
                            bg_names.append(gp_sym[len("com.smbc.graphics.BackgroundInfo_") :])
                        elif gp_sym.startswith("com.smbc.data.MovieClipInfo_bg_") or gp_sym.startswith("com.smbc.data.MovieClipInfo_fg_"):
                            bg_names.append(gp_sym[len("com.smbc.data.MovieClipInfo_") :])

            if bg_names:
                fname = make_unique_filename(bg_names[0])
                url = f"/assets/extracted/images/{fname}"
                for bn in dict.fromkeys(bg_names):
                    assets_manifest["backgrounds"][bn] = url
            else:
                fname = make_unique_filename(f"embedded_{cid}")
                url = f"/assets/extracted/images/{fname}"

        (IMG_DIR / fname).write_bytes(png_bytes)
        assets_manifest["spritesheetsByCid"][str(cid)] = {"url": url, "width": w, "height": h, "sym": sym}
        for s in syms:
            assets_manifest["allImages"][s] = url
            if s.startswith("com.smbc.graphics.BackgroundInfo_"):
                assets_manifest["backgrounds"][s[len("com.smbc.graphics.BackgroundInfo_") :]] = url
            elif s.startswith("com.smbc.graphics.BmdInfo_"):
                assets_manifest["bmd"][s[len("com.smbc.graphics.BmdInfo_") :]] = url
        img_count += 1

    # Also resolve any BackgroundInfo_* / MovieClipInfo_bg_* / MovieClipInfo_fg_* DefineSprites
    # whose bitmap didn't have a direct sym match (preserving all multi-symbol aliases).
    for cid, sym in all_sym_pairs:
        if sym.startswith("com.smbc.graphics.BackgroundInfo_") or sym.startswith("com.smbc.data.MovieClipInfo_bg_") or sym.startswith("com.smbc.data.MovieClipInfo_fg_"):
            short = sym.split("_", 1)[1] if "_" in sym else sym
            if short not in assets_manifest["backgrounds"]:
                # Traverse up to 2 sprite hops to find a bitmap cid
                visited = set()
                queue = [cid]
                found_url = None
                while queue and not found_url:
                    cur = queue.pop(0)
                    if cur in visited:
                        continue
                    visited.add(cur)
                    if cur in sprite_to_bitmap:
                        bcid = sprite_to_bitmap[cur]
                        found_url = assets_manifest["spritesheetsByCid"][str(bcid)]["url"]
                        break
                    if cur in sprite_parsed:
                        _, subs = sprite_parsed[cur]
                        for st, sb in subs:
                            if st == 26 and (sb[0] & 0x02):
                                ch = struct.unpack_from("<H", sb, 3)[0]
                                if ch in tags_by_cid:
                                    if tags_by_cid[ch][0] == 36:
                                        found_url = assets_manifest["spritesheetsByCid"][str(ch)]["url"]
                                        break
                                    elif tags_by_cid[ch][0] == 39:
                                        queue.append(ch)
                if found_url:
                    assets_manifest["backgrounds"][short] = found_url

    (OUT_DIR / "assets-manifest.json").write_text(json.dumps(assets_manifest, indent=2), encoding="utf-8")
    print(f"Extracted {img_count} PNGs, {len(assets_manifest['bmd'])} BmdInfo sheets, {len(assets_manifest['backgrounds'])} backgrounds.")

    # 2. Extract MovieClipInfo_* and directly-embedded entity/UI sprites + hitboxes
    cid_HRECT = None
    cid_HRECT2 = None
    cid_ARECT = None
    cid_MASK = None
    for cid, sym in sym_map.items():
        if sym == "com.smbc.data.HRect":
            cid_HRECT = cid
        elif sym == "com.smbc.data.SecondaryHRect":
            cid_HRECT2 = cid
        elif sym == "com.smbc.data.ARect":
            cid_ARECT = cid
        elif sym == "com.smbc.graphics.SkinMask":
            cid_MASK = cid

    reserved_cids = {c for c in (cid_HRECT, cid_HRECT2, cid_ARECT) if c is not None}
    bounds_cache = {}
    sprites_manifest = {}

    def resolve_clip_short_name(sym: str) -> str | None:
        if sym.startswith("com.smbc.data.MovieClipInfo_"):
            mc_name = sym[len("com.smbc.data.MovieClipInfo_") :]
            return mc_name[:-2] if mc_name.endswith("Mc") else mc_name
        if sym.startswith("com.smbc.graphics.BackgroundInfo_"):
            return sym[len("com.smbc.graphics.BackgroundInfo_") :]
        for prefix in ("com.smbc.enemies.", "com.smbc.projectiles.", "com.smbc.pickups."):
            if sym.startswith(prefix):
                return sym[len(prefix) :]
        if sym in ("com.smbc.graphics.PullyRope", "com.smbc.ground.Pipe"):
            return sym.rsplit(".", 1)[-1]
        return None

    solid_shape_sheets = {}

    def ensure_solid_shape_sheet(shape_cid: int):
        if shape_cid in solid_shape_sheets:
            return solid_shape_sheets[shape_cid]
        tb = tags_by_cid.get(shape_cid)
        if not tb:
            solid_shape_sheets[shape_cid] = None
            return None
        parsed = parse_solid_shape_rgba(tb[0], tb[1])
        if not parsed:
            solid_shape_sheets[shape_cid] = None
            return None
        xmin, xmax, ymin, ymax, rgba_col = parsed
        rw = max(1.0, xmax - xmin)
        rh = max(1.0, ymax - ymin)
        png_w = max(1, min(16, int(round(rw))))
        png_h = max(1, min(16, int(round(rh))))
        rgba_bytes = bytes(rgba_col) * (png_w * png_h)
        fname = make_unique_filename(f"shape_{shape_cid}")
        (IMG_DIR / fname).write_bytes(encode_png_rgba(png_w, png_h, rgba_bytes))
        url = f"/assets/extracted/images/{fname}"
        assets_manifest["spritesheetsByCid"][str(shape_cid)] = {
            "url": url,
            "width": png_w,
            "height": png_h,
            "sym": sym_map.get(shape_cid, ""),
        }
        info = (xmin, xmax, ymin, ymax, png_w, png_h, rgba_col[3])
        solid_shape_sheets[shape_cid] = info
        return info

    for cid, sym in sorted(all_sym_pairs, key=lambda kv: kv[1]):
        short_name = resolve_clip_short_name(sym)
        if not short_name:
            continue
        if cid not in sprite_parsed:
            continue
        fcount, subs = sprite_parsed[cid]

        display_list = {}  # depth -> {"cid": int, "mat": dict, "name": str|None}
        pending_label = None
        frames = []

        for st, sb in subs:
            if st == 43:
                pending_label = sb.rstrip(b"\x00").decode("utf-8", errors="replace")
            elif st == 28:  # RemoveObject2
                d = struct.unpack_from("<H", sb, 0)[0]
                display_list.pop(d, None)
            elif st == 26:  # PlaceObject2
                flags, depth, ch, mat, name = parse_place_object2(sb)
                if flags & 0x01:
                    entry = display_list.get(depth, {})
                    display_list[depth] = {
                        "cid": ch if (flags & 0x02) else entry.get("cid"),
                        "mat": mat
                        if mat is not None
                        else entry.get("mat", {"a": 1.0, "b": 0.0, "c": 0.0, "d": 1.0, "tx": 0.0, "ty": 0.0}),
                        "name": name if (flags & 0x20) else entry.get("name"),
                    }
                else:
                    display_list[depth] = {
                        "cid": ch,
                        "mat": mat or {"a": 1.0, "b": 0.0, "c": 0.0, "d": 1.0, "tx": 0.0, "ty": 0.0},
                        "name": name,
                    }
            elif st == 1:  # ShowFrame
                ordered = [display_list[d] for d in sorted(display_list.keys())]
                h_rect = None
                h_rect2 = None
                a_rect = None
                layers = []
                sub_clips = []
                has_full_tile_solid_shape = False

                i = 0
                while i < len(ordered):
                    item = ordered[i]
                    ic = item["cid"]
                    imat = item["mat"]
                    if ic == cid_HRECT:
                        # HRect shape is 8x8 -> width=8*a, height=8*d
                        h_rect = [
                            round(imat["tx"], 2),
                            round(imat["ty"], 2),
                            round(8.0 * imat["a"], 2),
                            round(8.0 * imat["d"], 2),
                        ]
                    elif ic == cid_HRECT2:
                        h_rect2 = [
                            round(imat["tx"], 2),
                            round(imat["ty"], 2),
                            round(8.0 * imat["a"], 2),
                            round(8.0 * imat["d"], 2),
                        ]
                    elif ic == cid_ARECT:
                        a_rect = [
                            round(imat["tx"], 2),
                            round(imat["ty"], 2),
                            round(8.0 * imat["a"], 2),
                            round(8.0 * imat["d"], 2),
                        ]
                    elif ic == cid_MASK:
                        # Standalone mask without preceded skin (should be paired below)
                        pass
                    elif ic in sprite_to_bitmap:
                        bmp_cid = sprite_to_bitmap[ic]
                        mask_bounds = None
                        mitem = None
                        if i + 1 < len(ordered):
                            cand = ordered[i + 1]
                            mc = cand["cid"]
                            msym = sym_map.get(mc, "")
                            if (
                                mc not in reserved_cids
                                and mc not in sprite_to_bitmap
                                and not msym.startswith("com.smbc.data.MovieClipInfo_")
                                and not msym.startswith("com.smbc.enemies.")
                            ):
                                mb = get_display_obj_local_bounds(mc, tags_by_cid, sprite_parsed, bounds_cache)
                                if mb and (mb[1] > mb[0]) and (mb[3] > mb[2]):
                                    mask_bounds = mb
                                    mitem = cand

                        if mask_bounds is not None and mitem is not None:
                            lname = item["name"] or "skin"
                            if not lname.lower().startswith("skinmask"):
                                mmat = mitem["mat"]
                                mx0, mx1, my0, my1 = mask_bounds
                                inv_skin = invert_mat(imat)
                                parent_xs = []
                                parent_ys = []
                                uv_corners = []
                                for cx, cy in ((mx0, my0), (mx1, my0), (mx0, my1), (mx1, my1)):
                                    px, py = apply_mat(mmat, cx, cy)
                                    parent_xs.append(px)
                                    parent_ys.append(py)
                                    lx, ly = apply_mat(inv_skin, px, py)
                                    uv_corners.append((lx / BMD_SCALE, ly / BMD_SCALE))
                                xs = [p[0] for p in uv_corners]
                                ys = [p[1] for p in uv_corners]
                                uv_x = round(min(xs))
                                uv_y = round(min(ys))
                                uv_w = max(1, round(max(xs) - min(xs)))
                                uv_h = max(1, round(max(ys) - min(ys)))
                                sx, sy = mat_scale(imat)
                                rot = mat_rotation_deg(imat)
                                layers.append({
                                    "name": lname,
                                    "bmpCid": bmp_cid,
                                    "uv": [uv_x, uv_y, uv_w, uv_h],
                                    "x": round(min(parent_xs), 2),
                                    "y": round(min(parent_ys), 2),
                                    "scaleX": sx,
                                    "scaleY": sy,
                                    "rotation": rot,
                                    "transformOrigin": "bounds",
                                })
                            i += 1  # consume mask item
                        else:
                            # Direct placed bitmap container without mask
                            binfo = assets_manifest["spritesheetsByCid"].get(str(bmp_cid))
                            if binfo:
                                sx, sy = mat_scale(imat)
                                layers.append({
                                    "name": item["name"] or "bmp",
                                    "bmpCid": bmp_cid,
                                    "uv": [0, 0, binfo["width"], binfo["height"]],
                                    "x": round(imat["tx"], 2),
                                    "y": round(imat["ty"], 2),
                                    "scaleX": sx,
                                    "scaleY": sy,
                                    "rotation": mat_rotation_deg(imat),
                                    "transformOrigin": "matrix",
                                })
                    elif ic in sym_map and sym_map[ic].startswith("com.smbc.data.MovieClipInfo_"):
                        child_mc = sym_map[ic][len("com.smbc.data.MovieClipInfo_") :]
                        child_short = child_mc[:-2] if child_mc.endswith("Mc") else child_mc
                        sx, sy = mat_scale(imat)
                        sub_clips.append({
                            "name": item["name"] or child_short,
                            "clip": child_short,
                            "x": round(imat["tx"], 2),
                            "y": round(imat["ty"], 2),
                            "scaleX": sx,
                            "scaleY": sy,
                            "rotation": mat_rotation_deg(imat),
                        })
                    elif ic in tags_by_cid and tags_by_cid[ic][0] in (2, 22, 32, 83):
                        sinfo = ensure_solid_shape_sheet(ic)
                        if sinfo:
                            xmin, xmax, ymin, ymax, png_w, png_h, alpha = sinfo
                            rw = max(1.0, xmax - xmin)
                            rh = max(1.0, ymax - ymin)
                            sx, sy = mat_scale(imat)
                            draw_w = rw * sx
                            draw_h = rh * sy
                            layers.append({
                                "name": item["name"] or "shape",
                                "bmpCid": ic,
                                "uv": [0, 0, png_w, png_h],
                                "x": round(imat["tx"] + xmin * imat["a"] + ymin * imat["c"], 2),
                                "y": round(imat["ty"] + xmin * imat["b"] + ymin * imat["d"], 2),
                                "scaleX": round(draw_w / (png_w * BMD_SCALE), 4),
                                "scaleY": round(draw_h / (png_h * BMD_SCALE), 4),
                                "rotation": mat_rotation_deg(imat),
                                "transformOrigin": "matrix",
                            })
                            if alpha == 255 and draw_w >= 31.5 and draw_h >= 31.5:
                                has_full_tile_solid_shape = True
                    i += 1

                if has_full_tile_solid_shape:
                    layers = [l for l in layers if l.get("name") != "skin"]

                frame_obj = {
                    "frame": len(frames) + 1,
                    "label": pending_label,
                    "layers": layers,
                }
                if sub_clips:
                    frame_obj["subClips"] = sub_clips
                if h_rect:
                    frame_obj["hRect"] = h_rect
                if h_rect2:
                    frame_obj["hRect2"] = h_rect2
                if a_rect:
                    frame_obj["aRect"] = a_rect
                frames.append(frame_obj)
                pending_label = None

        labels = {}
        for f in frames:
            if f["label"]:
                labels[f["label"]] = f["frame"]

        sprites_manifest[short_name] = {
            "symbol": sym,
            "totalFrames": len(frames),
            "labels": labels,
            "frames": frames,
        }

    (OUT_DIR / "assets-manifest.json").write_text(json.dumps(assets_manifest, indent=2), encoding="utf-8")
    (OUT_DIR / "sprites-manifest.json").write_text(json.dumps(sprites_manifest, separators=(",", ":")), encoding="utf-8")
    print(f"Extracted {len(sprites_manifest)} MovieClip sprite manifests (+ {len([v for v in solid_shape_sheets.values() if v])} solid vector shapes).")

    # 3. Extract all DefineSound tags
    sfx_manifest = {}
    rates = [5512, 11025, 22050, 44100]
    sfx_count = 0
    for cid, (t, b) in sorted(tags_by_cid.items()):
        if t != 14:
            continue
        sym = sym_map.get(cid, f"sound_{cid}")
        if "SilenceOverride" in sym:
            continue
        short = sym.split("_", 1)[1] if "_" in sym else sym
        flags = b[2]
        fmt = flags >> 4
        rate = rates[(flags >> 2) & 3]
        bits16 = (flags >> 1) & 1
        stereo = flags & 1
        sample_count = struct.unpack_from("<I", b, 3)[0]
        raw_audio = b[7:]

        if fmt == 1:  # ADPCM
            pcm = decode_swf_adpcm(raw_audio, sample_count, bool(stereo))
            wav = wrap_wav(pcm, rate, 2 if stereo else 1, 16)
            fname = f"{short}.wav"
            (SFX_DIR / fname).write_bytes(wav)
        elif fmt == 2:  # MP3 (skip 2-byte SeekSamples)
            fname = f"{short}.mp3"
            (SFX_DIR / fname).write_bytes(raw_audio[2:])
        elif fmt == 3:  # Uncompressed LE PCM
            wav = wrap_wav(raw_audio, rate, 2 if stereo else 1, 16 if bits16 else 8)
            fname = f"{short}.wav"
            (SFX_DIR / fname).write_bytes(wav)
        else:
            continue

        sfx_manifest[short] = {
            "url": f"/assets/extracted/sfx/{fname}",
            "format": "mp3" if fmt == 2 else "wav",
            "sampleRate": rate,
            "samples": sample_count,
        }
        sfx_count += 1

    # 3b. Extract all DefineBinaryData (Tag 87) chiptune music files
    music_manifest = {}
    used_music_names = set()
    music_count = 0

    def detect_music_format(payload: bytes) -> str | None:
        if len(payload) < 16:
            return None
        if payload.startswith(b"SNES-SPC"):
            return "spc"
        if payload.startswith(b"NESM\x1a"):
            return "nsf"
        if payload.startswith(b"NSFE"):
            return "nsfe"
        if payload.startswith(b"GBS"):
            return "gbs"
        if payload.startswith(b"SAP"):
            return "sap"
        if payload.startswith(b"KSCC") or payload.startswith(b"KSSX"):
            return "kss"
        return None

    for cid, payload in sorted(tags87_by_cid.items()):
        syms = sym_aliases_by_cid.get(cid, [f"music_{cid}"])
        sym = syms[0]
        if sym.startswith("sample.") or payload.startswith(b"<LEVELDA"):
            continue
        fmt = detect_music_format(payload)
        if not fmt:
            continue
        short0 = sym.rsplit(".", 1)[-1] if "." in sym else sym
        clean = re.sub(r"[^A-Za-z0-9._-]", "_", short0)
        fname = f"{clean}.{fmt}"
        idx = 2
        while fname in used_music_names:
            fname = f"{clean}_{idx}.{fmt}"
            idx += 1
        used_music_names.add(fname)
        (MUSIC_DIR / fname).write_bytes(payload)
        for s in syms:
            if s.startswith("sample."):
                continue
            short = s.rsplit(".", 1)[-1] if "." in s else s
            music_manifest[short] = {
                "url": f"/assets/extracted/music/{fname}",
                "format": fmt,
                "symbol": s,
                "bytes": len(payload),
            }
        music_count += 1

    (OUT_DIR / "music-manifest.json").write_text(json.dumps(music_manifest, indent=2), encoding="utf-8")
    print(f"Extracted {music_count} chiptune music binaries (SPC/NSF/NSFE/GBS/SAP/KSS).")

    # 3c. Render all v3.1.21 NSF SFX cues referenced by MusicInfo.as via libgme
    nsf_sfx_count = 0
    music_info_as = ROOT / "src" / "com" / "smbc" / "sound" / "MusicInfo.as"
    render_script = ROOT / "scripts" / "render_nsf_sfx.mjs"
    nsf_class_to_manifest = {
        "BlasterMasterSfxNsf": "GameBlasterMaster_NsfSfx",
        "CastlevaniaNsf": "GameCastlevania_Nsf",
        "Castlevania2Nsf": "GameCastlevania2_Nsf",
        "Castlevania3Nsf": "GameCastlevania3_Nsf",
        "ContraNsf": "GameContra_Nsf",
        "KidIcarusNsf": "GameKidIcarus_Nsf",
        "MegaManNsf": "GameMegaMan_Nsf",
        "MegaMan2Nsf": "GameMegaMan2_Nsf",
        "MegaMan3Nsf": "GameMegaMan3_Nsf",
        "MegaMan4Nsf": "MusicInfo_MegaMan4Nsf",
        "MegaMan5Nsf": "GameMegaMan5_Nsf",
        "MegaMan6Nsf": "GameMegaMan6_Nsf",
        "MetroidNsf": "GameMetroid_Nsf",
        "NinjaGaidenNsf": "GameNinjaGaiden_Nsf",
        "NinjaGaiden2Nsf": "GameNinjaGaiden2_Nsf",
        "NinjaGaiden3Nsf": "MusicInfo_NinjaGaiden3Nsf",
        "SuperCNsf": "GameSuperC_Nsf",
        "SuperMarioBrosVsNsf": "GameSuperMarioBros_NSF",
        "Zelda1Nsf": "GameZelda_Nsf",
    }

    if music_info_as.exists() and render_script.exists() and shutil.which("node"):
        jobs = []
        for line in music_info_as.read_text(encoding="utf-8", errors="replace").splitlines():
            s = line.strip()
            if s.startswith("//"):
                continue
            m = re.match(
                r'public static const SFX_(\w+):Array\s*=\s*addSfx\(\s*\[\s*\[\s*'
                r'(\w+),\s*(\w+),\s*(\d+),\s*([^,]+),\s*(\d+),\s*(\w+),\s*(\d+),\s*(\d+),\s*null\s*\]',
                s,
            )
            if not m:
                continue
            name, cls, _fmt, trk, _vol, _start, _bt, dur, _loop = m.groups()
            manifest_key = nsf_class_to_manifest.get(cls)
            mentry = music_manifest.get(manifest_key) if manifest_key else None
            if not mentry:
                continue
            nsf_disk = ROOT / "public" / mentry["url"].lstrip("/")
            if nsf_disk.exists():
                jobs.append({
                    "name": name,
                    "nsfPath": str(nsf_disk),
                    "track": int(trk),
                    "durationMs": int(dur),
                })

        if jobs:
            with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as tf:
                json.dump(jobs, tf)
                jobs_tmp = Path(tf.name)
            try:
                proc = subprocess.run(
                    ["node", str(render_script), str(jobs_tmp), str(SFX_DIR)],
                    cwd=str(ROOT),
                    capture_output=True,
                    text=True,
                    check=True,
                )
                rendered = json.loads(proc.stdout)
                for name, meta in rendered.items():
                    sfx_manifest[name] = {
                        "url": f"/assets/extracted/sfx/{meta['file']}",
                        "format": "wav",
                        "sampleRate": meta["sampleRate"],
                        "samples": meta["samples"],
                        "source": meta["source"],
                        "track": meta["track"],
                    }
                    nsf_sfx_count += 1
                print(f"Rendered {nsf_sfx_count} v3.1.21 NSF SFX cues via libgme (44100 Hz PCM WAV).")
            finally:
                jobs_tmp.unlink(missing_ok=True)
    else:
        print("Warning: Node or render_nsf_sfx.mjs unavailable; skipping v3.1.21 NSF SFX synthesis.", file=sys.stderr)

    # Fallback ONLY if v3.x.x SFX cues (such as SophiaJumpSnd/Land/Hover) were not produced above
    # AND can be recovered from a 1.2.03 SWF in the same archive or previously saved WAV/MP3s on disk.
    needed_fallback_names = {
        "SophiaHoverSnd",
        "SophiaLandSnd",
        "SophiaJumpSnd",
        "SophiaShootNormalSnd",
    }
    missing_fallbacks = [n for n in needed_fallback_names if n not in sfx_manifest]
    if missing_fallbacks and source_path.suffix.lower() == ".zip":
        with zipfile.ZipFile(source_path) as zf:
            v1_members = sorted(
                [n for n in zf.namelist() if n.lower().endswith(".swf") and "1.2" in n and not n.startswith("__MACOSX")]
            )
            if v1_members:
                swf1 = find_embedded_swf(zf.read(v1_members[0]))
                t1_by_cid, _, sym1 = parse_swf_sections(swf1)
                rates_map = [5512, 11025, 22050, 44100]
                for cid, (t, b) in sorted(t1_by_cid.items()):
                    if t != 14:
                        continue
                    short = sym1.get(cid, "").rsplit(".", 1)[-1]
                    if short in sfx_manifest:
                        continue
                    if not (short in missing_fallbacks or short == "SophiaShootSnd"):
                        continue
                    flags = b[2]
                    fmt = flags >> 4
                    rate = rates_map[(flags >> 2) & 3]
                    bits16 = (flags >> 1) & 1
                    stereo = flags & 1
                    scount = struct.unpack_from("<I", b, 3)[0]
                    raudio = b[7:]
                    if fmt == 1:
                        fname = f"{short}.wav"
                        (SFX_DIR / fname).write_bytes(wrap_wav(decode_swf_adpcm(raudio, scount, bool(stereo)), rate, 2 if stereo else 1, 16))
                        aud_fmt = "wav"
                    elif fmt == 2:
                        fname = f"{short}.mp3"
                        (SFX_DIR / fname).write_bytes(raudio[2:])
                        aud_fmt = "mp3"
                    elif fmt == 3:
                        fname = f"{short}.wav"
                        (SFX_DIR / fname).write_bytes(wrap_wav(raudio, rate, 2 if stereo else 1, 16 if bits16 else 8))
                        aud_fmt = "wav"
                    else:
                        continue
                    sfx_manifest[short] = {
                        "url": f"/assets/extracted/sfx/{fname}",
                        "format": aud_fmt,
                        "sampleRate": rate,
                        "samples": scount,
                        "source": "v1.2.03-fallback",
                    }
                    sfx_count += 1

    (OUT_DIR / "sfx-manifest.json").write_text(json.dumps(sfx_manifest, indent=2), encoding="utf-8")
    total_sfx_count = len(sfx_manifest)
    print(f"Total SFX manifest entries written: {total_sfx_count} ({sfx_count} DefineSound + {nsf_sfx_count} NSF libgme).")

    # 4. Extract & sanitize XML campaign files (preferring SWF Tag 87 embedded XMLs over disk copies)
    swf_xml_by_fname = {}
    for cid, payload in tags87_by_cid.items():
        sym = sym_map.get(cid, "")
        if "LevelData_SmbXmlData" in sym:
            swf_xml_by_fname["levelDataSmb.xml"] = payload.decode("utf-8", errors="replace")
        elif "LevelData_LostLevelsXmlData" in sym:
            swf_xml_by_fname["levelDataLostLevels.xml"] = payload.decode("utf-8", errors="replace")
        elif "LevelData_SpecialXmlData" in sym:
            swf_xml_by_fname["levelDataSpecial.xml"] = payload.decode("utf-8", errors="replace")

    campaigns_index = []
    xml_sources = {}
    for cid, title, fname in REQUIRED_XML_FILES:
        if fname in swf_xml_by_fname:
            raw_text = swf_xml_by_fname[fname]
            xml_sources[cid] = "swf"
        else:
            src_xml = XML_SRC_DIR / fname
            raw_text = src_xml.read_text(encoding="utf-8")
            xml_sources[cid] = "disk"
        sanitized = sanitize_smbc_xml(raw_text)
        root_el = ET.fromstring(sanitized)
        out_xml = CAMP_DIR / fname
        out_xml.write_text(sanitized, encoding="utf-8")

        levels_summary = []
        total_areas = 0
        for lvl_el in root_el.findall("./LEVEL"):
            lid = lvl_el.attrib.get("ID", "")
            time_limit = int(lvl_el.attrib.get("TIME", "400") or "400")
            main_area = lvl_el.attrib.get("MAIN_AREA", "a")
            hw_area = lvl_el.attrib.get("HW_AREA", main_area)
            locked_cp = lvl_el.attrib.get("LOCKED_CP", "false").lower() == "true"

            areas_summary = []
            for ar_el in lvl_el.findall("./AREA"):
                aid = ar_el.attrib.get("ID", "a")
                atype = ar_el.attrib.get("TYPE", "normal")
                music = ar_el.attrib.get("MUSIC", "")
                map_el = ar_el.find("./MAP")
                map_text = (map_el.text or "") if map_el is not None else ""
                rows = [r.rstrip("]").strip() for r in map_text.split("],") if r.strip()]
                width = max((len(r.split(",")) for r in rows), default=0)
                height = len(rows) or 15
                areas_summary.append({
                    "id": aid,
                    "type": atype,
                    "music": music,
                    "width": width,
                    "height": height,
                })

            total_areas += len(areas_summary)
            levels_summary.append({
                "id": lid,
                "time": time_limit,
                "mainArea": main_area,
                "hwArea": hw_area,
                "lockedCp": locked_cp,
                "areas": areas_summary,
            })

        campaigns_index.append({
            "id": cid,
            "title": title,
            "url": f"/assets/extracted/campaigns/{fname}",
            "levelCount": len(levels_summary),
            "areaCount": total_areas,
            "levels": levels_summary,
        })
        print(f"Sanitized & indexed campaign {cid} ({xml_sources[cid]}): {len(levels_summary)} levels, {total_areas} areas.")

    (OUT_DIR / "campaigns-index.json").write_text(json.dumps(campaigns_index, indent=2), encoding="utf-8")

    selected_name = str(extra_meta.get("selectedArchiveMember") or source_path.name)
    detected_version = (
        "3.1.21" if (b"3.1.21" in swf or "3.1.21" in selected_name)
        else ("3.1.2" if (b"3.1.2" in swf or "3.1.2" in selected_name) else "3.1.x")
    )
    skin_counts = {}
    for key in sorted(assets_manifest["bmd"].keys()):
        m = re.match(r"^([A-Za-z]+?)(\d{3})$", key)
        if m:
            grp, num = m.group(1), int(m.group(2))
            skin_counts.setdefault(grp, []).append(num)
    mod_meta = {
        "sourceArchive": source_path.name,
        "selectedArchiveMember": selected_name,
        "unwrapLayers": layer_trail,
        "archiveMembers": extra_meta.get("archiveMembers", []),
        "cheatsText": extra_meta.get("cheatsText"),
        "detectedVersion": detected_version,
        "isModArchive": "mod" in source_path.name.lower(),
        "xmlSources": xml_sources,
        "bmdSkinIndices": skin_counts,
        "sfxCount": total_sfx_count,
        "defineSoundCount": sfx_count,
        "nsfSfxCount": nsf_sfx_count,
        "musicCount": music_count,
        "clipCount": len(sprites_manifest),
    }
    (OUT_DIR / "mod-metadata.json").write_text(json.dumps(mod_meta, indent=2), encoding="utf-8")
    print(f"Asset extraction complete (version={detected_version}, source={source_path.name}).")


if __name__ == "__main__":
    main()
