from __future__ import annotations

import contextlib
import hashlib
import io
import json
import lzma
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts.extract_swf_music import main, read_resources, write_extraction


def tag(code: int, body: bytes) -> bytes:
    if len(body) < 63:
        return struct.pack("<H", (code << 6) | len(body)) + body
    return struct.pack("<HI", (code << 6) | 63, len(body)) + body


def make_swf(tags: bytes) -> bytes:
    header = (
        b"FWS" + bytes([14]) + b"\0\0\0\0" + b"\x08\0"
        + struct.pack("<HH", 24 * 256, 1)
    )
    movie = header + tags
    return movie[:4] + struct.pack("<I", len(movie)) + movie[8:]


def music_resource(character_id: int = 7, class_name: bytes = b"com.example.Music") -> bytes:
    payload = b"NESM\x1a" + bytes(range(16))
    symbol = struct.pack("<HH", 1, character_id) + class_name + b"\0"
    binary = struct.pack("<HI", character_id, 0) + payload
    return tag(76, symbol) + tag(87, binary) + tag(0, b"")


def sample_swf() -> bytes:
    return make_swf(music_resource())


def nested_direct_swf() -> bytes:
    inner = make_swf(music_resource(9, b"com.example.NestedMusic"))
    return make_swf(
        tag(87, struct.pack("<HI", 2, 0) + inner) + tag(0, b"")
    )


def nested_matryoshka_swf() -> bytes:
    inner = make_swf(music_resource(11, b"com.example.LzmaMusic"))
    packed = lzma.compress(inner, format=lzma.FORMAT_ALONE)
    packed = packed[:5] + struct.pack("<Q", len(inner)) + packed[13:]
    symbol = (
        struct.pack("<HH", 1, 2)
        + b"MatryoshkaContent_byteArrayAsset"
        + b"\0"
    )
    middle = make_swf(
        tag(76, symbol)
        + tag(87, struct.pack("<HI", 2, 0) + packed)
        + tag(0, b"")
    )
    return make_swf(
        tag(87, struct.pack("<HI", 3, 0) + middle) + tag(0, b"")
    )


class ExtractSwfMusicTests(unittest.TestCase):
    def test_reads_symbol_class_and_binary_data_by_character_id(self):
        resources = read_resources(sample_swf())
        self.assertEqual(len(resources), 1)
        resource = resources[0]
        self.assertEqual(resource["characterId"], 7)
        self.assertEqual(resource["className"], "com.example.Music")
        self.assertEqual(resource["format"], "nsf")
        self.assertEqual(resource["payload"], b"NESM\x1a" + bytes(range(16)))

    def test_extracts_file_and_manifest_with_public_url(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            swf = root / "sample.swf"
            output = root / "music"
            swf.write_bytes(sample_swf())
            stdout = io.StringIO()
            with patch.object(sys, "argv", [
                "extract_swf_music.py", str(swf), "--out", str(output),
            ]), contextlib.redirect_stdout(stdout):
                main()

            manifest = json.loads(
                (output / "manifest.json").read_text(encoding="utf-8")
            )
            self.assertEqual(manifest["count"], 1)
            entry = manifest["resources"][0]
            self.assertEqual(
                entry["url"],
                "/assets/extracted/music/7-com.example.Music.nsf",
            )
            data = (output / entry["file"]).read_bytes()
            self.assertEqual(entry["sha256"], hashlib.sha256(data).hexdigest())
            self.assertEqual(json.loads(stdout.getvalue())["extracted"], 1)

    def test_extracts_music_from_direct_nested_swf(self):
        resources = read_resources(nested_direct_swf())
        self.assertEqual([item["className"] for item in resources], [
            "com.example.NestedMusic",
        ])

    def test_extracts_music_from_lzma_matryoshka_nested_swf(self):
        resources = read_resources(nested_matryoshka_swf())
        self.assertEqual([item["className"] for item in resources], [
            "com.example.LzmaMusic",
        ])

    def test_refuses_empty_manifest_without_touching_existing_output(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "music"
            output.mkdir()
            sentinel = output / "keep.txt"
            sentinel.write_text("preserve", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "empty music manifest"):
                write_extraction([], output, Path("sample.swf"), "/music")
            self.assertEqual(sentinel.read_text(encoding="utf-8"), "preserve")
            self.assertFalse((output / "manifest.json").exists())

    def test_rejects_conflicting_symbol_class_across_nested_layers(self):
        outer_payload = b"NESM\x1a" + bytes(range(16))
        outer_symbol = struct.pack("<HH", 1, 7) + b"com.example.Music\0"
        outer_binary = struct.pack("<HI", 7, 0) + outer_payload
        inner_payload = b"NESM\x1a" + b"different payload"
        inner_symbol = struct.pack("<HH", 1, 9) + b"com.example.Music\0"
        inner = make_swf(
            tag(76, inner_symbol)
            + tag(87, struct.pack("<HI", 9, 0) + inner_payload)
            + tag(0, b"")
        )
        wrapped = make_swf(
            tag(76, outer_symbol)
            + tag(87, outer_binary)
            + tag(87, struct.pack("<HI", 3, 0) + inner)
            + tag(0, b"")
        )
        with self.assertRaisesRegex(ValueError, "Conflicting music resources"):
            read_resources(wrapped)


if __name__ == "__main__":
    unittest.main()
