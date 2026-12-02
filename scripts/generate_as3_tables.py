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


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    recolor_rects = parse_recolor_rects()
    (OUT_DIR / "recolorRects.json").write_text(json.dumps(recolor_rects, indent=2), encoding="utf-8")
    theme_tables = parse_theme_tables()
    (OUT_DIR / "themeTables.json").write_text(json.dumps(theme_tables, indent=2), encoding="utf-8")
    print(
        f"Generated recolorRects.json ({len(recolor_rects['map'])} map, {len(recolor_rects['enemy'])} enemy, "
        f"{len(recolor_rects['interface'])} interface, {len(recolor_rects['character'])} chars) "
        f"and themeTables.json ({len(theme_tables['skins'])} map skins)."
    )


if __name__ == "__main__":
    main()
