// SoundManager.changeMusic + Game*.createPlayList: which song plays when (tables from tools/extract_music.py).
import { existsSync } from 'node:fs';
import { levelSong, musicFor, type MusicState } from '../src/core/music.ts';
import { Game } from '../src/core/game.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { makeBowser } from '../src/core/bowser.ts';
import { parseLevel } from '../src/core/levelParser.ts';
import { readFileSync } from 'node:fs';
import tables from '../src/data/musicTables.json' with { type: 'json' };
import { ok, done, idle, run } from './helpers.ts';

// Tables
const file = (skin: number, type = 'normal', hurry = false) => levelSong(skin, type, hurry)?.file;
const track = (type: string, hurry = false) => levelSong(0, type, hurry)?.track;
ok(file(0) === 'GameSuperMarioBros_NSF.bin' && levelSong(0, 'normal', false)!.volume === 0.6, 'skin 0 plays from the SMB NSF at volume 60');
ok(track('normal') === 0 && track('water') === 1 && track('underGround') === 2 && track('castle') === 4 && track('coinHeaven') === 6 && track('intro') === 7, 'NES tracks by area type');
ok(track('normal', true) === 9 && track('water', true) === 10 && track('castle', true) === 12 && track('intro', true) === 9, 'hurry versions, overworld as fallback');
ok(file(1) === 'GameSuperMarioBrosSnes_OverworldData.bin' && file(1, 'castle', true) === 'GameSuperMarioBrosSnes_CastleFastData.bin', 'SNES skin plays its own SPC files');
ok(file(10) === 'GameSuperMarioWorld_OverworldData.bin' && file(10, 'platform') === 'GameSuperMarioWorld_AthleticData.bin', 'SMW: athletic on platform levels');
ok(levelSong(10, 'normal', false, { theme: 99, set: 99 })!.file === 'GameSuperMarioWorld_OverworldData.bin', 'an unlisted theme keeps the level-type song');
// Blaster Master: by zone (area type), whatever the world. The original's per-area theme list only applies with BM map + BM character.
const bm = Number(Object.entries(tables.skins).find(([, g]) => g === 'GameBlasterMaster')![0]);
const bmId = (type: string, theme: number, set: number) => levelSong(bm, type, false, { theme, set })!.track;
ok(bmId('normal', 1, 1) === bmId('normal', 5, 1) && bmId('normal', 1, 1) === levelSong(bm, 'normal', false)!.track, 'Blaster Master: worlds 1 and 3 overworlds share a song');
ok(bmId('castle', 1, 2) !== bmId('normal', 1, 1) && bmId('underGround', 2, 1) !== bmId('normal', 1, 1), 'Blaster Master: castle and underground have their own songs');
const skins = Object.keys(tables.skins).map(Number);
ok(skins.length === 17 && skins.every((s) => ['normal', 'water', 'underGround', 'castle'].every((t) => levelSong(s, t, false))), 'every skin has level music');
if (existsSync('public/assets/music')) ok(Object.values(tables.songs).every(([f]) => existsSync(`public/assets/music/${f}`)), 'every song file was extracted');

const levelSongFile = (id: string) => (tables.songs as unknown as Record<string, [string]>)[id]![0];

// Priorities
const base: MusicState = { stage: 'play', alive: true, areaId: 'a', mainArea: 'a', areaType: 'normal', skin: 0, hurry: -1, star: false, boss: false, finalBoss: false, winSong: false };
const at = (p: Partial<MusicState>) => musicFor({ ...base, ...p });
const n = (p: Partial<MusicState>) => at(p)?.song.track; // NES skin: 0-based NSF track
ok(at({})!.channel === 'main' && n({}) === 0, 'the main area plays on the main player');
ok(at({ areaId: 'b', areaType: 'pipeBonus' })!.channel === 'minor', 'other areas play on the secondary player');
ok(n({ alive: false }) === 14 && n({ gameOver: true }) === 15, 'death and game over jingles');
ok(n({ stage: 'flag' }) === undefined && n({ stage: 'walk' }) === undefined && n({ stage: 'walk', winSong: true }) === 3 && n({ stage: 'castle', winSong: true }) === 3, 'silent on the pole, then the course clear song');
ok(['axe', 'exit', 'thanks', 'complete'].every((stage) => n({ stage }) === 5) && n({ stage: 'complete', winSong: true }) === 3, 'castle cleared fanfare');
ok(n({ stage: 'bridge', areaType: 'castle' }) === 4, 'the level song goes on while the bridge breaks');
ok(n({ star: true }) === 6 && at({ star: true })!.channel === 'minor' && n({ star: true, hurry: 30 }) === 6, 'star music on the secondary player, with no hurry version');
ok(n({ hurry: 0.5 }) === 8 && n({ hurry: 5 }) === 9, 'time running out: warning jingle, then the hurry version');
ok(n({ hurry: 0.5, star: true }) === 6, 'the star takes over the warning');
ok(musicFor({ ...base, skin: 1, hurry: 0.5 })!.song.file === 'GameSuperMarioBrosSnes_TimeUpWarningData.bin', '16-bit skins use the SNES warning');
ok(n({ areaType: 'castle', boss: true, hurry: 30 }) === 4, 'the boss song has no hurry version');
ok(musicFor({ ...base, skin: 10, boss: true })!.song.file === 'GameSuperMarioWorld_BossData.bin' && musicFor({ ...base, skin: 10, boss: true, finalBoss: true })!.song.file === 'GameSuperMarioWorld_KingBowserData.bin', 'boss and final boss');
// Blaster Master and Zelda II have no death song of their own: Mario plays the one of his character skin's game.
ok(at({ skin: 6, alive: false })?.song.file === levelSongFile('GameSuperMarioWorld.SngDie'), 'Blaster Master skin: Mario 006 dies with the SMW jingle');
ok(at({ skin: 9, alive: false })?.song.file === levelSongFile('GameSuperMarioBros3Snes.SngPlayerDown'), 'Zelda II skin: Mario 009 dies with the SMB3 SNES jingle');
ok(skins.every((s) => at({ skin: s, alive: false })), 'every skin has a death jingle');

// Game state the music depends on
const xml = readFileSync('../assets/documents/levelDataSmb.xml', 'utf8');
const load = (id: string) => { const lv = parseLevel(xml, id); const g = new Game(lv.areas.get(lv.mainArea)!, { time: lv.time, levelId: lv.id }); run(g, 2); return g; };
{ const g = load('1-1'); ok(g.hurryTime < 0, 'no hurry at the start'); g.state.time = 99; run(g, 1); ok(g.hurryTime > 0.9 && g.hurryTime < 1.1, 'hurry starts at 99'); g.state.time = 150; g.step(SIM_DT, idle); ok(g.hurryTime < 0, 'a clock pickup cancels it'); }
{ const g = load('1-4'); ok(!g.bossSeen, 'Bowser not on screen yet');
  const b = makeBowser({ kind: 'enemy', name: 'enemyBowser', x: 300, y: 300, col: 9, row: 9, props: {} } as never, [], 1); b.x = g.mario.x + 200; g.world.add(b); g.world.viewLeft = 0; g.step(SIM_DT, idle); ok(g.bossSeen, 'Bowser on screen starts the boss music'); }
{ const g = load('1-1'); const p = g.world.pole!; g.mario.reset(p.x - 20, p.base);
  for (let i = 0; i < 600 && g.stage !== 'walk'; i++) g.step(SIM_DT, { ...idle, right: true });
  ok(g.stage === 'walk' && !g.winSong, 'walking off the pole');
  run(g, 0.3); ok(g.winSong, 'course clear song 250 ms later');
  g.state.time = 0; let secs = 0.3; while (g.stage !== 'complete' && secs < 30) { g.step(SIM_DT, idle); secs += SIM_DT; }
  ok(g.stage === 'complete' && secs >= 6.6, `the level waits for the song (${secs.toFixed(1)} s)`); }
done();
