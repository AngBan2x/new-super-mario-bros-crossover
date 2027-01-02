// PauseMenu → OptionsMenu → General / Sound options, and the quit confirmation.
import { PauseState, type PauseKey } from '../src/core/pauseMenu.ts';
import { DEFAULT_SKINS, RANDOM_SKIN } from '../src/core/skins.ts';
import { SIM_DT } from '../src/core/fixedStep.ts';
import { ok, done } from './helpers.ts';

import { newProgress, type Cheats } from '../src/core/cheats.ts';
const c = { sfx: true, music: true, coinSound: 'normal' as 'normal' | 'quiet' | 'off', fps: 60, frameskip: true, classicScroll: true, lang: 'en' as 'en' | 'es', cheatNotify: true, cheats: { on: {}, unlocked: ['levelSelect'] } as Cheats, progress: newProgress(), pack: 'Smb' as 'Smb' | 'Special' | 'LostLevels', difficulty: 'normal' as 'easy' | 'normal' | 'hard', ...structuredClone(DEFAULT_SKINS) };
const m = new PauseState(c);
const grow = () => { for (let i = 0; i < 20; i++) m.step(SIM_DT); };
const press = (k: PauseKey) => { const r = m.press(k); grow(); return r; };
const ids = () => m.lines.map((l) => l.id).join();
const at = () => m.lines[m.cursor]!.id;
const value = (id: string) => m.lines.find((l) => l.id === id)!.value;
const go = (id: string) => { while (at() !== id) press('down'); };

ok(!m.open && press('confirm') === null, 'closed: keys do nothing');
m.press('pause'); ok(m.open && m.boxScale < 1, 'the pause button opens a box that grows');
grow();
ok(ids() === 'resume,loadSave,options,links,levelSelect,restart,quit' && at() === 'resume', 'PauseMenu items');
ok(press('confirm')?.action === 'resume' && !m.open, 'resume');
press('pause'); go('loadSave'); ok(press('confirm') === null, 'load/save waits for 6G');
go('options'); ok(press('confirm')?.sfx === 'coin', 'options');
ok(ids() === 'setButtons,general,sound,skins,cheats,back' && at() === 'setButtons', 'OptionsMenu items');
ok(m.lines.filter((l) => l.disabled).map((l) => l.id).join() === 'setButtons', 'still to come');

go('general'); press('confirm');
ok(ids() === 'fullScreen,frameRate,frameskip,language,disableCharacters,classicSpecial,tutorials,cheatNotify,gameBoyFilter,back', 'general options');
ok(value('cheatNotify') === 'on' && value('frameRate') === '60' && value('language') === 'en', 'values');
go('fullScreen'); ok(press('confirm')?.action === 'fullscreen', 'full screen');
go('cheatNotify'); ok(press('confirm')?.changed === true && !c.cheatNotify && value('cheatNotify') === 'off', 'cheat notify');
go('frameRate'); press('left'); ok(c.fps === 45, 'frame rate'); press('right'); press('right'); ok(c.fps === 15, 'wraps');
go('frameskip'); press('right'); ok(!c.frameskip, 'frameskip');
go('language'); press('right'); ok(c.lang === 'es' && value('language') === 'es', 'language');
go('back'); press('confirm'); ok(at() === 'general', 'back returns to the same item');

go('sound'); press('confirm');
ok(ids() === 'sfx,music,musicType,musicSet,coinSound,back', 'sound options');
press('confirm'); ok(!c.sfx && value('sfx') === 'off', 'sfx');
go('music'); press('confirm'); ok(!c.music, 'music');
go('coinSound'); press('right'); ok(c.coinSound === 'quiet', 'coin sound'); press('left'); press('left'); ok(c.coinSound === 'off', 'wraps');
ok(press('cancel')?.sfx === 'hitCeiling' && at() === 'sound', 'attack goes back');
press('cancel'); ok(at() === 'options', 'to the pause menu');

go('levelSelect'); ok(press('confirm')?.sfx === 'coin' && ids() === 'mapPack,mapDifficulty,worldNumber,levelNumber,goToWorld,backToMain', 'LevelSelectMenu');
go('backToMain'); press('confirm'); ok(at() === 'levelSelect', 'back to the pause menu');
m.press('pause'); m.press('pause'); grow(); ok(at() === 'levelSelect', 'the pause menu remembers its line');
go('restart'); ok(press('confirm')?.action === 'restart' && !m.open, 'restart level (port addition)');
press('pause'); go('quit'); press('confirm');
ok(ids() === 'cancel,okay' && m.message === 'quit' && at() === 'cancel', 'quitting asks first');
press('confirm'); ok(at() === 'quit' && !m.message, 'cancel');
press('confirm'); go('okay'); ok(press('confirm')?.action === 'quit' && !m.open, 'okay');

press('pause'); go('options'); press('confirm'); go('sound'); press('confirm');
ok(press('pause')?.action === 'resume' && !m.open, 'the pause button closes from any depth');
press('pause'); ok(ids().startsWith('resume'), 'and reopens on the pause menu');
ok(press('cancel')?.action === 'resume', 'attack on the pause menu resumes');
// "back" sounds like the run button, whichever way it is chosen
m.press('pause'); if (!m.open) m.press('pause');
grow(); go('options'); press('confirm'); go('back'); ok(press('confirm')?.sfx === 'hitCeiling', 'back line: block sound');
go('quit'); press('confirm'); go('cancel'); ok(press('confirm')?.sfx === 'hitCeiling', 'cancel line: block sound');
go('options'); press('confirm'); go('sound'); press('confirm'); go('coinSound');
ok(press('right')?.sfx === 'coin', 'changing the coin sound chimes, at the new volume');
// GraphicsOptions
{
  const c2 = { ...c, ...structuredClone(DEFAULT_SKINS) };
  let inTitle = false;
  const p = new PauseState(c2, () => inTitle, () => 0);
  const grow2 = () => { for (let i = 0; i < 20; i++) p.step(SIM_DT); };
  const key = (k: PauseKey) => { const r = p.press(k); grow2(); return r; };
  const to = (id: string) => { while (p.lines[p.cursor]!.id !== id) key('down'); };
  const list = () => p.lines.map((l) => l.id).join();
  const skins = () => { if (p.open) key('pause'); key('pause'); to('options'); key('confirm'); to('skins'); key('confirm'); };
  skins();
  ok(list() === 'changeCharSkin,changeMapSkin,disableSkins,randomMapSkin,enemySkin,interfaceSkin,back', 'GraphicsOptions items');
  to('enemySkin'); ok(p.lines[p.cursor]!.value === 'mapSkin', 'enemies follow the map skin');
  key('right'); ok(c2.enemySkin === 0 && p.lines[p.cursor]!.value === 'SMB NES' && p.lines[p.cursor]!.literal === true, 'next enemy skin');
  key('left'); key('left'); ok(c2.enemySkin === RANDOM_SKIN && p.lines[p.cursor]!.value === 'random', 'back to random');
  to('interfaceSkin'); key('right'); ok(c2.interfaceSkin === 0, 'interface skin');
  to('changeCharSkin'); key('confirm');
  ok(p.grid?.kind === 'char' && !p.grid.disable && p.grid.items[p.grid.state.index] === 0 && p.lines.length === 0, "Mario's skin grid");
  key('right'); ok(c2.charSkin === 1, 'the skin changes as the cursor moves');
  ok(key('cancel')?.sfx === 'hitCeiling' && c2.charSkin === 0 && p.page === 'skins', 'attack puts the old skin back');
  key('confirm'); key('right'); ok(key('confirm')?.sfx === 'coin' && c2.charSkin === 1 && p.page === 'skins', 'jump keeps it');
  key('confirm'); key('right'); ok(key('pause')?.action === 'resume' && c2.charSkin === 1, 'pause puts it back and closes');
  skins(); to('changeMapSkin'); key('confirm'); key('right');
  ok(p.grid?.kind === 'map' && c2.mapSkin === 0, 'the map skin waits for the choice');
  ok(key('confirm')?.changed === true && c2.mapSkin === 1, 'chosen map skin');
  key('confirm'); key('special'); ok(c2.mapSkin === 0 && !c2.randomMapSkin, 'special: a random one, without turning the setting on');
  to('randomMapSkin'); key('confirm'); to('changeMapSkin'); key('confirm');
  ok(p.page === 'noMapSkin' && p.message === 'noMapSkin' && list() === 'okay', 'cannot change it while random');
  key('confirm'); ok(p.page === 'skins', 'okay returns');
  to('randomMapSkin'); key('confirm');
  to('disableSkins'); key('confirm');
  ok(list() === 'disableCharSkins,disableMapSkins,enableAll,only8bit,only16bit,onlyGb,classic,classic16,onlySharp,onlyAtari,back', 'DisableSkinsMenu');
  to('disableMapSkins'); key('confirm'); ok(p.grid?.disable === true && p.grid.items.length === 17, 'every map skin is listed');
  key('confirm'); ok(c2.hiddenMaps.includes(0) && c2.mapSkin !== 0, 'hiding the current skin moves to another');
  key('confirm'); ok(!c2.hiddenMaps.includes(0), 'and back');
  key('cancel'); to('classic'); key('confirm'); ok(c2.mapSkin === 0 && c2.charSkin === 0 && c2.hiddenMaps.length === 16, 'preset');
  key('cancel'); ok(list() === 'disableSkins,randomMapSkin,enemySkin,interfaceSkin,back', 'one skin left: nothing to change');
  to('disableSkins'); key('confirm'); to('enableAll'); key('confirm'); key('cancel');
  key('pause'); inTitle = true; skins(); ok(!list().includes('changeCharSkin'), 'not on the title screen');
  // from the title's start menu
  key('pause'); p.openOptions(); grow2(); ok(p.open && p.page === 'options', 'title options');
  ok(!p.freezesWorld, 'the title demo goes on behind its options');
  to('back'); ok(key('confirm')?.action === 'closed' && !p.open, 'back returns to the title');
  key('pause'); ok(p.open && p.freezesWorld, 'the pause menu freezes the game'); key('pause'); ok(!p.freezesWorld, 'closed again');
  inTitle = true;
  p.openOptions(); grow2(); ok(key('cancel')?.action === 'closed', 'so does attack');
}
// CheatMenu and LevelSelectMenu
{
  const c3 = { ...c, ...structuredClone(DEFAULT_SKINS), cheats: { on: {}, unlocked: [] } as Cheats, classicScroll: true };
  const p = new PauseState(c3, () => false, () => 0, () => '3-2');
  const grow3 = () => { for (let i = 0; i < 20; i++) p.step(SIM_DT); };
  const key = (k: PauseKey) => { const r = p.press(k); grow3(); return r; };
  const to = (id: string) => { while (p.lines[p.cursor]!.id !== id) key('down'); };
  const line = (id: string) => p.lines.find((l) => l.id === id);
  key('pause'); ok(!line('levelSelect'), 'level select is not in the pause menu until unlocked');
  to('options'); key('confirm'); to('cheats'); ok(key('confirm')?.sfx === 'coin' && p.lines[0]!.id === 'levelSelect' && p.lines[0]!.hidden === true, 'its line is in the cheats, hidden');
  ok(p.scrollTop() === 0, 'MenuBox shows nine lines');
  for (let i = 0; i < 9; i++) key('down');
  ok(p.scrollTop() === 1, 'and scrolls by one past the last shown');
  key('up'); ok(p.scrollTop() === 1, 'moving back inside does not scroll');
  for (let i = 0; i < 8; i++) key('up');
  ok(p.scrollTop() === 0 && p.cursor === 0, 'to the first');
  key('up'); ok(p.scrollTop() === p.lines.length - 9, 'wrapping to the last shows the end');
  key('down');
  ok(line('invincible')!.hidden === true && line('classicScroll')!.value === 'on', 'locked cheats hide their name and value');
  to('invincible'); key('confirm'); ok(p.message === 'lock.invincible' && p.lines[0]!.id === 'okay', 'a locked cheat says how to unlock it');
  key('confirm'); ok(p.lines[p.cursor]!.id === 'invincible' && !p.message, 'and comes back');
  to('classicScroll'); key('confirm'); ok(!c3.classicScroll && line('classicScroll')!.value === 'off', 'classic screen scroll is a cheat');
  to('enterCode'); key('confirm'); ok(p.enteringCode, 'entering the code');
  ok(key('down')?.sfx === 'hitCeiling' && !p.enteringCode && c3.cheats.unlocked.length === 0, 'a wrong key ends it');
  key('confirm');
  let last;
  for (const k of ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'cancel', 'confirm'] as const) last = key(k);
  ok(last?.sfx === 'newLife' && !line('enterCode') && !line('levelSelect') && !line('invincible')!.hidden, 'the code unlocks everything');
  to('invincible'); key('confirm'); ok(c3.cheats.on.invincible === true && line('invincible')!.value === 'on', 'switched on');
  ok(line('everyoneCanStomp')!.disabled === true, 'what Mario has no use for is greyed');
  key('cancel'); ok(p.lines[p.cursor]!.id === 'cheats', 'attack goes back to the options');
  key('cancel'); to('levelSelect'); key('confirm');
  ok(line('worldNumber')!.value === '3' && line('levelNumber')!.value === '2' && line('goToWorld')!.value === '3-2', 'starts at the current level');
  to('worldNumber'); key('left'); key('left'); key('left'); ok(line('worldNumber')!.value === '8', 'SMB has eight worlds');
  to('mapPack'); key('right'); key('right'); ok(line('mapPack')!.value === 'LostLevels' && c3.pack === 'Smb', 'nothing changes before going');
  to('worldNumber'); key('left'); key('right'); key('right'); key('right'); key('right'); key('right'); key('right');
  ok(line('worldNumber')!.value === 'D', 'Lost Levels reach world D');
  to('goToWorld'); const r = key('confirm');
  ok(r?.action === 'goToLevel' && r.level === '13-2' && c3.pack === 'LostLevels' && !p.open, 'go to world');
}
done();
