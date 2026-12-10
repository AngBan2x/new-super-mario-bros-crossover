"""Bounded SWF container traversal for original SMBC Flash assets.

Supports FWS/CWS movies and DefineBinaryData payloads containing nested SWFs,
including the LZMA-alone Matryoshka payload used by the 3.1.21 loader.
"""
from __future__ import annotations

import hashlib
import lzma
import struct
import zlib
from collections.abc import Iterator

MAX_SWF_SIZE = 256 * 1024 * 1024
LZMA_MEMORY_LIMIT = 512 * 1024 * 1024
DEFINITION_TAGS = {2, 14, 22, 32, 36, 39, 83}
SYMBOL_CLASS_TAG = 76
DEFINE_BINARY_DATA_TAG = 87


def normalize_swf(data: bytes) -> bytes:
    """Return an FWS movie, validating signature, declared size and CWS data."""
    if len(data) < 9:
        raise ValueError("Truncated SWF header")
    signature = data[:3]
    if signature not in (b"FWS", b"CWS"):
        raise ValueError(f"Expected FWS or CWS SWF, got {signature!r}")

    declared_size = struct.unpack_from("<I", data, 4)[0]
    if not 9 <= declared_size <= MAX_SWF_SIZE:
        raise ValueError(f"Invalid or oversized SWF declared length: {declared_size}")

    if signature == b"FWS":
        if len(data) < declared_size:
            raise ValueError(
                f"Truncated SWF: expected {declared_size} bytes, got {len(data)}"
            )
        return data[:declared_size]

    decompressor = zlib.decompressobj()
    body = decompressor.decompress(data[8:], declared_size - 8 + 1)
    if len(body) > declared_size - 8 or decompressor.unconsumed_tail:
        raise ValueError("CWS decompressed body exceeds declared SWF length")
    body += decompressor.flush()
    if not decompressor.eof:
        raise ValueError("Truncated CWS compressed stream")
    if len(body) != declared_size - 8:
        raise ValueError(
            f"CWS length mismatch: expected {declared_size - 8} body bytes, "
            f"got {len(body)}"
        )
    return b"FWS" + data[3:8] + body


def iter_swf_tags(data: bytes) -> Iterator[tuple[int, bytes]]:
    """Yield SWF (tag code, body) pairs after validating the movie header."""
    swf = normalize_swf(data)
    nbits = swf[8] >> 3
    rect_size = (5 + 4 * nbits + 7) // 8
    pos = 8 + rect_size + 4  # RECT, frame rate and frame count
    if pos > len(swf):
        raise ValueError("Truncated SWF frame header")

    while pos < len(swf):
        if pos + 2 > len(swf):
            raise ValueError("Truncated SWF tag header")
        record = struct.unpack_from("<H", swf, pos)[0]
        pos += 2
        code, size = record >> 6, record & 0x3F
        if size == 0x3F:
            if pos + 4 > len(swf):
                raise ValueError("Truncated SWF long tag header")
            size = struct.unpack_from("<I", swf, pos)[0]
            pos += 4
        end = pos + size
        if end > len(swf):
            raise ValueError(f"SWF tag {code} overruns the movie")
        yield code, swf[pos:end]
        pos = end
        if code == 0:
            break


def decode_embedded_swf(payload: bytes) -> bytes | None:
    """Decode direct SWF payloads or the LZMA-alone Matryoshka wrapper."""
    if payload.startswith((b"FWS", b"CWS")):
        try:
            return normalize_swf(payload)
        except (ValueError, zlib.error):
            return None
    if len(payload) < 13 or payload[0] > 224:
        return None

    expected_size = struct.unpack_from("<Q", payload, 5)[0]
    if not 9 <= expected_size <= MAX_SWF_SIZE:
        return None

    try:
        decoder = lzma.LZMADecompressor(
            format=lzma.FORMAT_ALONE,
            memlimit=LZMA_MEMORY_LIMIT,
        )
        decoded = decoder.decompress(payload, max_length=expected_size + 1)
    except (lzma.LZMAError, EOFError, MemoryError):
        return None

    if not decoder.eof or len(decoded) != expected_size:
        return None
    if not decoded.startswith((b"FWS", b"CWS")):
        return None
    try:
        return normalize_swf(decoded)
    except (ValueError, zlib.error):
        return None


def iter_embedded_swfs(root_swf: bytes) -> Iterator[bytes]:
    """Walk nested DefineBinaryData movies once, preserving outer-to-inner order."""
    pending = [normalize_swf(root_swf)]
    visited: set[bytes] = set()

    while pending:
        swf = pending.pop(0)
        digest = hashlib.sha256(swf).digest()
        if digest in visited:
            continue
        visited.add(digest)
        yield swf

        tags = list(iter_swf_tags(swf))
        symbols: dict[int, str] = {}
        for code, body in tags:
            if code != SYMBOL_CLASS_TAG or len(body) < 2:
                continue
            count = struct.unpack_from("<H", body, 0)[0]
            pos = 2
            for _ in range(count):
                if pos + 2 > len(body):
                    raise ValueError("Truncated SymbolClass character ID")
                character_id = struct.unpack_from("<H", body, pos)[0]
                pos += 2
                end = body.find(bytes((0,)), pos)
                if end < 0:
                    raise ValueError("Unterminated SymbolClass name")
                symbols[character_id] = body[pos:end].decode("utf-8", "replace")
                pos = end + 1

        for code, body in tags:
            if code != DEFINE_BINARY_DATA_TAG or len(body) < 6:
                continue
            character_id = struct.unpack_from("<H", body, 0)[0]
            payload = body[6:]
            # Avoid trying LZMA on arbitrary binary assets. The original 3.1.21
            # Matryoshka class is the known LZMA wrapper; direct FWS/CWS payloads
            # are recognized independently of their symbol name.
            is_direct_swf = payload.startswith((b"FWS", b"CWS"))
            is_matryoshka = "MatryoshkaContent" in symbols.get(character_id, "")
            if not is_direct_swf and not is_matryoshka:
                continue
            embedded = decode_embedded_swf(payload)
            if embedded is not None and hashlib.sha256(embedded).digest() not in visited:
                pending.append(embedded)


def parse_swf_definitions(swf: bytes) -> tuple[dict[int, tuple[int, bytes]], dict[int, str]]:
    """Parse the definition tags and SymbolClass map from one movie layer."""
    tags_by_cid: dict[int, tuple[int, bytes]] = {}
    symbols: dict[int, str] = {}

    for code, body in iter_swf_tags(swf):
        if code in DEFINITION_TAGS:
            if len(body) < 2:
                raise ValueError(f"Truncated SWF definition tag {code}")
            character_id = struct.unpack_from("<H", body, 0)[0]
            tags_by_cid[character_id] = (code, body)
        elif code == SYMBOL_CLASS_TAG:
            if len(body) < 2:
                raise ValueError("Truncated SymbolClass tag")
            count = struct.unpack_from("<H", body, 0)[0]
            pos = 2
            for _ in range(count):
                if pos + 2 > len(body):
                    raise ValueError("Truncated SymbolClass character ID")
                character_id = struct.unpack_from("<H", body, pos)[0]
                pos += 2
                end = body.find(bytes((0,)), pos)
                if end < 0:
                    raise ValueError("Unterminated SymbolClass name")
                symbols[character_id] = body[pos:end].decode("utf-8", "replace")
                pos = end + 1

    return tags_by_cid, symbols
