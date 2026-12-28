#!/usr/bin/env python3
"""Statically extract an embedded SWF and its tag payloads from a Windows projector.

This tool never executes the input. It locates a structurally valid FWS/CWS/ZWS
stream, checks the declared SWF length, then writes the SWF and raw tag payloads.
It intentionally does not decode or convert proprietary assets.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import struct
from pathlib import Path

SIGNATURES = (b"FWS", b"CWS", b"ZWS")


def find_swf(data: bytes) -> tuple[int, bytes]:
    candidates = []
    for sig in SIGNATURES:
        pos = 0
        while True:
            pos = data.find(sig, pos)
            if pos < 0:
                break
            if pos + 8 <= len(data):
                declared = struct.unpack_from("<I", data, pos + 4)[0]
                if declared >= 8 and pos + declared <= len(data):
                    candidates.append((pos, declared, sig))
            pos += 1
    if not candidates:
        raise ValueError("No complete FWS/CWS/ZWS stream found")
    # Prefer the largest fully-contained candidate; embedded false positives
    # are typically much shorter than the actual movie.
    pos, size, _ = max(candidates, key=lambda item: item[1])
    return pos, data[pos:pos + size]


def decompress_swf(swf: bytes) -> bytes:
    sig = swf[:3]
    if sig == b"FWS":
        return swf
    if sig == b"CWS":
        import zlib
        return b"FWS" + swf[3:8] + zlib.decompress(swf[8:])
    if sig == b"ZWS":
        raise ValueError("ZWS/LZMA is recognized but not decoded by this script")
    raise ValueError(f"Unsupported SWF signature: {sig!r}")


def tag_records(swf: bytes):
    # SWF RECT: first 5 bits give Nbits; RECT occupies ceil((5+4*Nbits)/8).
    nbits = swf[8] >> 3
    rect_bytes = (5 + 4 * nbits + 7) // 8
    pos = 8 + rect_bytes + 4  # RECT, frame rate, frame count
    index = 0
    while pos + 2 <= len(swf):
        header = struct.unpack_from("<H", swf, pos)[0]
        pos += 2
        tag_code, length = header >> 6, header & 0x3F
        if length == 0x3F:
            if pos + 4 > len(swf):
                raise ValueError(f"Truncated long tag header at {pos}")
            length = struct.unpack_from("<I", swf, pos)[0]
            pos += 4
        end = pos + length
        if end > len(swf):
            raise ValueError(f"Tag {index} (code {tag_code}) overruns SWF")
        yield index, tag_code, pos, swf[pos:end]
        pos = end
        index += 1
        if tag_code == 0:
            break


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("input", type=Path, help="EXE or SWF file; input is read only")
    ap.add_argument("-o", "--output", type=Path, default=Path("extracted_swf"))
    args = ap.parse_args()

    source = args.input.read_bytes()
    offset, embedded = find_swf(source)
    swf = decompress_swf(embedded)
    declared = struct.unpack_from("<I", swf, 4)[0]
    if declared != len(swf):
        raise ValueError(f"SWF length mismatch: header={declared}, actual={len(swf)}")

    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / "movie.swf").write_bytes(embedded)
    counts = {}
    records = []
    for index, code, payload_offset, payload in tag_records(swf):
        counts[str(code)] = counts.get(str(code), 0) + 1
        # Preserve original payload bytes. Filenames are ordinal and stable.
        if code in (14, 36, 87):
            target = args.output / "tags" / f"tag{code:02d}_{index:05d}.bin"
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
            records.append({
                "index": index, "code": code, "offset": payload_offset,
                "length": len(payload), "file": str(target.relative_to(args.output))
            })

    manifest = {
        "input": str(args.input), "input_sha256": hashlib.sha256(source).hexdigest(),
        "swf_offset": offset, "embedded_swf_length": len(embedded),
        "swf_signature": embedded[:3].decode("ascii"),
        "swf_version": swf[3], "swf_declared_length": declared,
        "tag_counts": counts, "extracted_tag_payloads": records,
        "note": "Raw tag payloads only; no executable was run and no assets were decoded."
    }
    (args.output / "manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    print(json.dumps({k: manifest[k] for k in (
        "swf_offset", "embedded_swf_length", "swf_signature",
        "swf_version", "tag_counts"
    )}, indent=2))


if __name__ == "__main__":
    main()
