#!/usr/bin/env python3
"""Extract named console-music blobs from a SWF without executing ActionScript."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import struct
import zlib
from pathlib import Path

MAGIC = {
    b"SNES": "spc",
    b"NESM": "nsf",
    b"NSFE": "nsfe",
    b"GBS\x01": "gbs",
    b"SAP\r": "sap",
    b"KSCC": "kss",
}


def swf_tags(data: bytes):
    if data[:3] == b"CWS":
        data = b"FWS" + data[3:8] + zlib.decompress(data[8:])
    if data[:3] != b"FWS":
        raise ValueError("Expected an FWS or CWS SWF")
    declared = struct.unpack_from("<I", data, 4)[0]
    if declared > len(data):
        raise ValueError(f"Truncated SWF: expected {declared}, got {len(data)}")
    data = data[:declared]
    nbits = data[8] >> 3
    pos = 8 + (5 + 4 * nbits + 7) // 8 + 4
    while pos + 2 <= len(data):
        header = struct.unpack_from("<H", data, pos)[0]
        pos += 2
        code, size = header >> 6, header & 0x3F
        if size == 0x3F:
            size = struct.unpack_from("<I", data, pos)[0]
            pos += 4
        end = pos + size
        if end > len(data):
            raise ValueError(f"Tag {code} overruns SWF")
        yield code, data[pos:end]
        pos = end
        if code == 0:
            break


def read_resources(data: bytes):
    tags = list(swf_tags(data))
    symbols = {}
    for code, body in tags:
        if code != 76:
            continue
        count = struct.unpack_from("<H", body, 0)[0]
        pos = 2
        for _ in range(count):
            character_id = struct.unpack_from("<H", body, pos)[0]
            pos += 2
            end = body.index(b"\0", pos)
            symbols[character_id] = body[pos:end].decode("utf-8", "replace")
            pos = end + 1

    resources = []
    for code, body in tags:
        if code != 87:
            continue
        character_id, _ = struct.unpack_from("<HI", body, 0)
        payload = body[6:]
        extension = next((ext for magic, ext in MAGIC.items() if payload.startswith(magic)), None)
        class_name = symbols.get(character_id)
        if extension and class_name:
            resources.append({
                "characterId": character_id,
                "className": class_name,
                "format": extension,
                "bytes": len(payload),
                "sha256": hashlib.sha256(payload).hexdigest(),
                "payload": payload,
            })
    return resources


def safe_name(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", value).strip("._") or "unnamed"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("swf", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--base-url", default="/assets/extracted/music")
    args = parser.parse_args()

    resources = read_resources(args.swf.read_bytes())
    args.out.mkdir(parents=True, exist_ok=True)
    manifest = []
    for resource in sorted(resources, key=lambda item: item["characterId"]):
        filename = f'{resource["characterId"]}-{safe_name(resource["className"])}.{resource["format"]}'
        path = args.out / filename
        path.write_bytes(resource.pop("payload"))
        resource["file"] = filename
        resource["url"] = f'{args.base_url.rstrip("/")}/{filename}'
        manifest.append(resource)

    (args.out / "manifest.json").write_text(
        json.dumps({"source": str(args.swf), "count": len(manifest), "resources": manifest}, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({
        "source": str(args.swf),
        "extracted": len(manifest),
        "formats": {ext: sum(item["format"] == ext for item in manifest) for ext in sorted({item["format"] for item in manifest})},
        "output": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
