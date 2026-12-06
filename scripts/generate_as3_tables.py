#!/usr/bin/env python3
"""
Generate exact static AS3 lookup tables from original SMBC ActionScript sources
into src/data/recolorRects.json and src/data/themeTables.json.

No copyrighted binaries are read or embedded; this reads only the MIT/open-source
ActionScript logic structure in src/com/.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COM_DIR = ROOT / "src" / "com"
OUT_DIR = ROOT / "src" / "data"


def parse_const_ints(path: Path) -> dict[str, int]:
    text = path.read_text(encoding="utf-8", errors="replace")
    out: dict[str, int] = {}
    for m in re.finditer(r"public static const (\w+):int\s*=\s*(-?\d+)\s*;", text):
        out[m.group(1)] = int(m.group(2))
    return out


def parse_ar_calls(expr: str) -> list[list[int]]:
    rects: list[list[int]] = []
    for m in re.finditer(r"(?:ar|new Rectangle)\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", expr):
        rects.append([int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4))])
    return rects


def parse_recolor_rects() -> dict:
    gm_text = (COM_DIR / "smbc" / "managers" / "GraphicsManager.as").read_text(encoding="utf-8", errors="replace")
    map_info = parse_const_ints(COM_DIR / "smbc" / "data" / "MapInfo.as")
    enemy_info = parse_const_ints(COM_DIR / "smbc" / "data" / "EnemyInfo.as")
    iface_info = parse_const_ints(COM_DIR / "smbc" / "data" / "InterfaceInfo.as")

    # Parse THEME_RECT_VEC
    theme_rects: dict[str, list[int]] = {}
    for m in re.finditer(r"THEME_RECT_VEC\[(\d+)\]\s*=\s*new Rectangle\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", gm_text):
        theme_rects[m.group(1)] = [int(m.group(2)), int(m.group(3)), int(m.group(4)), int(m.group(5))]

    # Parse MAP_INFO_ARR
    map_items: dict[str, dict] = {}
    for m in re.finditer(r"mp\(\s*MapInfo\.(\w+)\s*,\s*\[([^\]]+)\](?:\s*,\s*(true|false))?\s*\)", gm_text):
        name = m.group(1)
        idx = map_info.get(name)
        if idx is None:
            continue
        recolor = (m.group(3) != "false")
        map_items[str(idx)] = {"name": name, "rects": parse_ar_calls(m.group(2)), "recolor": recolor}

    # Parse ENEMY_INFO_ARR
    enemy_items: dict[str, dict] = {}
    for m in re.finditer(r"en\(\s*EnemyInfo\.(\w+)\s*,\s*\[([^\]]+)\](?:\s*,\s*(true|false))?\s*\)", gm_text):
        name = m.group(1)
        idx = enemy_info.get(name)
        if idx is None:
            continue
        recolor = (m.group(3) != "false")
        enemy_items[str(idx)] = {"name": name, "rects": parse_ar_calls(m.group(2)), "recolor": recolor}

    # Parse INTERFACE_INFO_ARR (excluding gb placeholder)
    iface_items: dict[str, dict] = {}
    iface_block = gm_text.split("public static const INTERFACE_INFO_ARR")[1].split("INTERFACE_GB_INFO_ARR")[0]
    for m in re.finditer(r"ai\(\s*InterfaceInfo\.(\w+)\s*,\s*\[([^\]]+)\](?:\s*,\s*(true|false))?\s*\)", iface_block):
        name = m.group(1)
        idx = iface_info.get(name)
        if idx is None:
            continue
        recolor = (m.group(3) != "false")
        iface_items[str(idx)] = {"name": name, "rects": parse_ar_calls(m.group(2)), "recolor": recolor}

    # Parse character IND_CI_* constants
    char_ind_map: dict[str, dict[str, int]] = {}
    for p in (COM_DIR / "smbc" / "characters").rglob("*.as"):
        txt = p.read_text(encoding="utf-8", errors="replace")
        cname = p.stem
        inds: dict[str, int] = {}
        for m in re.finditer(r"public static const (IND_CI_\w+):int\s*=\s*(\d+)", txt):
            inds[m.group(1)] = int(m.group(2))
        if inds:
            char_ind_map[cname] = inds

    # Build exact CHAR_INFO_VEC matching GraphicsManager.as lines 224-375
    char_block = gm_text.split("public static const CHAR_INFO_VEC")[1].split("public static const IND_MAP_INFO_ARR_BRICK")[0]

    def resolve_ind(cls_name: str, ind_name: str) -> int | None:
        if cls_name in char_ind_map and ind_name in char_ind_map[cls_name]:
            return char_ind_map[cls_name][ind_name]
        for k, d in char_ind_map.items():
            if ind_name in d:
                return d[ind_name]
        return None

    char_items: dict[str, dict[str, dict]] = {
        "bill": {}, "link": {}, "mario": {}, "luigi": {},
        "megaMan": {}, "bass": {}, "ryu": {}, "samus": {},
        "simon": {}, "sophia": {},
    }
    var_to_char = {
        "billNum": "bill", "Bill.CHAR_NUM": "bill",
        "linkNum": "link", "Link.CHAR_NUM": "link",
        "marioNum": "mario", "Mario.CHAR_NUM": "mario",
        "Luigi.CHAR_NUM": "luigi",
        "megaManNum": "megaMan", "MegaMan.CHAR_NUM": "megaMan",
        "Bass.CHAR_NUM": "bass",
        "ryuNum": "ryu", "Ryu.CHAR_NUM": "ryu",
        "samusNum": "samus", "Samus.CHAR_NUM": "samus",
        "simonNum": "simon", "Simon.CHAR_NUM": "simon",
        "sophiaNum": "sophia", "Sophia.CHAR_NUM": "sophia",
    }

    for line in char_block.splitlines():
        line_s = line.strip()
        if line_s.startswith("//"):
            continue
        m = re.match(r"ai\(\s*([\w.]+)\s*,\s*([\w.]+)\s*,\s*\[([^\]]+)\](?:\s*,\s*(true|false))?\s*\)", line_s)
        if m:
            ckey = var_to_char.get(m.group(1))
            parts = m.group(2).split(".")
            cls_name, ind_name = (parts[0], parts[1]) if len(parts) == 2 else ("", parts[0])
            idx = resolve_ind(cls_name, ind_name)
            if ckey and idx is not None:
                char_items[ckey][str(idx)] = {
                    "name": ind_name,
                    "rects": parse_ar_calls(m.group(3)),
                    "recolor": m.group(4) != "false",
                }
        elif "CHAR_INFO_VEC[Luigi.CHAR_NUM]" in line_s and ".concat()" in line_s:
            char_items["luigi"] = dict(char_items["mario"])
        elif "CHAR_INFO_VEC[Bass.CHAR_NUM]" in line_s and ".concat()" in line_s:
            char_items["bass"] = dict(char_items["megaMan"])

    return {
        "themeRects": theme_rects,
        "map": map_items,
        "enemy": enemy_items,
        "interface": iface_items,
        "character": char_items,
    }


def parse_theme_tables() -> dict:
    games_text = (COM_DIR / "explodingRabbit" / "cross" / "games" / "Games.as").read_text(encoding="utf-8", errors="replace")
    skin_to_game: dict[int, str] = {}
    for m in re.finditer(r"new\s+(Game\w*)\(\s*ctr\+=1\s*,\s*(\d+)\s*\)", games_text):
        skin_to_game[int(m.group(2))] = m.group(1)

    lt_map = {
        "LT_CASTLE": "castle",
        "LT_CHEEP_CHEEP": "cheepCheep",
        "LT_COIN_HEAVEN": "coinHeaven",
        "LT_INTRO": "intro",
        "LT_NORMAL": "normal",
        "LT_PIPE_BONUS": "pipeBonus",
        "LT_PLATFORM": "platform",
        "LT_UNDER_GROUND": "underGround",
        "LT_WATER": "water",
    }
    mappack_map = {
        "MapPack.Special": "special",
        "MapPack.LostLevels": "lostLevels",
        "MapPack.Smb": "smb",
    }

    skins: dict[str, dict] = {}
    games_dir = COM_DIR / "explodingRabbit" / "cross" / "games"
    for skin_num, cls_name in sorted(skin_to_game.items()):
        gfile = games_dir / f"{cls_name}.as"
        txt = gfile.read_text(encoding="utf-8", errors="replace")
        tgs: dict[str, dict] = {}
        for m in re.finditer(r"const\s+(TG_\w+)\s*:\s*ThemeGroup\s*=\s*addThemeGroup\(\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*(\w+))?\s*\)", txt):
            tgs[m.group(1)] = {
                "theme": int(m.group(2)),
                "set": int(m.group(3)),
                **({"musicType": m.group(4)} if m.group(4) else {}),
            }

        body_m = re.search(r"override protected function setUpLevelThemes\(\):void\s*\{(.*?)\n\t\t\}", txt, re.S)
        default_table: dict[str, dict] = {}
        pack_tables: dict[str, dict[str, dict]] = {"smb": {}, "special": {}, "lostLevels": {}}
        cur_pack: str | None = None

        if body_m:
            for raw_line in body_m.group(1).splitlines():
                line = raw_line.strip()
                if not line or line.startswith("//"):
                    continue
                mp_m = re.match(r"themeMapPack\s*=\s*(MapPack\.\w+)\s*;", line)
                if mp_m:
                    cur_pack = mappack_map.get(mp_m.group(1))
                    continue

                target = pack_tables[cur_pack] if cur_pack else default_table

                gen_m = re.match(r"addToThemeInfoGeneral\(\s*(TG_\w+)\s*,\s*(.+?)\s*\)\s*;", line)
                if gen_m and gen_m.group(1) in tgs:
                    tg = tgs[gen_m.group(1)]
                    args = [a.strip() for a in gen_m.group(2).split(",")]
                    for arg in args:
                        if arg.startswith('"') and arg.endswith('"'):
                            target[arg.strip('"')] = tg
                        elif arg in lt_map:
                            target[lt_map[arg]] = tg
                    continue

                wld_m = re.match(r"addToThemeInfoWorld\(\s*(\d+)\s*,\s*(TG_\w+)\s*,\s*(.+?)\s*\)\s*;", line)
                if wld_m and wld_m.group(2) in tgs:
                    world_num = wld_m.group(1)
                    tg = tgs[wld_m.group(2)]
                    args = [a.strip() for a in wld_m.group(3).split(",")]
                    for arg in args:
                        key_lt = lt_map.get(arg, arg.strip('"'))
                        target[f"{world_num}{key_lt}"] = tg

        skins[str(skin_num)] = {
            "gameClass": cls_name,
            "default": default_table,
            "packs": {k: v for k, v in pack_tables.items() if v},
        }

    return {"skins": skins}


def _eval_int_expr(expr: str, env: dict[str, int], default: int = 0) -> int:
    expr = expr.strip()
    if not expr:
        return default
    # Replace identifiers present in env
    tokens = re.findall(r"[A-Za-z_]\w*|[+-]|\d+", expr)
    if not tokens:
        return default
    total = 0
    sign = 1
    for tok in tokens:
        if tok == "+":
            sign = 1
        elif tok == "-":
            sign = -1
        elif tok.isdigit():
            total += sign * int(tok)
        elif tok in env:
            total += sign * env[tok]
        else:
            return default
    return total


def parse_music_tables() -> dict:
    games_dir = COM_DIR / "explodingRabbit" / "cross" / "games"
    games_text = (games_dir / "Games.as").read_text(encoding="utf-8", errors="replace")

    skin_to_game: dict[int, str] = {}
    for m in re.finditer(r"new\s+(Game\w*)\(\s*ctr\+=1\s*,\s*(\d+)\s*\)", games_text):
        skin_to_game[int(m.group(2))] = m.group(1)

    prop_to_class: dict[str, str] = {}
    for m in re.finditer(r"public static const (\w+)\s*:\s*(Game\w*)\s*=", games_text):
        prop_to_class[m.group(1)] = m.group(2)

    music_type_map = {
        "LT_CASTLE": "castle",
        "LT_CHEEP_CHEEP": "cheepCheep",
        "LT_COIN_HEAVEN": "coinHeaven",
        "LT_INTRO": "intro",
        "LT_NORMAL": "normal",
        "LT_PIPE_BONUS": "pipeBonus",
        "LT_PLATFORM": "platform",
        "LT_UNDER_GROUND": "underGround",
        "LT_WATER": "water",
        "MT_DARK_EPIC": "darkEpic",
        "BOSS": "BOSS",
        "CHAR_SEL": "CHAR_SEL",
        "CHOOSE_CHARACTER": "INTRO_LEVEL",
        "CREDITS": "CREDITS",
        "DIE": "DIE",
        "FINAL_BOSS": "FINAL_BOSS",
        "GAME_OVER": "GAME_OVER",
        "HURRY": "HURRY",
        "STAR": "STAR",
        "TITLE_SCREEN": "TITLE_SCREEN",
        "WIN": "WIN",
        "WIN_CASTLE": "WIN_CASTLE",
    }

    # Parse all Game*.as files for constants, Song definitions, ThemeGroups, and playlist logic
    parsed_games: dict[str, dict] = {}
    for gpath in sorted(games_dir.glob("Game*.as")):
        cls_name = gpath.stem
        if cls_name in ("Game", "Games"):
            continue
        txt = gpath.read_text(encoding="utf-8", errors="replace")

        int_env: dict[str, int] = {}
        for m in re.finditer(r"(?:private|protected|public)\s+(?:static\s+)?const\s+(\w+)\s*:\s*int\s*=\s*([^;]+);", txt):
            int_env[m.group(1)] = _eval_int_expr(m.group(2), int_env, 0)

        songs: dict[str, dict] = {}
        for m in re.finditer(r"(?:private|protected|public)\s+const\s+(Sng\w+)\s*:\s*Song\s*=\s*addSong\(([^)]+)\)", txt):
            sng_var = m.group(1)
            args = [a.strip() for a in m.group(2).split(",")]
            class_const = args[0]
            track = _eval_int_expr(args[1], int_env, -1) if len(args) >= 2 else -1
            volume = _eval_int_expr(args[3], int_env, 100) if len(args) >= 4 else 100
            start = _eval_int_expr(args[4], int_env, 0) if len(args) >= 5 else 0
            songs[sng_var] = {
                "owner": cls_name,
                "var": sng_var,
                "manifestKey": f"{cls_name}_{class_const}",
                "track": track,
                "volume": volume,
                **({"start": start} if start > 0 else {}),
            }

        tgs: dict[str, tuple[int, int]] = {}
        for m in re.finditer(r"const\s+(TG_\w+)\s*:\s*ThemeGroup\s*=\s*addThemeGroup\(\s*(\d+)\s*,\s*(\d+)", txt):
            tgs[m.group(1)] = (int(m.group(2)), int(m.group(3)))

        inherit_prop: str | None = None
        overridable: list[str] = []
        raw_type_pl: dict[str, str | None] = {}
        raw_hurry: list[tuple[str, str]] = []
        raw_theme_pl: list[tuple[str, str, list[str]]] = []

        body_m = re.search(r"override protected function createPlayList\(\):void\s*\{(.*?)\n\t\t\}", txt, re.S)
        if body_m:
            for raw_line in body_m.group(1).splitlines():
                line = raw_line.strip()
                if not line or line.startswith("//"):
                    continue
                inh_m = re.match(r"setGameToUseAsPlayList\(\s*Games\.(\w+)\s*\)\s*;", line)
                if inh_m:
                    inherit_prop = inh_m.group(1)
                    continue
                ovr_m = re.match(r"addOverridableMusicTypes\(\s*(.+?)\s*\)\s*;", line)
                if ovr_m:
                    for arg in ovr_m.group(1).split(","):
                        mt = music_type_map.get(arg.strip())
                        if mt and mt not in overridable:
                            overridable.append(mt)
                    continue
                tpl_m = re.match(r"addToTypePlayList\(\s*(\w+)\s*,\s*(.+?)\s*\)\s*;", line)
                if tpl_m:
                    mt = music_type_map.get(tpl_m.group(1), tpl_m.group(1))
                    first_song = tpl_m.group(2).split(",")[0].strip()
                    raw_type_pl[mt] = None if first_song in ("null", "Song.EMPTY_SONG") else first_song
                    continue
                h_m = re.match(r"addHurryVersionOfSong\(\s*([\w.]+)\s*,\s*([\w.]+)\s*\)\s*;", line)
                if h_m:
                    raw_hurry.append((h_m.group(1), h_m.group(2)))
                    continue
                th_m = re.match(r"addToThemePlayList\(\s*(TG_\w+)\s*,\s*([\w.]+)\s*,\s*\[([^\]]*)\]\s*\)\s*;", line)
                if th_m:
                    ltypes = [
                        music_type_map.get(x.strip(), x.strip())
                        for x in th_m.group(3).split(",")
                        if x.strip()
                    ]
                    raw_theme_pl.append((th_m.group(1), th_m.group(2), ltypes))

        parsed_games[cls_name] = {
            "songs": songs,
            "tgs": tgs,
            "inheritProp": inherit_prop,
            "overridable": overridable,
            "rawTypePl": raw_type_pl,
            "rawHurry": raw_hurry,
            "rawThemePl": raw_theme_pl,
        }

    def resolve_song_ref(cur_cls: str, expr: str | None) -> dict | None:
        if not expr or expr in ("null", "Song.EMPTY_SONG"):
            return None
        if expr.startswith("Games."):
            parts = expr.split(".")
            if len(parts) == 3:
                target_cls = prop_to_class.get(parts[1])
                if target_cls and target_cls in parsed_games:
                    return parsed_games[target_cls]["songs"].get(parts[2])
            return None
        return parsed_games.get(cur_cls, {}).get("songs", {}).get(expr)

    def resolve_playlist(cls_name: str, seen: set[str] | None = None) -> dict:
        if seen is None:
            seen = set()
        if cls_name in seen or cls_name not in parsed_games:
            return {"overridable": [], "typePlayList": {}, "hurryBySongId": {}, "themePlayList": {}}
        seen.add(cls_name)
        g = parsed_games[cls_name]

        base = (
            resolve_playlist(prop_to_class[g["inheritProp"]], seen)
            if g["inheritProp"] and g["inheritProp"] in prop_to_class
            else {"overridable": [], "typePlayList": {}, "hurryBySongId": {}, "themePlayList": {}}
        )

        overridable = list(base["overridable"])
        for mt in g["overridable"]:
            if mt not in overridable:
                overridable.append(mt)

        type_pl = dict(base["typePlayList"])
        for mt, sref in g["rawTypePl"].items():
            resolved = resolve_song_ref(cls_name, sref)
            type_pl[mt] = dict(resolved) if resolved else None

        hurry_by_id = dict(base["hurryBySongId"])
        for s_expr, h_expr in g["rawHurry"]:
            s_obj = resolve_song_ref(cls_name, s_expr)
            h_obj = resolve_song_ref(cls_name, h_expr)
            if s_obj and h_obj:
                sid = f"{s_obj['owner']}.{s_obj['var']}"
                hurry_by_id[sid] = {
                    "manifestKey": h_obj["manifestKey"],
                    "track": h_obj["track"],
                    "volume": h_obj["volume"],
                    **({"start": h_obj["start"]} if "start" in h_obj else {}),
                }

        theme_pl: dict[str, dict[str, dict]] = {
            k: dict(v) for k, v in base["themePlayList"].items()
        }
        for tg_name, s_expr, ltypes in g["rawThemePl"]:
            tg = g["tgs"].get(tg_name)
            s_obj = resolve_song_ref(cls_name, s_expr)
            if not tg or not s_obj:
                continue
            tg_key = f"{tg[0]}:{tg[1]}"
            slot = theme_pl.setdefault(tg_key, {})
            for lt in ltypes:
                slot[lt] = dict(s_obj)

        return {
            "overridable": overridable,
            "typePlayList": type_pl,
            "hurryBySongId": hurry_by_id,
            "themePlayList": theme_pl,
        }

    def format_entry(song_obj: dict | None, hurry_by_id: dict[str, dict]) -> dict | None:
        if not song_obj:
            return None
        sid = f"{song_obj['owner']}.{song_obj['var']}"
        out = {
            "manifestKey": song_obj["manifestKey"],
            "track": song_obj["track"],
            "volume": song_obj["volume"],
            **({"start": song_obj["start"]} if "start" in song_obj else {}),
        }
        if sid in hurry_by_id:
            out["hurry"] = hurry_by_id[sid]
        return out

    skins_out: dict[str, dict] = {}
    for skin_num, cls_name in sorted(skin_to_game.items()):
        pl = resolve_playlist(cls_name)
        hurry_by_id = pl["hurryBySongId"]
        formatted_type_pl = {
            mt: format_entry(s_obj, hurry_by_id)
            for mt, s_obj in pl["typePlayList"].items()
            if s_obj is not None
        }
        formatted_theme_pl = {
            tg_key: {
                lt: format_entry(s_obj, hurry_by_id)
                for lt, s_obj in lmap.items()
                if s_obj is not None
            }
            for tg_key, lmap in pl["themePlayList"].items()
        }
        skins_out[str(skin_num)] = {
            "gameClass": cls_name,
            "overridableMusicTypes": pl["overridable"],
            "typePlayList": formatted_type_pl,
            "themePlayList": formatted_theme_pl,
        }

    return {"skins": skins_out}


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    recolor_rects = parse_recolor_rects()
    (OUT_DIR / "recolorRects.json").write_text(json.dumps(recolor_rects, indent=2), encoding="utf-8")
    theme_tables = parse_theme_tables()
    (OUT_DIR / "themeTables.json").write_text(json.dumps(theme_tables, indent=2), encoding="utf-8")
    music_tables = parse_music_tables()
    (OUT_DIR / "musicTables.json").write_text(json.dumps(music_tables, indent=2), encoding="utf-8")
    print(
        f"Generated recolorRects.json ({len(recolor_rects['map'])} map, {len(recolor_rects['enemy'])} enemy, "
        f"{len(recolor_rects['interface'])} interface, {len(recolor_rects['character'])} chars), "
        f"themeTables.json ({len(theme_tables['skins'])} map skins), and "
        f"musicTables.json ({len(music_tables['skins'])} map skins)."
    )


if __name__ == "__main__":
    main()
