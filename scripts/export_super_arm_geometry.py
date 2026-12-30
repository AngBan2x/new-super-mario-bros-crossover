#!/usr/bin/env python3
"""Export only Mega Man Super Arm geometry from a private extracted sprite manifest.

The output contains timeline labels and transform/bounds metadata only. It never
copies bitmap pixels, sprite sheets, SWF bytes, audio, or campaign content.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def extract_geometry(manifest: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(manifest, dict):
        raise ValueError("Sprite manifest root must be an object")

    missing = [name for name in ("MegaMan", "MegaManArm") if name not in manifest]
    if missing:
        raise ValueError(f"Required source clips are missing: {', '.join(missing)}")

    parent = manifest["MegaMan"]
    arm_clip = manifest["MegaManArm"]
    for name, clip in (("MegaMan", parent), ("MegaManArm", arm_clip)):
        if not isinstance(clip, dict) or not isinstance(clip.get("frames"), list):
            raise ValueError(f"{name} clip has no frame list")

    parent_labels = parent.get("labels", {})
    arm_labels = arm_clip.get("labels", {})
    if not isinstance(parent_labels, dict) or not isinstance(arm_labels, dict):
        raise ValueError("Clip labels must be objects")

    arm_frame_number = arm_labels.get("superArm")
    if not isinstance(arm_frame_number, int) or not 1 <= arm_frame_number <= len(arm_clip["frames"]):
        raise ValueError("MegaManArm has no valid superArm source label")

    arm_frame = arm_clip["frames"][arm_frame_number - 1]
    arm_layers = arm_frame.get("layers", [])
    if not isinstance(arm_layers, list) or not arm_layers:
        raise ValueError("MegaManArm/superArm has no source layers")

    layer_geometry = []
    for index, layer in enumerate(arm_layers):
        if not isinstance(layer, dict):
            raise ValueError(f"MegaManArm/superArm layer {index} is invalid")
        uv = layer.get("uv")
        if not isinstance(uv, list) or len(uv) != 4:
            raise ValueError(f"MegaManArm/superArm layer {index} has no UV bounds")
        layer_geometry.append({
            key: layer.get(key)
            for key in ("name", "bmpCid", "uv", "x", "y", "scaleX", "scaleY", "rotation", "transformOrigin")
            if key in layer
        })

    parent_frames = []
    for frame in parent["frames"]:
        if not isinstance(frame, dict):
            continue
        arm_refs = [
            {key: ref.get(key) for key in ("clip", "x", "y", "scaleX", "scaleY", "rotation") if key in ref}
            for ref in frame.get("subClips", [])
            if isinstance(ref, dict) and ref.get("clip") == "MegaManArm"
        ]
        if arm_refs:
            parent_frames.append({
                "frame": frame.get("frame"),
                "label": frame.get("label"),
                "armSubClips": arm_refs,
            })

    if not parent_frames:
        raise ValueError("MegaMan contains no MegaManArm subclip references")

    return {
        "schemaVersion": 1,
        "source": "original SWF sprite timeline extraction",
        "scope": "MegaMan and MegaManArm transform/bounds metadata only",
        "parentClip": {
            "name": "MegaMan",
            "labels": parent_labels,
            "framesWithArmSubClip": parent_frames,
        },
        "armClip": {
            "name": "MegaManArm",
            "superArmFrame": arm_frame_number,
            "superArmLabel": "superArm",
            "layers": layer_geometry,
            "runtimeCurrentMaxLayerHeight": max(layer["uv"][3] * 2 for layer in arm_layers),
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sprites_manifest", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    manifest = json.loads(args.sprites_manifest.read_text(encoding="utf-8-sig"))
    geometry = extract_geometry(manifest)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(geometry, indent=2) + "\n", encoding="utf-8")
    print(
        "Super Arm geometry exported: "
        f"{len(geometry['parentClip']['framesWithArmSubClip'])} parent frames, "
        f"{len(geometry['armClip']['layers'])} arm layers; no image/audio data."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
