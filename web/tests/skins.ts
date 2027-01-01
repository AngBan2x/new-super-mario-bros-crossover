/** Skin choices: AS3 GameSettings (change*Skin), StatManager (enabled skins and presets), BmdInfo and Mario (orders, names). */
import { ok, done } from './helpers.ts';
import { MAP_ORDER, CHAR_ORDER, RANDOM_SKIN, USE_MAP_SKIN, INVISIBLE_SKIN, DEFAULT_SKINS, skinName, mapSkinInfo, charSkinInfo, nextSkinSetting, resolveSkin,
  mapEnabled, charEnabled, toggleSkin, applyPreset, randomEnabled, validSkins, type SkinChoices } from '../src/core/skins.ts';

const fresh = (): SkinChoices => structuredClone(DEFAULT_SKINS);
ok(MAP_ORDER.length === 17 && CHAR_ORDER.length === 16, '17 map skins, 16 of Mario');
ok(MAP_ORDER.slice(0, 4).join() === '0,1,12,13' && CHAR_ORDER.slice(0, 4).join() === '0,1,7,8', 'menu order');
ok(fresh().charSkin === 0 && fresh().mapSkin === 0 && fresh().enemySkin === USE_MAP_SKIN && fresh().interfaceSkin === USE_MAP_SKIN, 'defaults');
ok(!mapEnabled(fresh(), INVISIBLE_SKIN) && mapEnabled(fresh(), 16) && charEnabled(fresh(), 15), 'only invisible starts hidden');
ok(mapSkinInfo(10).game === 'Super Mario World' && mapSkinInfo(7).game === 'SMB (Invisible)' && mapSkinInfo(2).game === 'Super Mario Land 2', 'the grid shows the name of the game (Game.shortName or fullName)');
ok(skinName(0) === 'SMB NES' && skinName(RANDOM_SKIN) === 'random' && skinName(USE_MAP_SKIN) === 'map skin', 'names');
ok(mapSkinInfo(12).game === 'Super Mario Bros. 2' && charSkinInfo(10).name === 'Toad' && charSkinInfo(0).name === 'Mario' && charSkinInfo(2).game === 'Super Mario Land 2', 'name and source game');

// enemy / interface skin value: the menu order, then random, then map skin
let s = fresh();
ok(nextSkinSetting(s, 0, 1) === 1 && nextSkinSetting(s, 1, 1) === 12, 'follows the menu order');
ok(nextSkinSetting(s, 5, 1) === RANDOM_SKIN, 'after the last one (invisible is hidden) comes random');
ok(nextSkinSetting(s, RANDOM_SKIN, 1) === USE_MAP_SKIN && nextSkinSetting(s, USE_MAP_SKIN, 1) === 0, 'then map skin, then around');
ok(nextSkinSetting(s, 0, -1) === USE_MAP_SKIN && nextSkinSetting(s, RANDOM_SKIN, -1) === 5, 'backwards');
toggleSkin(s, 'map', 1);
ok(nextSkinSetting(s, 0, 1) === 12, 'hidden skins are skipped');

ok(resolveSkin(s, USE_MAP_SKIN, 9, () => 0) === 9 && resolveSkin(s, 3, 9, () => 0) === 3, 'map skin or a fixed one');
ok(resolveSkin(s, RANDOM_SKIN, 9, () => 0.999) !== INVISIBLE_SKIN && mapEnabled(s, resolveSkin(s, RANDOM_SKIN, 9, () => 0.5)), 'random picks a shown one');
ok(randomEnabled(s, 'char', () => 0) === 0, 'random character skin');

s = fresh(); applyPreset(s, 'classic');
ok(MAP_ORDER.filter((n) => mapEnabled(s, n)).join() === '0' && CHAR_ORDER.filter((n) => charEnabled(s, n)).join() === '0', 'classic');
ok(toggleSkin(s, 'map', 0) === false && mapEnabled(s, 0), 'the last one cannot be hidden');
ok(toggleSkin(s, 'map', 3) && mapEnabled(s, 3), 'show again');
applyPreset(s, 'classic16'); ok(mapEnabled(s, 1) && charEnabled(s, 1) && !mapEnabled(s, 0), 'classic 16-bit');
applyPreset(s, 'gb'); ok(MAP_ORDER.filter((n) => mapEnabled(s, n)).join() === '2' && CHAR_ORDER.filter((n) => charEnabled(s, n)).join() === '2,14', 'game boy');
applyPreset(s, '8bit'); ok(mapEnabled(s, 2) && mapEnabled(s, 0) && !mapEnabled(s, 1) && !mapEnabled(s, 7), '8-bit includes game boy, not invisible');
applyPreset(s, '16bit'); ok(MAP_ORDER.filter((n) => mapEnabled(s, n)).join() === '1,13,4,10', '16-bit');
applyPreset(s, 'sharp'); ok(MAP_ORDER.filter((n) => mapEnabled(s, n)).join() === '14' && charEnabled(s, 13) && !charEnabled(s, 0), 'sharp x1');
applyPreset(s, 'atari'); ok(mapEnabled(s, 8) && charEnabled(s, 11), 'atari');
applyPreset(s, 'all'); ok(mapEnabled(s, 0) && !mapEnabled(s, INVISIBLE_SKIN), 'all but invisible');

// saved data: bad values fall back, and a hidden current skin gives way to a shown one
const bad = validSkins({ charSkin: 40, mapSkin: 'x', enemySkin: -1, interfaceSkin: 3, hiddenMaps: [0, 99], hiddenChars: 'no' });
ok(bad.charSkin === 0 && bad.mapSkin === 1 && bad.enemySkin === USE_MAP_SKIN && bad.interfaceSkin === 3 && bad.hiddenMaps.join() === '0' && bad.hiddenChars.length === 0, 'validation');
done();
