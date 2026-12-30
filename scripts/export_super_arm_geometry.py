#!/usr/bin/env python3
"""Export Mega Man and discovered Bass Super Arm geometry from a private sprite manifest.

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

    bass_candidate_names = sorted(name for name in manifest if "bass" in name.lower())
    bass_parent_clips = []
    bass_arm_clip_names: set[str] = set()
    for clip_name in bass_candidate_names:
        clip = manifest[clip_name]
        frames = clip.get("frames", []) if isinstance(clip, dict) else []
        if not isinstance(frames, list):
            continue
        parent_frames_for_bass = []
        for frame in frames:
            if not isinstance(frame, dict):
                continue
            arm_refs = [
                {key: ref.get(key) for key in ("clip", "x", "y", "scaleX", "scaleY", "rotation") if key in ref}
                for ref in frame.get("subClips", [])
                if isinstance(ref, dict) and isinstance(ref.get("clip"), str) and "arm" in ref["clip"].lower()
            ]
            if arm_refs:
                bass_arm_clip_names.update(ref["clip"] for ref in arm_refs)
                parent_frames_for_bass.append({
                    "frame": frame.get("frame"),
                    "label": frame.get("label"),
                    "armSubClips": arm_refs,
                })
        if parent_frames_for_bass:
            bass_parent_clips.append({
                "name": clip_name,
                "labels": clip.get("labels", {}),
                "framesWithArmSubClip": parent_frames_for_bass,
            })

    bass_arm_clips = []
    for clip_name in sorted(bass_arm_clip_names):
        clip = manifest.get(clip_name)
        if not isinstance(clip, dict) or not isinstance(clip.get("frames"), list):
            continue
        labels = clip.get("labels", {})
        frame_number = labels.get("superArm") if isinstance(labels, dict) else None
        if not isinstance(frame_number, int) or not 1 <= frame_number <= len(clip["frames"]):
            continue
        frame = clip["frames"][frame_number - 1]
        layers = frame.get("layers", []) if isinstance(frame, dict) else []
        if not isinstance(layers, list) or not layers:
            continue
        exported_layers = []
        for index, layer in enumerate(layers):
            if not isinstance(layer, dict) or not isinstance(layer.get("uv"), list) or len(layer["uv"]) != 4:
                raise ValueError(f"{clip_name}/superArm layer {index} has no UV bounds")
            exported_layers.append({
                key: layer.get(key)
                for key in ("name", "bmpCid", "uv", "x", "y", "scaleX", "scaleY", "rotation", "transformOrigin")
                if key in layer
            })
        bass_arm_clips.append({
            "name": clip_name,
            "superArmFrame": frame_number,
            "superArmLabel": "superArm",
            "layers": exported_layers,
            "runtimeCurrentMaxLayerHeight": max(layer["uv"][3] * 2 for layer in exported_layers),
        })

    return {
        "schemaVersion": 1,
        "source": "original SWF sprite timeline extraction",
        "scope": "MegaMan and discovered Bass arm-related transform/bounds metadata only",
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
        "bass": {
            "candidateClipNames": bass_candidate_names,
            "parentClipsWithArmSubClip": bass_parent_clips,
            "armClipsWithSuperArmLabel": bass_arm_clips,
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
        f"{len(geometry['armClip']['layers'])} MegaMan arm layers, "
        f"{len(geometry['bass']['parentClipsWithArmSubClip'])} Bass parent clips, "
        f"{len(geometry['bass']['armClipsWithSuperArmLabel'])} Bass arm clips; no image/audio data."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
