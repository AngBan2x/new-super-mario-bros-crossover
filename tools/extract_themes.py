#!/usr/bin/env python3
"""
Extrae del AS3 original las tablas de tema por skin (juego) -> web/src/data/themeTables.json

Fuente: src/com/explodingRabbit/cross/games/Game*.as (setUpLevelThemes) y Games.as (skinSetNum de cada juego).
Formato de salida:
{ "skins": { "<skin>": { "game": "GameSuperMarioBros",
     "groups": { "TG_OVERWORLD": [theme, set], ... },
     "levels": { "<pack>": { "<clave>": "TG_..." } } } } }
pack = "" (general), "Special" o "LostLevels". La busqueda (Themes.determineTheme) prueba, para el pack activo y luego el general,
las claves: id completo ("1-1a"), mundo+tipo ("1normal") y tipo ("normal").
"""
import json, re, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
games_dir = root / 'src/com/explodingRabbit/cross/games'
LT = {  # MusicType.LT_* -> LevelTypes.*
    'LT_CASTLE': 'castle', 'LT_CHEEP_CHEEP': 'cheepCheep', 'LT_COIN_HEAVEN': 'coinHeaven', 'LT_INTRO': 'intro',
    'LT_NORMAL': 'normal', 'LT_PIPE_BONUS': 'pipeBonus', 'LT_PLATFORM': 'platform', 'LT_UNDER_GROUND': 'underGround',
    'LT_WATER': 'water',
}

def read(p): return p.read_text(encoding='latin-1').replace('\r', '\n')

games = read(games_dir / 'Games.as')
skin_of = {m.group(1): int(m.group(2)) for m in re.finditer(r'new (Game\w+)\(\s*ctr\+=1\s*,\s*(\d+)', games)}

def keys_of(args):
    out = []
    for a in re.split(r',\s*', args):
        a = a.strip()
        if not a: continue
        if a.startswith('"'): out.append(a.strip('"'))
        elif a in LT: out.append(LT[a])
        else: raise SystemExit(f'clave desconocida: {a}')
    return out

result = {'skins': {}}
for cls, skin in sorted(skin_of.items(), key=lambda kv: kv[1]):
    src = read(games_dir / f'{cls}.as')
    groups = {m.group(1): [int(m.group(2)), int(m.group(3))]
              for m in re.finditer(r'const\s+(TG_\w+)\s*:\s*ThemeGroup\s*=\s*addThemeGroup\(\s*(\d+)\s*,\s*(\d+)', src)}
    levels, pack = {'': {}}, ''
    body = src[src.find('setUpLevelThemes'):] if 'setUpLevelThemes' in src else ''
    for line in body.split('\n'):
        line = line.split('//')[0]
        m = re.search(r'themeMapPack\s*=\s*MapPack\.(\w+)', line)
        if m: pack = m.group(1); levels.setdefault(pack, {}); continue
        m = re.search(r'addToThemeInfoGeneral\(\s*(TG_\w+)\s*,(.*)\)', line)
        if m:
            for k in keys_of(m.group(2)): levels[pack][k] = m.group(1)
            continue
        m = re.search(r'addToThemeInfoWorld\(\s*(\d+)\s*,\s*(TG_\w+)\s*,(.*)\)', line)
        if m:
            for k in keys_of(m.group(3)): levels[pack][m.group(1) + k] = m.group(2)
    result['skins'][str(skin)] = {'game': cls, 'groups': groups, 'levels': {p: v for p, v in levels.items() if v}}

out = root / 'web/src/data/themeTables.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(result, indent=1, sort_keys=True) + '\n')
print('skins:', len(result['skins']), '->', out)
for s, v in result['skins'].items():
    print(s, v['game'], len(v['groups']), 'grupos', {p: len(l) for p, l in v['levels'].items()})


# --- Rectangulos de los items de mapa/tema (GraphicsManager.MAP_INFO_ARR + data/MapInfo.as) -> web/src/data/mapItems.json
gm = read(root / 'src/com/smbc/managers/GraphicsManager.as')
nums = {m.group(1): int(m.group(2)) for m in re.finditer(r'const\s+(\w+)\s*:\s*int\s*=\s*(\d+)\s*;', read(root / 'src/com/smbc/data/MapInfo.as'))}
start = gm.find('mp( MapInfo.GroundNormal')
end = gm.find('function mp(num:int', start)
items = {}
for m in re.finditer(r'mp\(\s*MapInfo\.(\w+)\s*,\s*\[(.*?)\]\s*(?:,\s*(true|false))?\s*\)\s*;', gm[start:end]):
    rects = [[int(v) for v in r] for r in re.findall(r'ar\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)', m.group(2))]
    items[str(nums[m.group(1)])] = {'name': m.group(1), 'rects': rects, 'recolor': m.group(3) != 'false'}
out2 = root / 'web/src/data/mapItems.json'
out2.write_text(json.dumps(items, indent=1, sort_keys=True) + '\n')
print('items de mapa:', len(items), '->', out2)


# --- Rectangulos de los items de enemigos (GraphicsManager.ENEMY_INFO_ARR + data/EnemyInfo.as) -> web/src/data/enemyItems.json
enums = {m.group(1): int(m.group(2)) for m in re.finditer(r'const\s+(\w+)\s*:\s*int\s*=\s*(\d+)\s*;', read(root / 'src/com/smbc/data/EnemyInfo.as'))}
start = gm.find('en( EnemyInfo.')
end = gm.find('function en(num:int', start)
eitems = {}
for m in re.finditer(r'en\(\s*EnemyInfo\.(\w+)\s*,\s*\[(.*?)\]\s*(?:,\s*(true|false))?\s*\)\s*;', gm[start:end]):
    rects = [[int(v) for v in r] for r in re.findall(r'ar\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)', m.group(2))]
    eitems[str(enums[m.group(1)])] = {'name': m.group(1), 'rects': rects, 'recolor': m.group(3) != 'false'}
out3 = root / 'web/src/data/enemyItems.json'
out3.write_text(json.dumps(eitems, indent=1, sort_keys=True) + '\n')
print('items de enemigos:', len(eitems), '->', out3)
