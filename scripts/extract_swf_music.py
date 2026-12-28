#!/usr/bin/env python3
"""Extract named console-music blobs from nested SWF containers without executing ActionScript."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import struct
import tempfile
from pathlib import Path

if __package__:
    from scripts.extract_smbc_assets import load_swf_from_source
    from scripts.swf_container import iter_embedded_swfs, iter_swf_tags, parse_swf_definitions
else:  # Support direct execution: python scripts/extract_swf_music.py
    from extract_smbc_assets import load_swf_from_source
    from swf_container import iter_embedded_swfs, iter_swf_tags, parse_swf_definitions

MAGIC = {
    b"SNES": "spc",
    b"NESM": "nsf",
    b"NSFE": "nsfe",
    b"GBS\x01": "gbs",
    b"SAP\r": "sap",
    b"KSCC": "kss",
}


def read_resources(data: bytes) -> list[dict[str, object]]:
    """Read named music resources from each validated SWF layer, outer to inner."""
    resources: list[dict[str, object]] = []
    by_class: dict[str, dict[str, object]] = {}

    for swf in iter_embedded_swfs(data):
        _, symbols = parse_swf_definitions(swf)
        for code, body in iter_swf_tags(swf):
            if code != 87 or len(body) < 6:  # DefineBinaryData
                continue
            character_id, _reserved = struct.unpack_from("<HI", body, 0)
            payload = body[6:]
            class_name = symbols.get(character_id)
            extension = next(
                (ext for magic, ext in MAGIC.items() if payload.startswith(magic)),
                None,
            )
            if not extension or not class_name:
                continue

            digest = hashlib.sha256(payload).hexdigest()
            resource = {
                "characterId": character_id,
                "className": class_name,
                "format": extension,
                "bytes": len(payload),
                "sha256": digest,
                "payload": payload,
            }
            previous = by_class.get(class_name)
            if previous is not None:
                if previous["sha256"] != digest or previous["format"] != extension:
                    raise ValueError(
                        f"Conflicting music resources share SymbolClass {class_name!r}"
                    )
                continue
            by_class[class_name] = resource
            resources.append(resource)

    return resources


def safe_name(value: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", value).strip("._") or "unnamed"


def write_extraction(
    resources: list[dict[str, object]],
    output: Path,
    source: Path,
    base_url: str,
) -> dict[str, object]:
    """Stage all files first and publish the manifest last as the commit marker."""
    if not resources:
        raise ValueError("Refusing to write an empty music manifest")

    output_parent = output.parent
    output_parent.mkdir(parents=True, exist_ok=True)
    manifest: list[dict[str, object]] = []
    staged_names: set[str] = set()

    with tempfile.TemporaryDirectory(
        prefix=f".{output.name}.staging-", dir=output_parent
    ) as temporary:
        staging = Path(temporary)
        for resource in sorted(resources, key=lambda item: int(item["characterId"])):
            filename = (
                f'{resource["characterId"]}-{safe_name(str(resource["className"]))}.'
                f'{resource["format"]}'
            )
            if filename in staged_names:
                raise ValueError(f"Music output filename collision: {filename}")
            staged_names.add(filename)

            payload = resource["payload"]
            if not isinstance(payload, bytes):
                raise TypeError(f"Invalid payload for music resource {filename}")
            (staging / filename).write_bytes(payload)
            manifest_entry = {
                key: value
                for key, value in resource.items()
                if key != "payload"
            }
            manifest_entry["file"] = filename
            manifest_entry["url"] = f'{base_url.rstrip("/")}/{filename}'
            manifest.append(manifest_entry)

        manifest_data: dict[str, object] = {
            "source": str(source),
            "count": len(manifest),
            "resources": manifest,
        }
        manifest_path = staging / "manifest.json"
        manifest_path.write_text(
            json.dumps(manifest_data, indent=2) + "\n",
            encoding="utf-8",
        )

        output.mkdir(parents=True, exist_ok=True)
        for filename in sorted(staged_names):
            os.replace(staging / filename, output / filename)
        os.replace(manifest_path, output / "manifest.json")

    return manifest_data


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "source",
        type=Path,
        help="Original SWF, Flash projector EXE, or ZIP containing either",
    )
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--base-url", default="/assets/extracted/music")
    args = parser.parse_args()

    swf = load_swf_from_source(args.source)
    resources = read_resources(swf)
    if not resources:
        raise SystemExit(
            "No music resources found. The SWF may be a loader/container version "
            "that this extractor cannot unpack; refusing to write an empty manifest."
        )

    manifest_data = write_extraction(
        resources, args.out, args.source, args.base_url
    )
    manifest = manifest_data["resources"]
    assert isinstance(manifest, list)
    print(json.dumps({
        "source": str(args.source),
        "extracted": len(manifest),
        "formats": {
            ext: sum(item["format"] == ext for item in manifest)
            for ext in sorted({str(item["format"]) for item in manifest})
        },
        "output": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
