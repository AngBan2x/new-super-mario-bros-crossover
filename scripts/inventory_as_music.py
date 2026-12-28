#!/usr/bin/env python3
"""Inventory active music embeds, songs and playlist links in original ActionScript."""
from __future__ import annotations

import argparse
import ast
import json
import operator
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


def split_arguments(value: str) -> list[str]:
    """Split ActionScript call arguments without splitting nested arrays/calls."""
    result = []
    start = 0
    depth = 0
    quote = None
    escaped = False
    for index, char in enumerate(value):
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            continue
        if char in ("'", '"'):
            quote = char
        elif char in "([{":
            depth += 1
        elif char in ")]}":
            depth -= 1
        elif char == "," and depth == 0:
            result.append(value[start:index].strip())
            start = index + 1
    result.append(value[start:].strip())
    return result


def read_call_arguments(source: str, open_paren: int) -> tuple[list[str], int]:
    depth = 1
    quote = None
    escaped = False
    for index in range(open_paren + 1, len(source)):
        char = source[index]
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
            continue
        if char in ("'", '"'):
            quote = char
        elif char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                return split_arguments(source[open_paren + 1:index]), index + 1
    raise ValueError("Unclosed ActionScript call")


def extract_calls(source: str, function_name: str):
    pattern = re.compile(r"\b" + re.escape(function_name) + r"\s*\(")
    for match in pattern.finditer(source):
        prefix = source[max(0, match.start() - 24):match.start()]
        if re.search(r"\bfunction\s*$", prefix):
            continue
        yield read_call_arguments(source, match.end() - 1)[0]


def integer_or_expression(value: str):
    try:
        return int(value, 0)
    except ValueError:
        return value


def evaluate_numeric_expression(expression: str, constants: dict[str, str], stack: tuple[str, ...] = ()):
    operators = {
        ast.Add: operator.add,
        ast.Sub: operator.sub,
        ast.Mult: operator.mul,
        ast.Div: operator.truediv,
        ast.FloorDiv: operator.floordiv,
    }
    try:
        node = ast.parse(expression, mode="eval").body
    except SyntaxError:
        return None

    def visit(current):
        if isinstance(current, ast.Constant) and isinstance(current.value, (int, float)):
            return current.value
        if isinstance(current, ast.Name):
            if current.id in stack or current.id not in constants:
                raise ValueError("Unresolved constant")
            return evaluate_numeric_expression(constants[current.id], constants, stack + (current.id,))
        if isinstance(current, ast.UnaryOp) and isinstance(current.op, (ast.UAdd, ast.USub)):
            value = visit(current.operand)
            return value if isinstance(current.op, ast.UAdd) else -value
        if isinstance(current, ast.BinOp) and type(current.op) in operators:
            return operators[type(current.op)](visit(current.left), visit(current.right))
        raise ValueError("Unsupported expression")

    try:
        return visit(node)
    except (ValueError, TypeError, ZeroDivisionError):
        return None


def inventory(source_root: Path, swf_inventory: Path | None = None) -> dict:
    known_resources: dict[str, dict] = {}
    if swf_inventory:
        data = json.loads(swf_inventory.read_text(encoding="utf-8"))
        known_resources = {
            item["symbolClass"]: {
                "characterId": item.get("characterId"),
                "format": item.get("kind"),
                "bytes": item.get("bytes"),
                "sha256": item.get("sha256"),
            }
            for item in data.get("binaryData", [])
            if item.get("symbolClass") and item.get("kind") in {"NSF", "NSFE", "SPC", "GBS", "SAP", "KSS"}
        }
    known_classes = set(known_resources)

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

        constant_expressions = dict(re.findall(
            r'(?:public|private|protected)\s+(?:static\s+)?const\s+(\w+)\s*:\s*(?:int|Number)\s*=\s*([^;]+);',
            source,
        ))
        songs = []
        song_pattern = re.compile(
            r'(?:public|private|protected)\s+const\s+(Sng\w+)\s*:\s*Song\s*=\s*addSong\s*\('
        )
        for match in song_pattern.finditer(source):
            args, _ = read_call_arguments(source, match.end() - 1)
            if not args:
                continue
            args += [""] * (8 - len(args))
            name = match.group(1)
            bank, track, game, volume, start, loop, fade_start, fade_duration = args[:8]
            songs.append({
                "name": name,
                "bankVariable": bank,
                "track": integer_or_expression(track or "-1"),
                "gameArgument": game or "null",
                "volumeArgument": volume or "100",
                "volumeValue": evaluate_numeric_expression(volume or "100", constant_expressions),
                "startArgument": integer_or_expression(start or "0"),
                "startValue": evaluate_numeric_expression(start or "0", constant_expressions),
                "loopArgument": integer_or_expression(loop or "0"),
                "loopValue": evaluate_numeric_expression(loop or "0", constant_expressions),
                "fadeStartArgument": integer_or_expression(fade_start or "0"),
                "fadeStartValue": evaluate_numeric_expression(fade_start or "0", constant_expressions),
                "fadeDurationArgument": integer_or_expression(fade_duration or "0"),
                "fadeDurationValue": evaluate_numeric_expression(fade_duration or "0", constant_expressions),
            })

        theme_groups = []
        theme_group_pattern = re.compile(
            r'(?:public|private|protected)\s+const\s+(\w+)\s*:\s*ThemeGroup\s*=\s*addThemeGroup\s*\('
        )
        for match in theme_group_pattern.finditer(source):
            args, _ = read_call_arguments(source, match.end() - 1)
            args += [""] * (3 - len(args))
            theme_groups.append({
                "name": match.group(1),
                "theme": integer_or_expression(args[0]),
                "set": integer_or_expression(args[1]),
                "musicType": args[2] or None,
            })

        type_playlists = []
        for args in extract_calls(source, "addToTypePlayList"):
            if args:
                type_playlists.append({"musicType": args[0], "songs": args[1:]})

        theme_playlists = []
        for args in extract_calls(source, "addToThemePlayList"):
            if len(args) >= 3:
                level_types = args[2].strip()
                if level_types.startswith("[") and level_types.endswith("]"):
                    level_types = [value for value in split_arguments(level_types[1:-1]) if value]
                else:
                    level_types = [level_types]
                theme_playlists.append({
                    "themeGroup": args[0],
                    "song": args[1],
                    "levelTypes": level_types,
                })

        hurry_links = [
            {"song": args[0], "hurrySong": args[1]}
            for args in extract_calls(source, "addHurryVersionOfSong")
            if len(args) >= 2
        ]
        declared_overridable_music_types = [
            music_type
            for args in extract_calls(source, "addOverridableMusicTypes")
            for music_type in args
        ]
        playlist_source_calls = list(extract_calls(source, "setGameToUseAsPlayList"))
        playlist_source = playlist_source_calls[0][0] if playlist_source_calls and playlist_source_calls[0] else None
        # Game.initiate() clears overridableMusicTypes for delegated playlist games.
        overridable_music_types = [] if playlist_source else declared_overridable_music_types

        if embeds or songs or type_playlists or theme_playlists or hurry_links or overridable_music_types or playlist_source:
            games.append({
                "sourceFile": str(path),
                "gameClass": path.stem,
                "embeds": embeds,
                "themeGroups": theme_groups,
                "songs": songs,
                "typePlaylists": type_playlists,
                "themePlaylists": theme_playlists,
                "hurryVersions": hurry_links,
                "overridableMusicTypes": overridable_music_types,
                "declaredOverridableMusicTypes": declared_overridable_music_types,
                "playlistSource": playlist_source,
                "playlistSourceGameClass": None,
                "playlistSourceResolved": None,
            })
            all_embeds += len(embeds)
            all_songs += len(songs)
            all_type_links += len(type_playlists)
            all_theme_links += len(theme_playlists)
            all_hurry_links += len(hurry_links)

    # Resolve Games.<alias> references used by setGameToUseAsPlayList().
    # These subclasses share the referenced game's type, theme and hurry playlists.
    games_registry = source_root / "Games.as"
    game_aliases = {}
    if games_registry.exists():
        registry_source = uncomment(games_registry.read_text(encoding="utf-8-sig", errors="replace"))
        for alias, _, class_name in re.findall(
            r"public\s+static\s+const\s+(\w+)\s*:\s*(\w+)\s*=\s*storeGame\s*\(\s*new\s+(\w+)\s*\(",
            registry_source,
        ):
            game_aliases[alias] = class_name
    for game in games:
        source_alias = game["playlistSource"]
        game["playlistSourceGameClass"] = (
            game_aliases.get(source_alias.removeprefix("Games."))
            if source_alias else None
        )
        game["playlistSourceResolved"] = (
            game["playlistSourceGameClass"] is not None
            if source_alias else None
        )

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
        "resources": known_resources,
        "gameClasses": len(games),
        "gameClassesWithSongs": sum(bool(game["songs"]) for game in games),
        "gameClassesWithEmbeds": sum(bool(game["embeds"]) for game in games),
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
        "gameClassesWithSongs": result["gameClassesWithSongs"],
        "gameClassesWithEmbeds": result["gameClassesWithEmbeds"],
        "totals": result["totals"],
        "unmatchedEmbedClasses": result["unmatchedEmbedClasses"],
        "output": str(args.json),
    }, indent=2))


if __name__ == "__main__":
    main()
