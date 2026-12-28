from __future__ import annotations

import lzma
import struct
import unittest
import zlib

from scripts.swf_container import (
    decode_embedded_swf,
    iter_embedded_swfs,
    iter_swf_tags,
    normalize_swf,
    parse_swf_definitions,
)


def tag(code: int, body: bytes) -> bytes:
    if len(body) < 63:
        return struct.pack("<H", (code << 6) | len(body)) + body
    return struct.pack("<HI", (code << 6) | 63, len(body)) + body


def make_swf(tags: bytes, *, compressed: bool = False) -> bytes:
    # RECT with Nbits=1, followed by frame rate and frame count.
    header = b"FWS" + bytes([14]) + b"\0\0\0\0" + b"\x08\0" + struct.pack("<HH", 24 * 256, 1)
    movie = header + tags
    movie = movie[:4] + struct.pack("<I", len(movie)) + movie[8:]
    if not compressed:
        return movie
    return b"CWS" + movie[3:8] + zlib.compress(movie[8:])


def define_binary_data(character_id: int, payload: bytes) -> bytes:
    return struct.pack("<HI", character_id, 0) + payload


class SwfContainerTests(unittest.TestCase):
    def test_normalizes_cws_and_iterates_tags(self):
        expected = make_swf(tag(0, b""))
        compressed = make_swf(tag(0, b""), compressed=True)
        self.assertEqual(normalize_swf(compressed), expected)
        self.assertEqual(list(iter_swf_tags(compressed)), [(0, b"")])

    def test_walks_direct_nested_swf_in_define_binary_data(self):
        inner = make_swf(tag(0, b""))
        outer = make_swf(tag(87, define_binary_data(12, inner)) + tag(0, b""))
        layers = list(iter_embedded_swfs(outer))
        self.assertEqual(layers, [outer, inner])

    def test_walks_lzma_matryoshka_nested_swf(self):
        innermost = make_swf(tag(0, b""))
        packed = lzma.compress(innermost, format=lzma.FORMAT_ALONE)
        packed = packed[:5] + struct.pack("<Q", len(innermost)) + packed[13:]
        middle_symbol = struct.pack("<HH", 1, 2) + b"MatryoshkaContent_byteArrayAsset" + bytes((0,))
        middle = make_swf(tag(76, middle_symbol) + tag(87, define_binary_data(2, packed)) + tag(0, b""))
        outer = make_swf(tag(87, define_binary_data(1, middle)) + tag(0, b""))

        layers = list(iter_embedded_swfs(outer))
        self.assertEqual(layers, [outer, middle, innermost])
        self.assertEqual(decode_embedded_swf(packed), innermost)

    def test_parses_symbol_class_and_definition_tags(self):
        symbol = struct.pack("<HH", 1, 7) + b"com.smbc.data.HRect\0"
        shape = struct.pack("<H", 7) + b"shape-data"
        movie = make_swf(tag(76, symbol) + tag(2, shape) + tag(0, b""))
        definitions, symbols = parse_swf_definitions(movie)
        self.assertEqual(definitions[7], (2, shape))
        self.assertEqual(symbols[7], "com.smbc.data.HRect")

    def test_rejects_truncated_movie_and_ignores_invalid_embedded_payload(self):
        with self.assertRaisesRegex(ValueError, "Invalid or oversized SWF"):
            normalize_swf(b"FWS\x0e\xff\xff\xff\x7f\x08\0")
        self.assertIsNone(decode_embedded_swf(b"not-a-swf-or-lzma-payload"))

    def test_ignores_invalid_direct_swf_payload(self):
        self.assertIsNone(decode_embedded_swf(b"FWS\x0e\x10\0\0\0"))

    def test_rejects_truncated_long_tag(self):
        movie = make_swf(struct.pack("<H", (87 << 6) | 63) + b"\x10\0")
        with self.assertRaisesRegex(ValueError, "long tag"):
            list(iter_swf_tags(movie))


if __name__ == "__main__":
    unittest.main()
