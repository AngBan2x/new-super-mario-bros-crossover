// NewGameOptionsMenu + DifficultySettingsMenu, opened by "new game" on the title screen.
import { newProgress } from '../src/core/cheats.ts';
import { DEFAULT_SKINS } from '../src/core/skins.ts';
import { TitleScreen, type TitleKey } from '../src/core/titleScreen.ts';
import { DEFAULT_RULES } from '../src/core/rules.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { PauseState } from '../src/core/pauseMenu.ts';
import { titleChoices } from '../src/core/newGameMenu.ts';
import { t, setLanguage, type StringKey } from '../src/i18n/index.ts';
import { ok, done } from './helpers.ts';

const choices = { pack: 'Smb' as 'Smb' | 'Special' | 'LostLevels', difficulty: 'normal' as 'easy' | 'normal' | 'hard', rules: { ...DEFAULT_RULES } };
const s = new TitleScreen(choices);
const grow = () => { for (let i = 0; i < 20; i++) s.step(SIM_DT); };
const press = (k: TitleKey) => { const r = s.press(k); grow(); return r; };
const ids = () => s.lines.map((l) => l.id).join();
const value = (id: string) => s.lines.find((l) => l.id === id)!.value;
const go = (id: string) => { while (s.lines[s.cursor]!.id !== id) press('down'); };

press('other');
ok(ids() === 'newGame,loadGame,options', 'start menu');
const opened = s.press('confirm');
ok(opened?.sfx === 'coin' && opened.choice === undefined, 'new game does not start the game yet');
ok(s.boxScale < 1, 'it opens another box');
grow();
ok(ids() === 'mapPack,mapDifficulty,gameMode,powerupMode,weapons,more,fullScreen,start', 'the new game options');
ok(s.cursor === 0 && value('mapPack') === 'Smb' && value('mapDifficulty') === 'normal', 'defaults');
ok(s.lines.filter((l) => l.disabled).map((l) => l.id).join() === 'gameMode,powerupMode,weapons', 'what needs other characters is greyed out');

ok(press('confirm')?.sfx === 'coin' && choices.pack === 'Special', 'jump changes to the next value');
press('right'); ok(choices.pack === 'LostLevels', 'so does right');
press('right'); ok(choices.pack === 'Smb', 'values wrap');
press('left'); ok(choices.pack === 'LostLevels', 'left goes back');
go('mapDifficulty'); press('left'); ok(choices.difficulty === 'easy', 'map difficulty');
go('gameMode'); ok(press('confirm') === null, 'a greyed item does nothing');
go('start'); ok(press('right') === null && press('left') === null, 'left and right only change values');
go('fullScreen'); ok(press('confirm')?.fullscreen === true, 'full screen');

go('more'); press('confirm');
ok(ids() === 'lives,strength,whenHit,dropRate,piranhas,goombas,enemySpeed,back', 'more settings');
ok(value('lives') === '3' && value('strength') === 'normal' && value('whenHit') === 'previousState' && value('piranhas') === 'somePipes' && value('goombas') === 'goomba' && value('enemySpeed') === 'normal', 'their defaults');
press('confirm'); ok(choices.rules.lives === 5, 'lives 1, 3, 5, 7, 10');
go('enemySpeed'); press('confirm'); ok(choices.rules.fastEnemies && value('enemySpeed') === 'fast', 'enemy speed');
go('goombas'); press('left'); ok(choices.rules.goombas === 'spikeTop', 'goombas');
go('dropRate'); ok(press('confirm') === null, 'item drop rate is for other characters');
go('back'); ok(press('confirm')?.sfx === 'hitCeiling', 'back');
ok(s.lines[s.cursor]!.id === 'more', 'returns to the options on the same item');
press('confirm');
ok(press('cancel')?.sfx === 'hitCeiling' && s.lines[s.cursor]!.id === 'more', 'attack also goes back');
ok(press('cancel')?.sfx === 'hitCeiling' && ids() === 'newGame,loadGame,options' && s.cursor === 0, 'and from the options to the start menu');
press('confirm'); go('start');
ok(press('confirm')?.choice === 'newGame', 'start game');
ok(press('confirm') === null, 'only once');

const all = new TitleScreen();
const seen: string[] = [];
const collect = () => { for (const l of all.lines) { seen.push(`menu.${l.id}`); if (l.value && !/^\d+$/.test(l.value)) seen.push(`val.${l.value}`); } };
const step = () => { for (let i = 0; i < 20; i++) all.step(SIM_DT); };
all.press('other'); step(); collect(); all.press('confirm'); step(); collect();
while (all.lines[all.cursor]!.id !== 'more') { all.press('down'); }
all.press('confirm'); step();
for (let i = 0; i < 8; i++) { for (let v = 0; v < 6; v++) { collect(); all.press('right'); } all.press('down'); }
const missing = (['en', 'es'] as const).flatMap((lang) => { setLanguage(lang); return seen.filter((k) => { try { return !t(k as StringKey); } catch { return true; } }); });
const pause = new PauseState({ sfx: true, music: true, coinSound: 'normal', fps: 60, frameskip: true, classicScroll: true, lang: 'en', cheatNotify: true, cheats: { on: {}, unlocked: [] }, progress: newProgress(), pack: 'Smb' as const, difficulty: 'normal' as const, ...structuredClone(DEFAULT_SKINS) });
const growPause = () => { for (let i = 0; i < 20; i++) pause.step(SIM_DT); };
pause.press('pause'); growPause();
const visit = () => { for (const l of pause.lines) for (let v = 0; v < 6; v++) { seen.push(`menu.${l.id}`); if (l.value && !/^\d+$/.test(l.value)) seen.push(`val.${l.value}`); } };
const enter = (id: string) => { while (pause.lines[pause.cursor]!.id !== id) pause.press('down'); pause.press('confirm'); growPause(); visit(); };
visit(); enter('options'); enter('general'); pause.press('cancel'); growPause(); enter('sound');
seen.push('val.quiet', 'val.off', 'val.es', 'menu.quitConfirm');
missing.push(...(['en', 'es'] as const).flatMap((lang) => { setLanguage(lang); return seen.filter((k) => { try { return !t(k as StringKey); } catch { return true; } }); }));
ok(missing.length === 0, `every menu line has its text (${[...new Set(missing)].join()})`);

// The title level ignores the choices (Level.buildLevel / TitleLevel): SMB, NORMAL, its own piranhas and goombas.
const mine = { pack: 'LostLevels' as const, difficulty: 'hard' as const, rules: { ...DEFAULT_RULES, piranhas: 'redAll' as const, goombas: 'spiny' as const, fastEnemies: true } };
const bg = titleChoices(mine);
ok(bg.pack === 'Smb' && bg.difficulty === 'normal' && bg.rules.piranhas === 'somePipes' && bg.rules.goombas === 'off', 'the demo is always SMB in normal');
ok(bg.rules.fastEnemies, 'enemy speed is not forced, as in the original');
ok(mine.pack === 'LostLevels' && mine.difficulty === 'hard' && mine.rules.goombas === 'spiny', 'and the choices are kept');
done();
