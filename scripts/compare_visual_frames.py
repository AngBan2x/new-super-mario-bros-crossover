#!/usr/bin/env python3
"""Compare two locally stored game frames and emit review artifacts."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

try:
    from PIL import Image, ImageChops, ImageEnhance, ImageStat
except ImportError as exc:
    raise SystemExit("Pillow is required: python -m pip install Pillow") from exc


def load_frame(path: Path, size: tuple[int, int]) -> Image.Image:
    with Image.open(path) as source:
        return source.convert("RGB").resize(size, Image.Resampling.NEAREST)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path, help="Original Flash PNG")
    parser.add_argument("port", type=Path, help="Web-port PNG")
    parser.add_argument("--out", type=Path, default=Path("test-results/visual-diff"))
    parser.add_argument("--size", default="512x480", help="Normalized stage size (WIDTHxHEIGHT)")
    parser.add_argument("--threshold", type=int, default=24, help="Per-channel difference threshold (0-255)")
    args = parser.parse_args()

    try:
        width, height = (int(value) for value in args.size.lower().split("x", 1))
    except ValueError:
        parser.error("--size must look like 512x480")
    if width < 1 or height < 1 or not 0 <= args.threshold <= 255:
        parser.error("size must be positive and threshold must be between 0 and 255")

    args.out.mkdir(parents=True, exist_ok=True)
    reference = load_frame(args.reference, (width, height))
    port = load_frame(args.port, (width, height))
    diff = ImageChops.difference(reference, port)
    amplified = ImageEnhance.Contrast(diff).enhance(3)
    overlay = Image.blend(reference, port, 0.5)
    side_by_side = Image.new("RGB", (width * 2, height))
    side_by_side.paste(reference, (0, 0))
    side_by_side.paste(port, (width, 0))

    prefix = args.out / f"{args.reference.stem}__vs__{args.port.stem}"
    diff.save(prefix.with_name(prefix.name + "__diff.png"))
    amplified.save(prefix.with_name(prefix.name + "__diff-amplified.png"))
    overlay.save(prefix.with_name(prefix.name + "__overlay.png"))
    side_by_side.save(prefix.with_name(prefix.name + "__side-by-side.png"))

    pixels = width * height
    mean_channels = ImageStat.Stat(diff).mean
    rms_channels = ImageStat.Stat(diff).rms
    diff_pixels = sum(1 for pixel in diff.get_flattened_data() if max(pixel) > args.threshold)
    report = {
        "reference": str(args.reference),
        "port": str(args.port),
        "normalized_size": [width, height],
        "threshold_per_channel": args.threshold,
        "mean_absolute_error_rgb": round(sum(mean_channels) / 3, 4),
        "root_mean_square_error_rgb": round(sum(rms_channels) / 3, 4),
        "pixels_over_threshold": diff_pixels,
        "pixels_over_threshold_percent": round(diff_pixels * 100 / pixels, 4),
        "artifacts": {
            "diff": str(prefix.with_name(prefix.name + "__diff.png")),
            "diff_amplified": str(prefix.with_name(prefix.name + "__diff-amplified.png")),
            "overlay": str(prefix.with_name(prefix.name + "__overlay.png")),
            "side_by_side": str(prefix.with_name(prefix.name + "__side-by-side.png")),
        },
        "caveat": "Metrics are diagnostic only; alignment, animation timing and capture state must be controlled before interpreting them as parity evidence.",
    }
    report_path = prefix.with_name(prefix.name + "__report.json")
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
