#!/usr/bin/env python3
"""Build a compact runtime catalog from the ActionScript inventory and extracted SWF banks."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any


def build_catalog(inventory: dict[str, Any], music_manifest: dict[str, Any]) -> dict[str, Any]:
    resources_by_class: dict[str, dict[str, Any]] = {}
    for resource in music_manifest.get("resources", []):
        class_name = resource.get("className")
        if not class_name:
            raise ValueError("Music resource is missing className")
        if class_name in resources_by_class:
            raise ValueError(f"Duplicate music SymbolClass: {class_name}")
        resources_by_class[class_name] = {
            "characterId": resource["characterId"],
            "className": class_name,
            "format": resource["format"],
            "bytes": resource["bytes"],
            "sha256": resource["sha256"],
            "url": resource["url"],
        }

    games = []
    for source_game in inventory.get("games", []):
        banks = {}
        for variable, embed in source_game.get("embeds", {}).items():
            resource_class = embed.get("matchedResourceClass")
            resource = resources_by_class.get(resource_class) if resource_class else None
            banks[variable] = {
                "resourceClass": resource_class,
                "available": resource is not None,
                "resource": resource,
            }

        songs = []
        for song in source_game.get("songs", []):
            bank_variable = song["bankVariable"]
            bank = banks.get(bank_variable)
            songs.append({
                "name": song["name"],
                "bankVariable": bank_variable,
                "track": song["track"],
                "volume": song["volumeValue"],
                "start": song["startValue"],
                "fadeStart": song["fadeStartValue"],
                "format": bank["resource"]["format"] if bank and bank["resource"] else None,
                "resourceAvailable": bool(bank and bank["available"]),
            })

        games.append({
            "gameClass": source_game["gameClass"],
            "banks": banks,
            "songs": songs,
            "typePlaylists": source_game.get("typePlaylists", []),
            "themeGroups": source_game.get("themeGroups", []),
            "themePlaylists": source_game.get("themePlaylists", []),
            "hurryVersions": source_game.get("hurryVersions", []),
            "overridableMusicTypes": source_game.get("overridableMusicTypes", []),
            "declaredOverridableMusicTypes": source_game.get("declaredOverridableMusicTypes", []),
            "playlistSource": source_game.get("playlistSource"),
            "playlistSourceGameClass": source_game.get("playlistSourceGameClass"),
            "playlistSourceResolved": source_game.get("playlistSourceResolved"),
        })

    game_names = [game["gameClass"] for game in games]
    if len(game_names) != len(set(game_names)):
        raise ValueError("Duplicate ActionScript game class in inventory")

    return {
        "schemaVersion": 1,
        "source": {
            "gameClasses": inventory.get("gameClasses", len(games)),
            "activeEmbeds": inventory.get("totals", {}).get("activeEmbeds", 0),
            "songs": inventory.get("totals", {}).get("songs", 0),
            "musicResources": len(resources_by_class),
        },
        "resources": list(resources_by_class.values()),
        "games": games,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", type=Path, default=Path("docs/actionscript-music-inventory-2026-12-06.json"))
    parser.add_argument("--music-manifest", type=Path, default=Path("public/assets/extracted/music/manifest.json"))
    parser.add_argument("--out", type=Path, default=Path("public/assets/extracted/music-catalog.json"))
    args = parser.parse_args()

    inventory = json.loads(args.inventory.read_text(encoding="utf-8"))
    music_manifest = json.loads(args.music_manifest.read_text(encoding="utf-8"))
    catalog = build_catalog(inventory, music_manifest)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")

    available_songs = sum(
        song["resourceAvailable"]
        for game in catalog["games"]
        for song in game["songs"]
    )
    total_songs = sum(len(game["songs"]) for game in catalog["games"])
    print(json.dumps({
        "games": len(catalog["games"]),
        "resources": len(catalog["resources"]),
        "songs": total_songs,
        "songsWithResources": available_songs,
        "output": str(args.out),
    }, indent=2))


if __name__ == "__main__":
    main()
