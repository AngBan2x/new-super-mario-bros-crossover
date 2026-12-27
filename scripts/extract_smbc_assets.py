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
import math
import re
import struct
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path

try:
    from .swf_container import iter_embedded_swfs, normalize_swf, parse_swf_definitions
except ImportError:  # Direct execution: python scripts/extract_smbc_assets.py
    from swf_container import iter_embedded_swfs, normalize_swf, parse_swf_definitions

ROOT = Path(__file__).resolve().parent.parent
XML_SRC_DIR = ROOT / "assets" / "documents"
OUT_DIR = ROOT / "public" / "assets" / "extracted"
IMG_DIR = OUT_DIR / "images"
SFX_DIR = OUT_DIR / "sfx"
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


def crop_rgba(rgba: bytes, source_width: int, source_height: int, x: int, y: int, width: int, height: int) -> bytes:
    if x < 0 or y < 0 or x + width > source_width or y + height > source_height:
        raise ValueError("Requested sprite crop is outside the source bitmap")
    stride = source_width * 4
    return b"".join(rgba[(y + row) * stride + x * 4:(y + row) * stride + (x + width) * 4] for row in range(height))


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
            elif st in (26, 70):
                parser = parse_place_object2 if st == 26 else parse_place_object3
                flags, d, ch, mat, _ = parser(sb)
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


def parse_place_object3(sb: bytes):
    """Read the display-list fields needed for bounds from a PlaceObject3 tag."""
    flags = sb[0]
    flags2 = sb[1]
    depth = struct.unpack_from("<H", sb, 2)[0]
    p = 4
    ch = None
    mat = None
    name = None

    if flags & 0x02:
        ch = struct.unpack_from("<H", sb, p)[0]
        p += 2
    if (flags2 & 0x08) or ((flags2 & 0x10) and (flags & 0x02)):
        end = sb.index(0, p)
        p = end + 1
    if flags & 0x04:
        br = BitReader(sb, p)
        mat = br.read_matrix()
        p = br.bitpos >> 3
    if flags & 0x08:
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
        p += 2
    if flags & 0x20:
        end = sb.index(0, p)
        name = sb[p:end].decode("utf-8", errors="replace")
    return flags, depth, ch, mat, name


def placed_character_id(tag_type: int, body: bytes) -> int | None:
    """Return the placed character ID from PlaceObject2/3, if present."""
    if not body or not (body[0] & 0x02):
        return None
    offset = 3 if tag_type == 26 else 4 if tag_type == 70 else None
    if offset is None or len(body) < offset + 2:
        return None
    return struct.unpack_from("<H", body, offset)[0]


def find_embedded_swf(raw: bytes) -> bytes:
    """Locate an embedded FWS/CWS SWF payload inside a .swf, .exe projector, or raw binary."""
    if raw[:3] in (b"FWS", b"CWS"):
        return raw

    # Flash projector EXEs append the SWF near the end of the binary; search backwards for FWS/CWS
    candidates = []
    for sig in (b"FWS\x0e", b"CWS\x0e", b"FWS\x0d", b"CWS\x0d", b"FWS", b"CWS"):
        pos = raw.rfind(sig)
        while pos != -1:
            if pos + 8 <= len(raw):
                version = raw[pos + 3]
                file_len = struct.unpack_from("<I", raw, pos + 4)[0]
                if 6 <= version <= 50 and 1024 <= file_len <= 150_000_000:
                    candidates.append((pos, raw[pos : pos + file_len] if raw[:3] == b"FWS" else raw[pos:]))
                    break
            pos = raw.rfind(sig, 0, pos)
        if candidates:
            break

    if not candidates:
        raise RuntimeError(
            "Could not find an embedded Flash SWF (FWS/CWS) header in the provided file. "
            "Please provide an authentic Super Mario Bros. Crossover .swf, .exe, or .zip archive."
        )

    return candidates[0][1]


def decompress_swf_if_needed(swf: bytes) -> bytes:
    """Normalize FWS/CWS with declared-size and decompression limits."""
    try:
        return normalize_swf(swf)
    except (ValueError, zlib.error) as exc:
        raise RuntimeError(f"Invalid or truncated SWF payload: {exc}") from exc


def load_swf_from_source(source_path: Path) -> bytes:
    if not source_path.exists():
        raise FileNotFoundError(f"Source file not found: {source_path}")

    suffix = source_path.suffix.lower()
    if suffix == ".zip":
        with zipfile.ZipFile(source_path) as zf:
            members = zf.namelist()
            swf_members = [n for n in members if n.lower().endswith(".swf") and not n.startswith("__MACOSX")]
            exe_members = [n for n in members if n.lower().endswith(".exe") and not n.startswith("__MACOSX")]
            target_member = swf_members[0] if swf_members else (exe_members[0] if exe_members else None)
            if not target_member:
                raise RuntimeError(f"No .swf or .exe found inside zip archive: {source_path}")
            print(f"Reading '{target_member}' from archive {source_path}...")
            raw = zf.read(target_member)
    else:
        print(f"Reading Flash data from {source_path}...")
        raw = source_path.read_bytes()

    swf = find_embedded_swf(raw)
    return decompress_swf_if_needed(swf)


def discover_default_source() -> Path | None:
    search_dirs = [ROOT / "original", ROOT / "public", ROOT]
    for d in search_dirs:
        if not d.exists():
            continue
        for ext in ("*.swf", "*.exe", "*.zip"):
            matches = sorted(p for p in d.glob(ext) if not p.name.startswith("."))
            if matches:
                return matches[0]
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


def validate_sprite_manifest(sprites_manifest: dict, assets_manifest: dict) -> list[str]:
    """Validate timeline references and numeric geometry without loading proprietary images."""
    errors = []
    sheets = assets_manifest.get("spritesheetsByCid", {})
    if not isinstance(sheets, dict):
        return ["assets-manifest.spritesheetsByCid must be an object"]

    def finite_number(value):
        return (
            isinstance(value, (int, float))
            and not isinstance(value, bool)
            and math.isfinite(value)
        )

    def valid_rect(value):
        return (
            isinstance(value, list)
            and len(value) == 4
            and all(finite_number(part) for part in value)
            and value[2] >= 0
            and value[3] >= 0
        )

    if not isinstance(sprites_manifest, dict):
        return ["sprites-manifest must be an object"]

    for clip_name, clip in sprites_manifest.items():
        if not isinstance(clip, dict):
            errors.append(f"{clip_name}: clip definition must be an object")
            continue

        total_frames = clip.get("totalFrames")
        frames = clip.get("frames")
        if not isinstance(total_frames, int) or isinstance(total_frames, bool) or total_frames < 1:
            errors.append(f"{clip_name}: totalFrames must be a positive integer")
            continue
        if not isinstance(frames, list) or len(frames) != total_frames:
            errors.append(f"{clip_name}: frames length does not match totalFrames")
            continue

        frame_numbers = [frame.get("frame") if isinstance(frame, dict) else None for frame in frames]
        if frame_numbers != list(range(1, total_frames + 1)):
            errors.append(f"{clip_name}: frame numbers must be sequential from 1 to totalFrames")

        labels = clip.get("labels", {})
        if not isinstance(labels, dict):
            errors.append(f"{clip_name}: labels must be an object")
        else:
            for label, frame_number in labels.items():
                if (
                    not isinstance(frame_number, int)
                    or isinstance(frame_number, bool)
                    or not 1 <= frame_number <= total_frames
                ):
                    errors.append(f"{clip_name}: label {label!r} points outside the clip")

        for frame in frames:
            if not isinstance(frame, dict):
                continue
            frame_number = frame.get("frame", "?")
            for rect_name in ("hRect", "hRect2", "aRect"):
                rect = frame.get(rect_name)
                if rect is not None and not valid_rect(rect):
                    errors.append(f"{clip_name} frame {frame_number}: invalid {rect_name}")

            layers = frame.get("layers", [])
            if not isinstance(layers, list):
                errors.append(f"{clip_name} frame {frame_number}: layers must be an array")
                layers = []
            for layer in layers:
                if not isinstance(layer, dict):
                    errors.append(f"{clip_name} frame {frame_number}: layer must be an object")
                    continue
                cid = layer.get("bmpCid")
                if str(cid) not in sheets:
                    errors.append(f"{clip_name} frame {frame_number}: missing bitmap CID {cid}")
                uv = layer.get("uv")
                if not valid_rect(uv) or (isinstance(uv, list) and (uv[2] <= 0 or uv[3] <= 0)):
                    errors.append(f"{clip_name} frame {frame_number}: invalid UV rectangle")
                for field in ("x", "y", "scaleX", "scaleY", "rotation"):
                    if not finite_number(layer.get(field)):
                        errors.append(f"{clip_name} frame {frame_number}: invalid layer {field}")

            sub_clips = frame.get("subClips", [])
            if not isinstance(sub_clips, list):
                errors.append(f"{clip_name} frame {frame_number}: subClips must be an array")
                sub_clips = []
            for sub_clip in sub_clips:
                if not isinstance(sub_clip, dict):
                    errors.append(f"{clip_name} frame {frame_number}: subClip must be an object")
                    continue
                child_clip = sub_clip.get("clip")
                if child_clip not in sprites_manifest:
                    errors.append(f"{clip_name} frame {frame_number}: missing subClip {child_clip!r}")
                for field in ("x", "y", "scaleX", "scaleY", "rotation"):
                    if not finite_number(sub_clip.get(field)):
                        errors.append(f"{clip_name} frame {frame_number}: invalid subClip {field}")

    # Recursive drawClipFrame calls must not follow a cyclic subClip graph.
    visiting = set()
    visited = set()

    def visit_sub_clips(clip_name, path):
        if clip_name in visiting:
            cycle = " -> ".join(path + [clip_name])
            errors.append(f"cyclic subClip reference: {cycle}")
            return
        if clip_name in visited:
            return
        visiting.add(clip_name)
        clip = sprites_manifest.get(clip_name, {})
        for frame in clip.get("frames", []) if isinstance(clip, dict) else []:
            for sub_clip in frame.get("subClips", []) if isinstance(frame, dict) else []:
                child = sub_clip.get("clip") if isinstance(sub_clip, dict) else None
                if child in sprites_manifest:
                    visit_sub_clips(child, path + [clip_name])
        visiting.remove(clip_name)
        visited.add(clip_name)

    for clip_name in sprites_manifest:
        visit_sub_clips(clip_name, [])

    return errors


def validate_ryu_source_assets(sprites_manifest: dict, assets_manifest: dict, reference: dict) -> list[str]:
    """Ensure extraction preserves every original Ryu sheet and sword-layer transform."""
    errors = []
    bmd = assets_manifest.get("bmd", {})
    expected_sheets = reference.get("skinSheets", [])
    missing_sheets = [name for name in expected_sheets if name not in bmd]
    if len(expected_sheets) != 12 or missing_sheets:
        errors.append(f"Ryu BMD sheets incomplete: missing {missing_sheets or 'expected 12 source sheets'}")

    clip = sprites_manifest.get("Ryu")
    if not isinstance(clip, dict):
        return errors + ["Ryu MovieClipInfo timeline is missing"]

    frames = clip.get("frames", [])
    labels = clip.get("labels", {})
    for pose, pose_frames in reference.get("poses", {}).items():
        for expected in pose_frames:
            frame_number = expected.get("swfFrame")
            label = expected.get("label")
            if labels.get(label) != frame_number or not isinstance(frame_number, int) or not 1 <= frame_number <= len(frames):
                errors.append(f"Ryu {pose} frame {label}: source label/frame mismatch")
                continue
            frame = frames[frame_number - 1]
            if frame.get("label") != label:
                errors.append(f"Ryu frame {frame_number}: expected label {label!r}, got {frame.get('label')!r}")
            layers = {layer.get("name"): layer for layer in frame.get("layers", [])}
            for layer_name in ("swordStg", "swordWaveStg"):
                expected_layer = expected.get(layer_name)
                actual = layers.get(layer_name)
                if not isinstance(expected_layer, list) or len(expected_layer) != 6:
                    errors.append(f"Ryu {label}: invalid reference geometry for {layer_name}")
                    continue
                if not isinstance(actual, dict):
                    errors.append(f"Ryu {label}: missing extracted layer {layer_name}")
                    continue
                expected_values = {"uv": expected_layer[:4], "x": expected_layer[4], "y": expected_layer[5], "scaleX": 1, "scaleY": 1, "rotation": 0}
                for field, value in expected_values.items():
                    actual_value = actual.get(field)
                    matches = actual_value == value if field == "uv" else isinstance(actual_value, (int, float)) and math.isclose(actual_value, value, abs_tol=0.01)
                    if not matches:
                        errors.append(f"Ryu {label} {layer_name}.{field}: expected {value}, got {actual_value}")
    return errors

def check_extracted_assets() -> bool:
    required_files = [
        OUT_DIR / "assets-manifest.json",
        OUT_DIR / "sprites-manifest.json",
        OUT_DIR / "sfx-manifest.json",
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
    except Exception as exc:
        print(f"Failed to parse extracted JSON manifests: {exc}")
        return False

    has_core_bmd = isinstance(am.get("bmd"), dict) and "Mario000" in am["bmd"] and "Map000" in am["bmd"]
    has_clips = isinstance(sm, dict) and len(sm) >= 100
    ryu_reference_path = ROOT / "docs" / "data" / "ryu-sword-frame-manifest.json"
    if not ryu_reference_path.is_file():
        print(f"Missing committed Ryu source reference: {ryu_reference_path.relative_to(ROOT)}")
        return False
    try:
        ryu_reference = json.loads(ryu_reference_path.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"Failed to parse Ryu source reference: {exc}")
        return False
    ryu_errors = validate_ryu_source_assets(sm, am, ryu_reference)
    if ryu_errors:
        print(f"Ryu source asset integrity failed ({len(ryu_errors)} issues): {ryu_errors[:12]}")
        return False
    missing_ryu_images = [
        name for name in ryu_reference.get("skinSheets", [])
        if not isinstance(am.get("bmd", {}).get(name), str)
        or not (ROOT / "public" / am["bmd"][name].lstrip("/")).is_file()
    ]
    if missing_ryu_images:
        print(f"Missing extracted Ryu PNG files: {missing_ryu_images}")
        return False
    has_campaigns = isinstance(ci, list) and len(ci) >= 3
    has_sfx = isinstance(sfx, dict) and len(sfx) >= 1
    required_direct_clips = [
        "HammerBro", "Lakitu", "BulletBill", "Bloopa",
        "Sophia", "SophiaBase", "SophiaFrontWheel", "SophiaBackWheel",
        "SophiaBullet", "SophiaExplosion", "SophiaPickup", "SophiaHoverBar",
    ]
    missing_direct = [name for name in required_direct_clips if name not in sm or not sm[name].get("frames")]
    required_clip_labels = {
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
    if len(sm.get("SophiaHoverBar", {}).get("frames", [])) < 9:
        missing_direct.append("SophiaHoverBar (expected 9 hover-meter frames)")
    if not (has_core_bmd and has_clips and has_campaigns and has_sfx) or missing_direct:
        print(f"Extracted SMBC manifests failed structural validation. Missing clips: {missing_direct}")
        return False

    timeline_errors = validate_sprite_manifest(sm, am)
    if timeline_errors:
        print(
            f"Extracted sprite timeline integrity failed ({len(timeline_errors)} issues): "
            f"{timeline_errors[:10]}"
        )
        return False

    logo_url = am.get("logo", "")
    if not logo_url or not (ROOT / "public" / logo_url.lstrip("/")).exists():
        print("Extracted SMBC assets missing ExplodingRabbitLogo image.")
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
        f"{len(sm)} clips, {len(sfx)} sounds, {len(ci)} campaigns."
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
    args = parser.parse_args()

    if args.check:
        sys.exit(0 if check_extracted_assets() else 1)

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
    CAMP_DIR.mkdir(parents=True, exist_ok=True)

    source_swf = load_swf_from_source(source_path)

    # The 3.1.21 loader wraps the real resource movie in nested
    # DefineBinaryData payloads. Validate each layer independently; never
    # merge character IDs from unrelated loader/resource movies.
    valid_layers = []
    layer_failures = []
    for layer_index, layer_swf in enumerate(iter_embedded_swfs(source_swf)):
        try:
            layer_tags, layer_symbols = parse_swf_definitions(layer_swf)
            validate_smbc_swf(layer_tags, layer_symbols)
        except (RuntimeError, ValueError) as exc:
            layer_failures.append(f"layer {layer_index}: {exc}")
            continue

        symbols = set(layer_symbols.values())
        score = (
            sum(name.startswith("com.smbc.data.MovieClipInfo_") for name in symbols),
            sum(name.startswith("com.smbc.graphics.BmdInfo_") for name in symbols),
            sum(tag_type == 36 for tag_type, _ in layer_tags.values()),
            sum(tag_type == 14 for tag_type, _ in layer_tags.values()),
        )
        valid_layers.append((score, layer_tags, layer_symbols, layer_index))

    if not valid_layers:
        details = "\n".join(layer_failures)
        raise RuntimeError(
            "No nested SWF layer passed Super Mario Bros. Crossover validation.\n"
            f"{details}"
        )

    _, tags_by_cid, sym_map, selected_layer = max(
        valid_layers, key=lambda candidate: candidate[0]
    )
    print(
        "Validated authentic Super Mario Bros. Crossover SWF payload "
        f"(nested layer {selected_layer})."
    )

    # Map sprite children back to symbols so unnamed bitmaps get clean descriptive names
    sprite_to_bitmap = {}
    bitmap_to_sprites = {}
    sprite_parsed = {}
    for cid, (t, b) in tags_by_cid.items():
        if t == 39:
            _, fc, subs = parse_sprite(b)
            sprite_parsed[cid] = (fc, subs)
            for st, sb in subs:
                ch = placed_character_id(st, sb)
                if ch is not None and ch in tags_by_cid and tags_by_cid[ch][0] == 36:
                    sprite_to_bitmap[cid] = ch
                    bitmap_to_sprites.setdefault(ch, []).append(cid)

    # Reverse symbol map for MovieClip/Background references
    parent_of_sprite = {}
    for cid, (_, subs) in sprite_parsed.items():
        for st, sb in subs:
            ch = placed_character_id(st, sb)
            if ch in tags_by_cid and tags_by_cid[ch][0] == 39:
                parent_of_sprite.setdefault(ch, []).append(cid)

    # Discover ExplodingRabbitLogo bitmap CID(s) from its DefineSprite -> DefineShape chain
    logo_bmp_cids = set()
    for cid, sym in sym_map.items():
        if sym == "com.smbc.graphics.ExplodingRabbitLogo" and cid in sprite_parsed:
            _, subs = sprite_parsed[cid]
            for st, sb in subs:
                ch = placed_character_id(st, sb)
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
        "titleLogo": "",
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
        sym = sym_map.get(cid, "")

        if sym.startswith("com.smbc.graphics.BmdInfo_"):
            short = sym[len("com.smbc.graphics.BmdInfo_") :]
            fname = make_unique_filename(f"bmd_{short}")
            assets_manifest["bmd"][short] = f"/assets/extracted/images/{fname}"
        elif sym.startswith("com.smbc.graphics.BackgroundInfo_"):
            short = sym[len("com.smbc.graphics.BackgroundInfo_") :]
            fname = make_unique_filename(short)
            assets_manifest["backgrounds"][short] = f"/assets/extracted/images/{fname}"
        elif sym == "com.smbc.graphics.Palette_GbPalettesClass":
            fname = make_unique_filename("gb_palettes")
            assets_manifest["gbPalette"] = f"/assets/extracted/images/{fname}"
        elif cid in logo_bmp_cids:
            fname = make_unique_filename("exploding_rabbit_logo")
            assets_manifest["logo"] = f"/assets/extracted/images/{fname}"
            assets_manifest["allImages"]["com.smbc.graphics.ExplodingRabbitLogo"] = f"/assets/extracted/images/{fname}"
        else:
            # Check if embedded via skin sprite for a Background or Character group
            parent_sprites = bitmap_to_sprites.get(cid, [])
            bg_names = []
            for ps in parent_sprites:
                ps_sym = sym_map.get(ps, "")
                if ps_sym.startswith("com.smbc.graphics.BackgroundInfo_"):
                    bg_names.append(ps_sym[len("com.smbc.graphics.BackgroundInfo_") :])
                elif ps_sym.startswith("com.smbc.data.MovieClipInfo_bg_") or ps_sym.startswith("com.smbc.data.MovieClipInfo_fg_"):
                    bg_names.append(ps_sym[len("com.smbc.data.MovieClipInfo_") :])
                for gp in parent_of_sprite.get(ps, []):
                    gp_sym = sym_map.get(gp, "")
                    if gp_sym.startswith("com.smbc.graphics.BackgroundInfo_"):
                        bg_names.append(gp_sym[len("com.smbc.graphics.BackgroundInfo_") :])
                    elif gp_sym.startswith("com.smbc.data.MovieClipInfo_bg_") or gp_sym.startswith("com.smbc.data.MovieClipInfo_fg_"):
                        bg_names.append(gp_sym[len("com.smbc.data.MovieClipInfo_") :])

            if bg_names:
                fname = make_unique_filename(bg_names[0])
                for bn in set(bg_names):
                    assets_manifest["backgrounds"][bn] = f"/assets/extracted/images/{fname}"
            else:
                fname = make_unique_filename(f"embedded_{cid}")

        (IMG_DIR / fname).write_bytes(png_bytes)
        # TitleBmp is a cropped region of bitmap CID 127, not the whole atlas.
        if cid == 127 and w >= 451 and h >= 132:
            title_logo = encode_png_rgba(204, 125, crop_rgba(rgba, w, h, 247, 7, 204, 125))
            title_logo_name = make_unique_filename("title_logo")
            (IMG_DIR / title_logo_name).write_bytes(title_logo)
            assets_manifest["titleLogo"] = f"/assets/extracted/images/{title_logo_name}"
        url = f"/assets/extracted/images/{fname}"
        assets_manifest["spritesheetsByCid"][str(cid)] = {"url": url, "width": w, "height": h, "sym": sym}
        if sym:
            assets_manifest["allImages"][sym] = url
        img_count += 1

    # Also resolve any BackgroundInfo_* DefineSprites whose bitmap didn't have direct sym match
    for cid, sym in sym_map.items():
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
                            ch = placed_character_id(st, sb)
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

    for cid, sym in sorted(sym_map.items(), key=lambda kv: kv[1]):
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
                if (flags & 0x01) and not (flags & 0x02):
                    # Move existing at depth
                    entry = display_list.get(depth)
                    if entry:
                        if mat is not None:
                            entry["mat"] = mat
                        if name is not None:
                            entry["name"] = name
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
                                "name": item["name"] or "skin",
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
                    i += 1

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

    ryu_reference_path = ROOT / "docs" / "data" / "ryu-sword-frame-manifest.json"
    ryu_reference = json.loads(ryu_reference_path.read_text(encoding="utf-8"))
    ryu_errors = validate_ryu_source_assets(sprites_manifest, assets_manifest, ryu_reference)
    if ryu_errors:
        raise RuntimeError(f"Ryu source asset extraction failed ({len(ryu_errors)} issues): {ryu_errors[:12]}")

    (OUT_DIR / "sprites-manifest.json").write_text(json.dumps(sprites_manifest, separators=(",", ":")), encoding="utf-8")
    print(f"Extracted {len(sprites_manifest)} MovieClip sprite manifests, including 12 verified Ryu skin sheets.")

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

    # Preserve separately recovered Sophia cues from the 1.2.03 archive.
    # They are not embedded in the 3.1.21 source SWF, but their files are
    # versioned alongside the extractor so a fresh extraction won't drop them.
    recovered_sophia_sfx = {
        "SophiaHoverSnd": ("SophiaHoverSnd.mp3", "mp3", 22050, 28665),
        "SophiaLandSnd": ("SophiaLandSnd.wav", "wav", 22050, 1094),
        "SophiaJumpSnd": ("SophiaJumpSnd.wav", "wav", 22050, 4320),
        "SophiaGetPickupSnd": ("SophiaGetPickupSnd.mp3", "mp3", 22050, 13185),
        "SophiaKillEnemySnd": ("SophiaKillEnemySnd.mp3", "mp3", 22050, 12777),
        "SophiaOpenSnd": ("SophiaOpenSnd.mp3", "mp3", 22050, 5060),
        "SophiaBulletExplodeSnd": ("SophiaBulletExplodeSnd.mp3", "mp3", 22050, 4728),
        "SophiaMissileSnd": ("SophiaMissileSnd.mp3", "mp3", 22050, 21367),
        "SophiaShootSnd": ("SophiaShootSnd.mp3", "mp3", 22050, 5832),
        "SophiaDieSnd": ("SophiaDieSnd.mp3", "mp3", 22050, 32351),
        "SophiaHitEnemySnd": ("SophiaHitEnemySnd.mp3", "mp3", 22050, 5060),
    }
    for name, (filename, audio_format, sample_rate, samples) in recovered_sophia_sfx.items():
        if (SFX_DIR / filename).is_file():
            sfx_manifest[name] = {
                "url": f"/assets/extracted/sfx/{filename}",
                "format": audio_format,
                "sampleRate": sample_rate,
                "samples": samples,
            }

    (OUT_DIR / "sfx-manifest.json").write_text(json.dumps(sfx_manifest, indent=2), encoding="utf-8")
    print(f"Extracted {sfx_count} SFX audio clips.")

    # 4. Copy & sanitize XML campaign files + build campaign index
    campaigns_index = []
    for cid, title, fname in REQUIRED_XML_FILES:
        src_xml = XML_SRC_DIR / fname
        raw_text = src_xml.read_text(encoding="utf-8")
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
        print(f"Sanitized & indexed campaign {cid}: {len(levels_summary)} levels, {total_areas} areas.")

    (OUT_DIR / "campaigns-index.json").write_text(json.dumps(campaigns_index, indent=2), encoding="utf-8")
    print("Asset extraction complete.")


if __name__ == "__main__":
    main()
