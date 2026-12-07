#!/usr/bin/env python3
"""Inventory active music embeds, songs and playlist links in original ActionScript."""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


FORMAT_SUFFIXES = {
    "NSF": ("NSF", "Nsf"),
    "NSFE": ("NSFE", "Nsfe"),
    "SPC": ("SPC", "Spc"),
    "GBS": ("GBS", "Gbs"),
    "SAP": ("SAP", "Sap"),
    "KSS": ("KSS", "Kss"),
    "VGM": ("VGM", "Vgm"),
}


def uncomment(source: str) -> str:
    source = re.sub(r"/\*.*?\*/", lambda match: "\n" * match.group(0).count("\n"), source, flags=re.S)
    return re.sub(r"//[^\n]*", "", source)


def inventory(source_root: Path, swf_inventory: Path | None = None) -> dict:
    known_classes: set[str] = set()
    if swf_inventory:
        data = json.loads(swf_inventory.read_text(encoding="utf-8"))
        known_classes = {
            item["symbolClass"] for item in data.get("binaryData", [])
            if item.get("symbolClass")
        }

    games = []
    all_songs = 0
    all_embeds = 0
    all_type_links = 0
    all_theme_links = 0
    all_hurry_links = 0

    for path in sorted(source_root.glob("Game*.as")):
        source = uncomment(path.read_text(encoding="utf-8-sig", errors="replace"))
        embeds = {}
        for asset_path, variable in re.findall(
            r'\[Embed\(source="([^"]+)"[^\]]*\)\]\s*(?:public|private|protected)\s+const\s+(\w+)\s*:\s*Class',
            source,
        ):
            variable_suffix = variable[0].upper() + variable[1:]
            suffixes = list(FORMAT_SUFFIXES.get(variable.upper(), (variable_suffix,)))
            if variable_suffix not in suffixes:
                suffixes.append(variable_suffix)
            candidates = [
                f"com.explodingRabbit.cross.games.{path.stem}_{suffix}"
                for suffix in suffixes
            ]
            if path.stem == "GameMegaMan4":
                candidates.append("com.smbc.sound.MusicInfo_MegaMan4Nsf")
            matched = next((candidate for candidate in candidates if candidate in known_classes), None)
            matched_by = "symbol-class" if matched else None
            embeds[variable] = {
                "source": asset_path,
                "symbolClassCandidate": candidates[0],
                "resourceClassCandidates": candidates,
                "matchedResourceClass": matched,
                "matchedBy": matched_by,
                "resourceClassMatched": bool(matched) if known_classes else None,
            }

        # Flash can deduplicate two Embed declarations that reference the same
        # source file within one game package. Resolve only same-game exact-path aliases.
        if known_classes:
            source_aliases = {
                embed["source"]: embed["matchedResourceClass"]
                for embed in embeds.values()
                if embed["matchedResourceClass"]
            }
            for embed in embeds.values():
                if not embed["matchedResourceClass"] and embed["source"] in source_aliases:
                    embed["matchedResourceClass"] = source_aliases[embed["source"]]
                    embed["matchedBy"] = "identical-embed-source"
                    embed["resourceClassMatched"] = True

        songs = []
        for match in re.finditer(
            r'(?:public|private|protected)\s+const\s+(Sng\w+)\s*:\s*Song\s*=\s*addSong\(\s*(\w+)\s*,\s*(-?\d+)\s*,\s*([^,]+?)\s*,\s*([^,)]+)',
            source,
        ):
            name, bank, track, game, volume = match.groups()
            songs.append({
                "name": name,
                "bankVariable": bank,
                "track": int(track),
                "gameArgument": game.strip(),
                "volumeArgument": volume.strip(),
                "embed": embeds.get(bank),
            })

        type_playlists = []
        for match in re.finditer(r'(?m)^\s*addToTypePlayList\(\s*([^,\n]+?)\s*,\s*([^;\n]+?)\s*\);', source):
            type_playlists.append({
                "musicType": match.group(1).strip(),
                "songs": [value.strip() for value in match.group(2).split(",")],
            })

        theme_playlists = [
            {"arguments": [value.strip() for value in match.group(1).split(",")]}
            for match in re.finditer(r'(?m)^\s*addToThemePlayList\(([^;\n]+?)\);', source)
        ]
        hurry_links = [
            {"arguments": [value.strip() for value in match.group(1).split(",")]}
            for match in re.finditer(r'(?m)^\s*addHurryVersionOfSong\(([^;\n]+?)\);', source)
        ]

        if embeds or songs or type_playlists or theme_playlists or hurry_links:
            games.append({
                "sourceFile": str(path),
                "gameClass": path.stem,
                "embeds": embeds,
                "songs": songs,
                "typePlaylists": type_playlists,
                "themePlaylists": theme_playlists,
                "hurryVersions": hurry_links,
            })
            all_embeds += len(embeds)
            all_songs += len(songs)
            all_type_links += len(type_playlists)
            all_theme_links += len(theme_playlists)
            all_hurry_links += len(hurry_links)

    unmatched = []
    if known_classes:
        for game in games:
            for variable, embed in game["embeds"].items():
                if not embed["resourceClassMatched"]:
                    unmatched.append({
                        "gameClass": game["gameClass"],
                        "variable": variable,
                        "candidateSymbolClass": embed["symbolClassCandidate"],
                        "source": embed["source"],
                        "usedBySongs": any(song["bankVariable"] == variable for song in game["songs"]),
                    })

    return {
        "sourceRoot": str(source_root),
        "gameClasses": len(games),
        "totals": {
            "activeEmbeds": all_embeds,
            "songs": all_songs,
            "typePlaylistLinks": all_type_links,
            "themePlaylistLinks": all_theme_links,
            "hurryVersionLinks": all_hurry_links,
        },
        "unmatchedEmbedClasses": unmatched,
        "games": games,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("src/com/explodingRabbit/cross/games"))
    parser.add_argument("--swf-inventory", type=Path)
    parser.add_argument("--json", type=Path, required=True)
    args = parser.parse_args()
    result = inventory(args.source, args.swf_inventory)
    args.json.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "gameClasses": result["gameClasses"],
        "totals": result["totals"],
        "unmatchedEmbedClasses": result["unmatchedEmbedClasses"],
        "output": str(args.json),
    }, indent=2))


if __name__ == "__main__":
    main()
