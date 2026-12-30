#!/usr/bin/env python3
"""
Extrae del AS3 original las listas de musica por juego y el juego musical de cada skin -> web/src/data/musicTables.json

Fuentes: Game*.as (addSong, createPlayList), Games.as (nombre -> clase) y BmdInfo.as (BmdSkinCont de cada mapa:
la opcion "musica segun el mapa" usa `games[consoleType]` del escenario).
Salida: { "skins": {"<skin>": "GameX"}, "consoles": {"<skin>": 0|1|2},
          "songs": {"GameX.SngY": [archivo, pista desde 0, volumen 0..100]},
          "games": {"GameX": {"types": {tipo: cancion}, "hurry": {cancion: cancion}, "themes": [[tema, set, cancion, [tipos]]]}} }
"""
import json, re, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
as3 = root / 'src/com'
games_dir = as3 / 'explodingRabbit/cross/games'
music_dir = root / 'web/public/assets/music'

def code(p):
    text = p.read_text(encoding='latin-1').replace('\r', '\n')
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    return '\n'.join(re.sub(r'(^|[^:])//.*', r'\1', l) for l in text.split('\n'))

LT = {'LT_CASTLE': 'castle', 'LT_CHEEP_CHEEP': 'cheepCheep', 'LT_COIN_HEAVEN': 'coinHeaven', 'LT_INTRO': 'intro',
      'LT_NORMAL': 'normal', 'LT_PIPE_BONUS': 'pipeBonus', 'LT_PLATFORM': 'platform', 'LT_UNDER_GROUND': 'underGround',
      'LT_WATER': 'water'}
OTHER = {'BOSS': 'boss', 'FINAL_BOSS': 'finalBoss', 'DIE': 'die', 'GAME_OVER': 'gameOver', 'HURRY': 'hurry', 'STAR': 'star',
         'WIN': 'win', 'WIN_CASTLE': 'winCastle', 'TITLE_SCREEN': 'title'}

name_to_class = dict(re.findall(r'const (\w+):\w+ = storeGame\(\s*new (Game\w+)\(', code(games_dir / 'Games.as')))

sources = {p.stem: code(p) for p in games_dir.glob('Game?*.as') if p.stem != 'Games'}
songs = {}
for cls, src in sources.items():
    consts = {}
    for name, expr in re.findall(r'const (\w+)\s*:\s*int\s*=\s*([^;]+);', src): consts[name] = eval(expr, {}, consts)
    for const, args in re.findall(r'const (Sng\w+)\s*:\s*Song\s*=\s*addSong\(([^;]*)\)\s*;', src):
        a = [x.strip() for x in args.split(',')]
        data, track = a[0], int(a[1]) if len(a) > 1 else -1
        volume = eval(a[3], {}, consts) if len(a) > 3 else 100
        file = f'{cls}_{data}.bin'
        # The same file embedded under two class names is extracted once (SymbolClass alias): use the one that exists.
        embeds = dict((c, src_) for src_, c in re.findall(r'\[Embed\(source="([^"]+)"[^\]]*\]\s*(?:private|public) const (\w+)\s*:\s*Class', src))
        if music_dir.exists() and not (music_dir / file).exists():
            file = next((f'{cls}_{c}.bin' for c, s_ in embeds.items() if s_ == embeds.get(data) and (music_dir / f'{cls}_{c}.bin').exists()), file)
        songs[f'{cls}.{const}'] = [file, max(track - 1, 0), volume]

def ref(cls, text):
    text = text.strip()
    if text == 'null': return None
    m = re.fullmatch(r'Games\.(\w+)\.(Sng\w+)', text)
    key = f'{name_to_class[m.group(1)]}.{m.group(2)}' if m else f'{cls}.{text}'
    if key not in songs: raise SystemExit(f'{cls}: cancion desconocida {text}')
    return key

games, alias = {}, {}
for cls, src in sources.items():
    m = re.search(r'setGameToUseAsPlayList\(Games\.(\w+)\)', src)
    if m: alias[cls] = name_to_class[m.group(1)]; continue
    types, hurry, themes = {}, {}, []
    for t, song in re.findall(r'addToTypePlayList\(\s*(\w+)\s*,\s*([\w.]+)', src):
        kind = LT.get(t) or OTHER.get(t)
        if kind: types[kind] = ref(cls, song)
    for a, b in re.findall(r'addHurryVersionOfSong\(\s*([\w.]+)\s*,\s*([\w.]+)\s*\)', src): hurry[ref(cls, a)] = ref(cls, b)
    for tg, song, lts in re.findall(r'addToThemePlayList\(\s*(\w+)\s*,\s*([\w.]+)\s*,\s*\[([^\]]*)\]', src):
        theme, set_ = re.search(tg + r'\s*:\s*ThemeGroup\s*=\s*addThemeGroup\(\s*(\d+)\s*,\s*(\d+)', src).groups()
        themes.append([int(theme), int(set_), ref(cls, song), [LT[x.strip()] for x in lts.split(',') if x.strip()]])
    if types: games[cls] = {'types': types, 'hurry': hurry, 'themes': themes}
for cls, other in alias.items(): games[cls] = games[other]

skins, consoles = {}, {}
CONSOLE = {'CT_8B': 0, 'CT_16B': 1, 'CT_GB': 2}
for n, console, lst in re.findall(r'new Map\d+\(\),\s*(\d+),\s*ST_MAP,\s*null,\s*null,\s*(CT_\w+),\s*\[[^\]]*\],\s*\[([^\]]*)\]',
                                  code(as3 / 'smbc/graphics/BmdInfo.as')):
    names = [x.strip().removeprefix('Games.') for x in lst.split(',')]
    skins[n] = name_to_class[names[CONSOLE[console]]]
    consoles[n] = CONSOLE[console]

used = {s for g in skins.values() for t in [games[g]] for s in [*t['types'].values(), *t['hurry'].values(), *[x[2] for x in t['themes']]] if s}
used.add('GameSuperMarioBros.SngSecondsLeft'); used.add('GameSuperMarioBrosSnes.SngTimeUpWarning')
missing = sorted({songs[s][0] for s in used if not (music_dir / songs[s][0]).exists()})
if music_dir.exists() and missing: raise SystemExit(f'faltan archivos: {missing}')
out = {'skins': skins, 'consoles': consoles, 'songs': {s: songs[s] for s in sorted(used)},
       'games': {g: games[g] for g in sorted(set(skins.values()))}}
(root / 'web/src/data/musicTables.json').write_text(json.dumps(out, indent=1, sort_keys=True) + '\n')
print(len(skins), 'skins,', len(used), 'canciones')
print({k: v for k, v in sorted(skins.items(), key=lambda x: int(x[0]))})
