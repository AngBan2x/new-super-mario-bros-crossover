from __future__ import annotations

import contextlib
import hashlib
import io
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts.extract_swf_music import main, read_resources


def tag(code: int, body: bytes) -> bytes:
    if len(body) < 63:
        return struct.pack("<H", (code << 6) | len(body)) + body
    return struct.pack("<HI", (code << 6) | 63, len(body)) + body


def sample_swf() -> bytes:
    payload = b"NESM\x1a" + bytes(range(16))
    symbol = struct.pack("<HH", 1, 7) + b"com.example.Music\0"
    binary = struct.pack("<HI", 7, 0) + payload
    tags = tag(76, symbol) + tag(87, binary) + tag(0, b"")
    header_size = 14
    file_size = header_size + len(tags)
    return b"FWS" + bytes([14]) + struct.pack("<I", file_size) + b"\x08\x00" + struct.pack("<HH", 24 * 256, 1) + tags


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
                "extract_swf_music.py",
                str(swf),
                "--out",
                str(output),
            ]), contextlib.redirect_stdout(stdout):
                main()

            manifest = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["count"], 1)
            entry = manifest["resources"][0]
            self.assertEqual(entry["url"], "/assets/extracted/music/7-com.example.Music.nsf")
            data = (output / entry["file"]).read_bytes()
            self.assertEqual(entry["sha256"], hashlib.sha256(data).hexdigest())
            self.assertEqual(json.loads(stdout.getvalue())["extracted"], 1)


if __name__ == "__main__":
    unittest.main()
