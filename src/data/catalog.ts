/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AreaType,
  CampaignId,
  CharacterId,
  CharacterMeta,
  CheatSettings,
  GameSettingsState,
  MapSkinSetDef,
  StatProgressState,
  SubWeaponId,
} from '../types';
import themeTablesJson from './themeTables.json';

export const SCREEN_WIDTH = 512;
export const SCREEN_HEIGHT = 480;
export const TILE_SIZE = 32;
export const BMD_SCALE = 2;

export const CAMPAIGN_LIST: Array<{
  id: CampaignId;
  name: string;
  shortName: string;
  subtitle: string;
  xmlUrl: string | null;
}> = [
  {
    id: 'smb',
    name: 'Super Mario Bros.',
    shortName: 'SMB1',
    subtitle: '33 Classic Stages across Worlds 1–8',
    xmlUrl: '/assets/extracted/campaigns/levelDataSmb.xml',
  },
  {
    id: 'lostLevels',
    name: 'SMB: The Lost Levels',
    shortName: 'Lost Levels',
    subtitle: '52 Challenging Stages across Worlds 1–D',
    xmlUrl: '/assets/extracted/campaigns/levelDataLostLevels.xml',
  },
  {
    id: 'special',
    name: 'Super Mario Bros. Special',
    shortName: 'Special',
    subtitle: '32 Remixed Hudson Stages & Unique Enemies',
    xmlUrl: '/assets/extracted/campaigns/levelDataSpecial.xml',
  },
  {
    id: 'custom',
    name: 'Custom Studio Maps',
    shortName: 'Custom',
    subtitle: 'User-built & imported XML courses',
    xmlUrl: null,
  },
];

export const MAP_SKIN_SETS: MapSkinSetDef[] = [
  { skinNum: 0, name: 'SMB NES', shortName: 'SMB NES', consoleTag: 'NES' },
  { skinNum: 1, name: 'SMB SNES', shortName: 'SMB SNES', consoleTag: 'SNES' },
  { skinNum: 2, name: 'SML2', shortName: 'SML2', consoleTag: 'GB' },
  { skinNum: 3, name: 'SMB3 NES', shortName: 'SMB3 NES', consoleTag: 'NES' },
  { skinNum: 4, name: 'SMB3 SNES', shortName: 'SMB3 SNES', consoleTag: 'SNES' },
  { skinNum: 5, name: 'Demon Returns', shortName: 'Demon Returns', consoleTag: 'NES' },
  { skinNum: 6, name: 'Blaster Master', shortName: 'Blaster Master', consoleTag: 'NES' },
  { skinNum: 7, name: 'Invisible', shortName: 'Invisible', consoleTag: 'NES' },
  { skinNum: 8, name: 'Atari', shortName: 'Atari', consoleTag: '2600' },
  { skinNum: 9, name: 'Zelda II', shortName: 'Zelda II', consoleTag: 'NES' },
  { skinNum: 10, name: 'SMW', shortName: 'SMW', consoleTag: 'SNES' },
  { skinNum: 11, name: 'SMB: Lost Levels', shortName: 'SMB: Lost Levels', consoleTag: 'SNES' },
  { skinNum: 12, name: 'SMB2 NES', shortName: 'SMB2 NES', consoleTag: 'NES' },
  { skinNum: 13, name: 'SMB2 SNES', shortName: 'SMB2 SNES', consoleTag: 'SNES' },
  { skinNum: 14, name: 'SMB Special', shortName: 'SMB Special', consoleTag: 'PC-88' },
  { skinNum: 15, name: 'Castlevania', shortName: 'Castlevania', consoleTag: 'NES' },
  { skinNum: 16, name: 'SMB: ANN', shortName: 'SMB: ANN', consoleTag: 'NES' },
];

/** Exact AS3 BmdInfo.MAIN_SKIN_ORDER for MapSkinMenu grid. */
export const MAIN_MAP_SKIN_ORDER: number[] = [
  0, 1, 12, 13, 3, 4, 10, 2, 11, 16, 14, 8, 6, 15, 9, 5, 7,
];

export const CLASSIC_WEAPON_CHOICES: Record<
  'bass' | 'billFirst' | 'billSecond' | 'link' | 'megaman' | 'ryuStart' | 'ryuExtra' | 'samus' | 'simonStart' | 'simonExtra' | 'sophia',
  { label: string; options: SubWeaponId[] }
> = {
  link: { label: 'Link Sub-Weapon', options: ['boomerang', 'magic_boomerang', 'bomb', 'bow'] },
  megaman: {
    label: 'Mega Man Weapon',
    options: ['metal_blade', 'pharaoh_shot', 'flame_blast', 'hard_knuckle', 'rush_coil'],
  },
  bass: {
    label: 'Bass Weapon',
    options: ['water_shield', 'screw_crusher', 'flame_blast', 'hard_knuckle', 'rush_coil'],
  },
  samus: { label: 'Samus Beam/Ord', options: ['missile', 'ice_beam', 'wave_beam', 'bomb_morph'] },
  simonStart: {
    label: 'Simon Slot 1',
    options: ['dagger', 'axe', 'cross', 'holy_water', 'stopwatch'],
  },
  simonExtra: {
    label: 'Simon Slot 2',
    options: ['cross', 'holy_water', 'axe', 'dagger', 'stopwatch'],
  },
  billFirst: {
    label: 'Bill Gun 1',
    options: ['machine_gun', 'spread_gun', 'laser_gun', 'flare_gun'],
  },
  billSecond: {
    label: 'Bill Gun 2',
    options: ['spread_gun', 'laser_gun', 'flare_gun', 'machine_gun'],
  },
  ryuStart: {
    label: 'Ryu Ninpo 1',
    options: ['shuriken', 'windmill_shuriken', 'fire_wheel'],
  },
  ryuExtra: {
    label: 'Ryu Ninpo 2',
    options: ['windmill_shuriken', 'fire_wheel', 'shuriken'],
  },
  sophia: {
    label: 'Sophia Special',
    options: ['sophia_missile', 'homing_missile', 'crusher_beam'],
  },
};

export const CHAR_ORDER: CharacterId[] = [
  'mario',
  'luigi',
  'link',
  'megaman',
  'bass',
  'samus',
  'simon',
  'bill',
  'ryu',
  'sophia',
];

export type CharSelectCell = CharacterId | 'map_skin' | 'random';

/** Authentic AS3 CharacterSelectBox 2x6 grid order. */
export const CHAR_SELECT_GRID_ORDER: CharSelectCell[] = [
  'mario',
  'luigi',
  'link',
  'samus',
  'simon',
  'map_skin',
  'megaman',
  'bass',
  'bill',
  'ryu',
  'sophia',
  'random',
];

export const ENEMY_SKIN_NUMS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16] as const;
export const TITLE_SKINS = [0, 1, 2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16] as const;

export const CHAR_META: Record<CharacterId, CharacterMeta> = {
  mario: {
    id: 'mario',
    charNum: 4,
    name: 'Mario',
    shortName: 'Mario',
    dialogName: 'Mario',
    title: 'Mushroom Kingdom Plumber',
    originGame: 'Super Mario Bros.',
    consoleTag: 'NES',
    accentColor: '#E52521',
    controlsHint: 'Hold Run to sprint; Attack throws Fireballs when powered',
    abilities: ['Tight Acceleration', 'Fireball Toss', 'Headbutt Brick Break'],
    bmdPrefix: 'Mario',
    portraitCid: 188,
    charSelEndDur: 1700,
    defaultPrincess: 'our princess',
    baseWidth: 26,
    baseHeight: 30,
    tallHeight: 56,
    walkSpeed: 175,
    runSpeed: 300,
    jumpPower: 630,
    gravity: 1500,
    acceleration: 350,
    runAcceleration: 350,
    groundFriction: 0.075,
    skidFriction: 0.03,
    crouchFriction: 0.05,
    jumpSpeedNormal: 400,
    jumpSpeedRun: 420,
    jumpRunThreshold: 175,
    jumpHeightMin: 38,
    jumpHeightNormal: 84,
    jumpHeightRun: 112,
    jumpCutFriction: 0.000001,
    maxFallSpeed: 600,
    gravityWater: 350,
    jumpPowerWater: 200,
    maxFallSpeedWater: 400,
    bouncyPitPower: 950,
    hasVariableJump: true,
    canSprint: true,
    defaultSkins: [
      { skinNum: 0, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Bros.', consoleTag: 'NES' },
      { skinNum: 1, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario All-Stars', consoleTag: 'SNES' },
      { skinNum: 7, name: 'Mario', hudName: 'Mario', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2', consoleTag: 'NES' },
      { skinNum: 8, name: 'Mario', hudName: 'Mario', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2 SNES', consoleTag: 'SNES' },
      { skinNum: 3, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Bros. 3', consoleTag: 'NES' },
      { skinNum: 9, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Bros. 3 SNES', consoleTag: 'SNES' },
      { skinNum: 6, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario World', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Land 2', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 14, name: 'Space Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Land 2', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 15, name: 'Modern Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario 3D World', consoleTag: '8B' },
      { skinNum: 13, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Bros. Special', consoleTag: '8B' },
      { skinNum: 11, name: 'Mario', hudName: 'Mario', princessName: 'our princess', sourceGame: 'Super Mario Bros.', consoleTag: '8B' },
      { skinNum: 10, name: 'Toad', hudName: 'Toad', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2', consoleTag: 'NES' },
      { skinNum: 12, name: 'Toad', hudName: 'Toad', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2 SNES', consoleTag: 'SNES' },
      { skinNum: 4, name: 'Demon Prince', hudName: 'Demon', princessName: 'our princess', sourceGame: 'Demon Returns', consoleTag: 'NES' },
      { skinNum: 5, name: 'Demon Prince', hudName: 'Demon', princessName: 'our princess', sourceGame: 'Super Demon Returns', consoleTag: 'SNES' },
    ],
  },
  luigi: {
    id: 'luigi',
    charNum: 3,
    name: 'Luigi',
    shortName: 'Luigi',
    dialogName: 'Luigi',
    title: 'High-Jumping Brother',
    originGame: 'Super Mario Bros.: The Lost Levels',
    consoleTag: 'FDS',
    accentColor: '#16A34A',
    controlsHint: 'Higher jump & floatier momentum; Fire Flower grants green/red fire',
    abilities: ['Higher Vertical Jump', 'Extended Air Drift', 'Fireball Toss'],
    bmdPrefix: 'Luigi',
    portraitCid: 188,
    charSelEndDur: 2000,
    defaultPrincess: 'your princess',
    baseWidth: 26,
    baseHeight: 30,
    tallHeight: 56,
    walkSpeed: 175,
    runSpeed: 300,
    jumpPower: 630,
    gravity: 1400,
    acceleration: 200,
    runAcceleration: 285,
    groundFriction: 0.2,
    skidFriction: 0.33,
    crouchFriction: 0.15,
    jumpSpeedNormal: 370,
    jumpSpeedRun: 430,
    jumpRunThreshold: 175,
    jumpHeightMin: 30,
    jumpHeightNormal: 128,
    jumpHeightRun: 136,
    jumpCutFriction: 1,
    maxFallSpeed: 480,
    gravityWater: 350,
    jumpPowerWater: 200,
    maxFallSpeedWater: 400,
    bouncyPitPower: 950,
    hasVariableJump: true,
    canSprint: true,
    defaultSkins: [
      { skinNum: 0, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros. Deluxe', consoleTag: '8B' },
      { skinNum: 1, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros. (SNES)', consoleTag: 'SNES' },
      { skinNum: 4, name: 'Luigi', hudName: 'Luigi', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2', consoleTag: 'NES' },
      { skinNum: 5, name: 'Luigi', hudName: 'Luigi', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2 SNES', consoleTag: 'SNES' },
      { skinNum: 3, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros. 3', consoleTag: 'NES' },
      { skinNum: 7, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros. 3 SNES', consoleTag: 'SNES' },
      { skinNum: 6, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario World', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Land 2', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 12, name: 'Space Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Land 2', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 13, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros.', consoleTag: 'NES' },
      { skinNum: 14, name: 'Modern Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario 3D World', consoleTag: '8B' },
      { skinNum: 11, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros.', consoleTag: '8B' },
      { skinNum: 9, name: 'Luigi', hudName: 'Luigi', princessName: 'your princess', sourceGame: 'Super Mario Bros.', consoleTag: '8B' },
      { skinNum: 8, name: 'Princess Toadstool', hudName: 'Toadstool', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2', consoleTag: 'NES' },
      { skinNum: 10, name: 'Princess Toadstool', hudName: 'Toadstool', princessName: 'the Subcon', sourceGame: 'Super Mario Bros. 2 SNES', consoleTag: 'SNES' },
    ],
  },
  link: {
    id: 'link',
    charNum: 2,
    name: 'Link',
    shortName: 'Link',
    dialogName: 'Link',
    title: 'Hero of Hyrule',
    originGame: 'The Legend of Zelda',
    consoleTag: 'NES',
    accentColor: '#15803D',
    controlsHint: 'Attack slashes sword; Hold Up/Down mid-air for Up/Down Thrust; Run fires Sub-Weapon',
    abilities: ['Up & Down Air Thrusts', 'Magic Shield Block', 'Boomerang / Bombs / Bow'],
    bmdPrefix: 'Link',
    portraitCid: 89,
    charSelEndDur: 1700,
    defaultPrincess: 'Princess Zelda',
    baseWidth: 27,
    baseHeight: 30,
    tallHeight: 30,
    walkSpeed: 175,
    runSpeed: 175,
    jumpPower: 600,
    gravity: 1300,
    gravityWater: 500,
    jumpPowerWater: 500,
    maxFallSpeed: 800,
    maxFallSpeedWater: 500,
    jumpCutFriction: 0.0001,
    bouncyPitPower: 950,
    bouncePower: 325,
    hasVariableJump: true,
    instantMove: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Link', hudName: 'Link', princessName: 'Princess Zelda', sourceGame: 'The Legend of Zelda', consoleTag: 'NES' },
      { skinNum: 1, name: 'Link', hudName: 'Link', princessName: 'Princess Zelda', sourceGame: 'The Legend of Zelda: A Link To The Past', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Link', hudName: 'Link', princessName: 'Marin', sourceGame: "The Legend of Zelda: Link's Awakening", consoleTag: 'GB', isGameBoy: true },
      { skinNum: 14, name: 'Link', hudName: 'Link', princessName: 'Princess Zelda', sourceGame: 'The Legend of Zelda', consoleTag: '8B' },
      { skinNum: 11, name: 'Link', hudName: 'Link', princessName: 'Princess Zelda', sourceGame: 'The Legend of Zelda', consoleTag: '8B' },
      { skinNum: 3, name: 'Dark Link', hudName: 'Dark Link', princessName: 'Ganon', sourceGame: 'Zelda II: The Adventure of Link', consoleTag: 'NES' },
      { skinNum: 4, name: 'Dark Link', hudName: 'Dark Link', princessName: 'Ganon', sourceGame: 'Zelda II: The Adventure of Link', consoleTag: 'SNES' },
      { skinNum: 5, name: 'Dark Link', hudName: 'Dark Link', princessName: 'Nightmare Ganon', sourceGame: 'The Legend of Zelda: Oracle of Ages', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 7, name: 'Princess Zelda', hudName: 'Zelda', princessName: 'Link', sourceGame: 'The Legend of Zelda', consoleTag: 'NES', description: 'Arrows deal more damage, sword attacks deal less damage' },
      { skinNum: 15, name: 'Princess Zelda', hudName: 'Zelda', princessName: 'Link', sourceGame: 'BS The Legend of Zelda', consoleTag: 'SNES', description: 'Arrows deal more damage, sword attacks deal less damage' },
      { skinNum: 17, name: 'Princess Zelda', hudName: 'Zelda', princessName: 'Link', sourceGame: 'The Legend of Zelda: Oracle of Seasons', consoleTag: 'GB', isGameBoy: true, description: 'Arrows deal more damage, sword attacks deal less damage' },
      { skinNum: 16, name: 'Ralph', hudName: 'Ralph', princessName: 'Nayru', sourceGame: 'The Legend of Zelda: Oracle of Ages', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 6, name: 'Old Man', hudName: 'Old Man', princessName: 'the old woman', sourceGame: 'The Legend of Zelda', consoleTag: 'NES' },
      { skinNum: 20, name: 'Old Man', hudName: 'Old Man', princessName: 'the old woman', sourceGame: 'BS The Legend of Zelda', consoleTag: 'SNES' },
      { skinNum: 21, name: 'Old Man', hudName: 'Old Man', princessName: 'the old woman', sourceGame: "The Legend of Zelda: Link's Awakening", consoleTag: 'GB', isGameBoy: true },
      { skinNum: 8, name: 'Hero', hudName: 'Hero', princessName: 'Princess Zelda', sourceGame: 'BS The Legend of Zelda', consoleTag: 'SNES' },
      { skinNum: 9, name: 'Heroine', hudName: 'Heroine', princessName: 'Princess Zelda', sourceGame: 'BS The Legend of Zelda', consoleTag: 'SNES' },
      { skinNum: 10, name: 'Christine', hudName: 'Christine', princessName: "Arkista's Ring", sourceGame: "Arkista's Ring", consoleTag: 'NES' },
      { skinNum: 13, name: 'Erdrick', hudName: 'Erdrick', princessName: 'Princess Gwaelin', sourceGame: 'Dragon Warrior', consoleTag: 'NES' },
      { skinNum: 19, name: 'Roto', hudName: 'Roto', princessName: 'Lady Lora', sourceGame: 'Dragon Quest I & II', consoleTag: 'SNES' },
      { skinNum: 18, name: 'Loto', hudName: 'Loto', princessName: 'Lady Laura', sourceGame: 'Dragon Quest I & II (GBC)', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 23, name: 'Cecil', hudName: 'Cecil', princessName: 'Rosa', sourceGame: 'Final Fantasy IV', consoleTag: 'SNES' },
      { skinNum: 22, name: 'Cecil', hudName: 'Cecil', princessName: 'Rosa', sourceGame: 'Final Fantasy IV', consoleTag: 'SNES' },
      { skinNum: 24, name: 'Bartz', hudName: 'Bartz', princessName: 'Boco', sourceGame: 'Final Fantasy V', consoleTag: 'SNES' },
      { skinNum: 12, name: 'Benjamin', hudName: 'Benjamin', princessName: 'Kaeli', sourceGame: 'Final Fantasy Mystic Quest', consoleTag: 'SNES' },
    ],
  },
  megaman: {
    id: 'megaman',
    charNum: 5,
    name: 'Mega Man',
    shortName: 'Mega Man',
    dialogName: 'Mega Man',
    title: 'Blue Bomber',
    originGame: 'Mega Man',
    consoleTag: 'NES',
    accentColor: '#0284C7',
    controlsHint: 'Hold Attack to charge Buster; Down+Jump to Slide; Run fires Special Weapon',
    abilities: ['Mega Buster & Charge', 'Ground Slide & High Jump', 'Boss Weapons & Rush Coil'],
    bmdPrefix: 'MegaMan',
    portraitCid: 86,
    charSelEndDur: 1700,
    defaultPrincess: 'Dr. Light',
    baseWidth: 27,
    baseHeight: 48,
    tallHeight: 48,
    walkSpeed: 165,
    runSpeed: 165,
    jumpPower: 650,
    gravity: 1500,
    gravityWater: 500,
    jumpPowerWater: 560,
    maxFallSpeed: 700,
    jumpCutFriction: 0.000001,
    bouncyPitPower: 1000,
    hasVariableJump: true,
    instantMove: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'NES' },
      { skinNum: 1, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'RM: Battle & Fighters', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 18, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 15, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: '8B' },
      { skinNum: 6, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'Mega Man 9', consoleTag: 'NES' },
      { skinNum: 7, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'Mega Man 9', consoleTag: 'SNES' },
      { skinNum: 20, name: 'Mega Man', hudName: 'Mega Man', princessName: 'Dr. Light', sourceGame: 'RM: Battle & Fighters', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 16, name: 'Rock', hudName: 'Rock', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'NES', description: "Can't charge buster or slide" },
      { skinNum: 17, name: 'Rock', hudName: 'Rock', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'SNES', description: "Can't charge buster or slide" },
      { skinNum: 23, name: 'Quint', hudName: 'Quint', princessName: 'Dr. Wily', sourceGame: 'Mega Man II (GB)', consoleTag: '8B' },
      { skinNum: 3, name: 'Proto Man', hudName: 'Proto Man', princessName: 'Roll', sourceGame: 'Mega Man 3', consoleTag: 'NES', isProtoMan: true, description: 'Can always charge buster, only 2 shots without a mushroom, double knockback' },
      { skinNum: 4, name: 'Proto Man', hudName: 'Proto Man', princessName: 'Roll', sourceGame: 'Mega Man 3', consoleTag: 'SNES', isProtoMan: true, description: 'Can always charge buster, only 2 shots without a mushroom, double knockback' },
      { skinNum: 5, name: 'Proto Man', hudName: 'Proto Man', princessName: 'Roll', sourceGame: 'RM: Battle & Fighters', consoleTag: 'GB', isProtoMan: true, isGameBoy: true, description: 'Can always charge buster, only 2 shots without a mushroom, double knockback' },
      { skinNum: 8, name: 'Break Man', hudName: 'Break Man', princessName: 'Roll', sourceGame: 'Mega Man 3', consoleTag: 'NES', isProtoMan: true, description: 'Can always charge buster, only 2 shots without a mushroom, double knockback' },
      { skinNum: 9, name: 'Break Man', hudName: 'Break Man', princessName: 'Roll', sourceGame: 'Mega Man 3', consoleTag: 'SNES', isProtoMan: true, description: 'Can always charge buster, only 2 shots without a mushroom, double knockback' },
      { skinNum: 19, name: 'Break Man', hudName: 'Break Man', princessName: 'Roll', sourceGame: 'RM: Battle & Fighters', consoleTag: 'GB', isProtoMan: true, isGameBoy: true, description: 'Can always charge buster, only 2 shots without a mushroom, double knockback' },
      { skinNum: 10, name: 'Roll', hudName: 'Roll', princessName: 'your brother', sourceGame: 'Rockman (Mobile)', consoleTag: 'NES' },
      { skinNum: 22, name: 'Roll', hudName: 'Roll', princessName: 'your brother', sourceGame: 'Mega Man 8', consoleTag: 'SNES' },
      { skinNum: 12, name: 'Dr. Light', hudName: 'Dr. Light', princessName: 'Rock', sourceGame: 'Mega Man', consoleTag: 'NES' },
      { skinNum: 13, name: 'Cut Man', hudName: 'Cut Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'NES', description: 'Normal and charged shots pass through enemies and bricks, can break bricks with head, only 2 shots at a time' },
      { skinNum: 21, name: 'Cut Man', hudName: 'Cut Man', princessName: 'Dr. Light', sourceGame: 'MM: The Wily Wars', consoleTag: 'SNES', description: 'Normal and charged shots pass through enemies and bricks, can break bricks with head, only 2 shots at a time' },
      { skinNum: 24, name: 'Fire Man', hudName: 'Fire Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'NES', description: 'Normal shots deal more damage, immune to firebars, only 2 shots at a time, double knockback' },
      { skinNum: 14, name: 'Ice Man', hudName: 'Ice Man', princessName: 'Dr. Light', sourceGame: 'Mega Man', consoleTag: 'NES', description: 'Charged shots freeze enemies, normal shots deal less damage' },
      { skinNum: 25, name: 'Francesca', hudName: 'Francesca', princessName: 'Kagemaru', sourceGame: 'The Krion Conquest', consoleTag: 'NES', description: "Can't slide" },
      { skinNum: 26, name: 'Doropie', hudName: 'Doropie', princessName: 'Kagemaru', sourceGame: 'The Krion Conquest', consoleTag: 'NES', description: "Can't slide" },
      { skinNum: 11, name: 'Rokko Chan', hudName: 'Rokko Chan', princessName: 'Professor Thane', sourceGame: 'Rokko Chan', consoleTag: 'NES', description: "Dashes instead of slides, can dash jump, can't charge buster" },
    ],
  },
  bass: {
    id: 'bass',
    charNum: 0,
    name: 'Bass',
    shortName: 'Bass',
    dialogName: 'Bass',
    title: 'Rapid-Fire Maverick',
    originGame: 'Mega Man & Bass',
    consoleTag: 'SNES',
    accentColor: '#7C3AED',
    controlsHint: 'Aim Buster in 7 directions; Double Jump mid-air; Down+Jump to Dash',
    abilities: ['7-Way Rapid Buster', 'Double Jump & Dash Jump', 'Special Boss Weapons'],
    bmdPrefix: 'Bass',
    portraitCid: 86,
    charSelEndDur: 1700,
    defaultPrincess: 'Dr. Wily',
    baseWidth: 27,
    baseHeight: 48,
    tallHeight: 48,
    walkSpeed: 165,
    runSpeed: 165,
    jumpPower: 565,
    jumpPowerHighJump: 650,
    gravity: 1500,
    gravityWater: 500,
    jumpPowerWater: 500,
    jumpPowerWaterHighJump: 560,
    maxFallSpeed: 700,
    jumpCutFriction: 0.000001,
    bouncyPitPower: 1000,
    hasVariableJump: true,
    instantMove: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Bass', hudName: 'Bass', princessName: 'Dr. Wily', sourceGame: 'Mega Man 10', consoleTag: 'NES' },
      { skinNum: 1, name: 'Bass', hudName: 'Bass', princessName: 'Dr. Wily', sourceGame: 'Mega Man 10', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Bass', hudName: 'Bass', princessName: 'Dr. Wily', sourceGame: 'RM: Battle & Fighters', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 12, name: 'Bass', hudName: 'Bass', princessName: 'Dr. Wily', sourceGame: 'Mega Man 10', consoleTag: '8B' },
      { skinNum: 9, name: 'Bass', hudName: 'Bass', princessName: 'Dr. Wily', sourceGame: 'Mega Man 10', consoleTag: '8B' },
      { skinNum: 3, name: 'Dr. Wily', hudName: 'Dr. Wily', princessName: 'Bass', sourceGame: 'Mega Man', consoleTag: 'NES' },
      { skinNum: 4, name: 'Dr. Wily', hudName: 'Dr. Wily', princessName: 'Bass', sourceGame: 'Mega Man', consoleTag: 'SNES' },
      { skinNum: 5, name: 'Mr. X', hudName: 'Mr. X', princessName: 'Bass', sourceGame: 'Mega Man 6', consoleTag: 'NES' },
      { skinNum: 6, name: 'Mr. X', hudName: 'Mr. X', princessName: 'Bass', sourceGame: 'Mega Man 6', consoleTag: 'SNES' },
      { skinNum: 10, name: 'Dr. Cossack', hudName: 'Dr. Cossack', princessName: 'Kalinka', sourceGame: 'Mega Man 4', consoleTag: 'NES' },
      { skinNum: 11, name: 'Dr. Cossack', hudName: 'Dr. Cossack', princessName: 'Kalinka', sourceGame: 'Mega Man 4', consoleTag: 'SNES' },
      { skinNum: 7, name: 'Quick Man', hudName: 'Quick Man', princessName: 'Dr. Wily', sourceGame: 'Mega Man 2', consoleTag: 'NES', description: "Moves faster, jumps higher, can't double jump or dash" },
      { skinNum: 8, name: 'Quick Man', hudName: 'Quick Man', princessName: 'Dr. Wily', sourceGame: 'MM: The Wily Wars', consoleTag: 'SNES', description: "Moves faster, jumps higher, can't double jump or dash" },
      { skinNum: 13, name: 'Gemini Man', hudName: 'Gemini Man', princessName: 'Dr. Wily', sourceGame: 'Mega Man 3', consoleTag: 'NES' },
      { skinNum: 14, name: 'Gemini Man', hudName: 'Gemini Man', princessName: 'Dr. Wily', sourceGame: 'MM: The Wily Wars', consoleTag: 'SNES' },
      { skinNum: 15, name: 'Skull Man', hudName: 'Skull Man', princessName: 'Dr. Cossack', sourceGame: 'Mega Man 4', consoleTag: 'NES' },
    ],
  },
  samus: {
    id: 'samus',
    charNum: 7,
    name: 'Samus Aran',
    shortName: 'Samus',
    dialogName: 'Samus',
    title: 'Galactic Bounty Hunter',
    originGame: 'Metroid',
    consoleTag: 'NES',
    accentColor: '#EA580C',
    controlsHint: 'Down enters Morph Ball; Attack drops Bombs in Ball mode; Up aims Cannon up; Run fires Missiles',
    abilities: ['Morph Ball & Bomb Jump', 'Screw Attack Somersault', 'Ice / Wave / Long Beams + Missiles'],
    bmdPrefix: 'Samus',
    portraitCid: 83,
    charSelEndDur: 2000,
    defaultPrincess: 'the hatchling',
    baseWidth: 27,
    baseHeight: 62,
    tallHeight: 62,
    walkSpeed: 185,
    runSpeed: 185,
    jumpPower: 500,
    jumpPowerHighJump: 580,
    gravity: 700,
    gravityWater: 400,
    maxFallSpeed: 450,
    jumpCutFriction: 0.0001,
    bouncyPitPower: 700,
    hasVariableJump: true,
    instantMove: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid', consoleTag: 'NES' },
      { skinNum: 1, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Super Metroid', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid II', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 8, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid', consoleTag: '8B' },
      { skinNum: 7, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid', consoleTag: '8B' },
      { skinNum: 3, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid', consoleTag: 'NES' },
      { skinNum: 10, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid', consoleTag: 'SNES' },
      { skinNum: 9, name: 'Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Super Metroid', consoleTag: 'SNES' },
      { skinNum: 5, name: 'Zero Suit Samus', hudName: 'Samus', princessName: 'the hatchling', sourceGame: 'Metroid: Zero Mission', consoleTag: 'NES' },
      { skinNum: 13, name: 'Dark Samus', hudName: 'Dark Samus', princessName: 'the hatchling', sourceGame: 'Metroid Prime 3', consoleTag: 'NES' },
      { skinNum: 4, name: 'Dark Samus', hudName: 'Dark Samus', princessName: 'the hatchling', sourceGame: 'Metroid Prime 3', consoleTag: 'SNES' },
      { skinNum: 12, name: 'Dark Samus', hudName: 'Dark Samus', princessName: 'the hatchling', sourceGame: 'Metroid Prime 3', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 6, name: 'Pit', hudName: 'Pit', princessName: 'Palutena', sourceGame: 'Kid Icarus', consoleTag: 'NES', description: "Can move and jump while crouching, can't move while aiming up, no bombs" },
      { skinNum: 11, name: 'Dark Pit', hudName: 'Dark Pit', princessName: 'the Reaper', sourceGame: 'Kid Icarus: Uprising', consoleTag: 'NES', description: "Can move and jump while crouching, can't move while aiming up, no bombs" },
    ],
  },
  simon: {
    id: 'simon',
    charNum: 8,
    name: 'Simon Belmont',
    shortName: 'Simon',
    dialogName: 'Simon',
    title: 'Vampire Hunter',
    originGame: 'Castlevania',
    consoleTag: 'NES',
    accentColor: '#B45309',
    controlsHint: 'Attack cracks Whip; Double-Jump mid-air; Up+Attack or Run uses Sub-Weapon',
    abilities: ['3-Tier Chain Whip', 'Double Jump', 'Axe / Dagger / Cross / Holy Water / Watch'],
    bmdPrefix: 'Simon',
    portraitCid: 143,
    charSelEndDur: 2000,
    defaultPrincess: 'your friend',
    baseWidth: 27,
    baseHeight: 60,
    tallHeight: 60,
    walkSpeed: 150,
    runSpeed: 150,
    jumpPower: 565,
    gravity: 1500,
    gravityWater: 750,
    maxFallSpeed: 2000,
    bouncyPitPower: 1000,
    hasVariableJump: false,
    instantMove: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Simon', hudName: 'Simon', princessName: 'your friend', sourceGame: 'Castlevania', consoleTag: 'NES' },
      { skinNum: 1, name: 'Simon', hudName: 'Simon', princessName: 'your friend', sourceGame: 'Castlevania', consoleTag: 'SNES' },
      { skinNum: 7, name: 'Simon', hudName: 'Simon', princessName: 'your friend', sourceGame: 'Super Castlevania IV', consoleTag: 'SNES' },
      { skinNum: 6, name: 'Simon', hudName: 'Simon', princessName: 'the priest', sourceGame: "Castlevania II: Simon's Quest", consoleTag: 'NES' },
      { skinNum: 10, name: 'Simon', hudName: 'Simon', princessName: 'your friend', sourceGame: 'Castlevania', consoleTag: '8B' },
      { skinNum: 9, name: 'Simon', hudName: 'Simon', princessName: 'your friend', sourceGame: 'Castlevania', consoleTag: '8B' },
      { skinNum: 3, name: 'Trevor Belmont', hudName: 'Trevor', princessName: 'the true Sypha', sourceGame: "Castlevania III: Dracula's Curse", consoleTag: 'NES' },
      { skinNum: 4, name: 'Trevor Belmont', hudName: 'Trevor', princessName: 'the true Sypha', sourceGame: "Castlevania III: Dracula's Curse", consoleTag: 'SNES' },
      { skinNum: 5, name: 'Trevor Belmont', hudName: 'Trevor', princessName: 'the true Sypha', sourceGame: "Castlevania III: Dracula's Curse", consoleTag: 'GB', isGameBoy: true },
      { skinNum: 13, name: 'Trevor?', hudName: 'Trevor?', princessName: 'Sypha?', sourceGame: "Castlevania III: Dracula's Curse", consoleTag: 'NES' },
      { skinNum: 14, name: 'Trevor?', hudName: 'Trevor?', princessName: 'Sypha?', sourceGame: 'Castlevania: SotN', consoleTag: 'SNES' },
      { skinNum: 11, name: 'Richter Belmont', hudName: 'Richter', princessName: 'Annette', sourceGame: 'Castlevania: Dracula X', consoleTag: 'NES' },
      { skinNum: 15, name: 'Richter Belmont', hudName: 'Richter', princessName: 'Maria', sourceGame: 'Castlevania: Dracula X', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Christopher Belmont', hudName: 'Christopher', princessName: 'Soleiyu', sourceGame: "Castlevania II: Belmont's Revenge", consoleTag: 'GB', isGameBoy: true },
      { skinNum: 18, name: 'Soleiyu', hudName: 'Soleiyu', princessName: 'your father', sourceGame: "Castlevania II: Belmont's Revenge", consoleTag: 'GB', isGameBoy: true },
      { skinNum: 16, name: 'Sonia Belmont', hudName: 'Sonia', princessName: 'Alucard', sourceGame: 'Castlevania Legends', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 8, name: 'Whip Skeleton', hudName: 'Skeleton', princessName: 'your captain', sourceGame: "Castlevania III: Dracula's Curse", consoleTag: 'NES' },
      { skinNum: 12, name: 'Alex', hudName: 'Alex', princessName: 'Cyndi', sourceGame: 'River City Ransom', consoleTag: 'NES' },
      { skinNum: 17, name: 'Kunio', hudName: 'Kunio', princessName: 'Mami', sourceGame: 'River City Ransom EX', consoleTag: 'SNES' },
    ],
  },
  bill: {
    id: 'bill',
    charNum: 1,
    name: 'Bill Rizer',
    shortName: 'Bill',
    dialogName: 'Bill',
    title: 'Red Falcon Commando',
    originGame: 'Contra',
    consoleTag: 'NES',
    accentColor: '#2563EB',
    controlsHint: 'Hold Directions + Attack for 8-way & diagonal down aiming; Hold Attack with Machine Gun',
    abilities: ['8-Way Directional Rifle', 'Spread / Laser / Machine / Flare', 'Prone Low Shot'],
    bmdPrefix: 'Bill',
    portraitCid: 218,
    charSelEndDur: 1950,
    defaultPrincess: 'your buddy',
    baseWidth: 27,
    baseHeight: 63,
    tallHeight: 63,
    walkSpeed: 150,
    runSpeed: 150,
    jumpPower: 550,
    gravity: 1000,
    gravityWater: 500,
    maxFallSpeed: 600,
    bouncyPitPower: 800,
    hasVariableJump: false,
    instantMove: true,
    preservesAirVxOnRelease: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'NES', description: "Doesn't collect Mushrooms" },
      { skinNum: 15, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Super C', consoleTag: 'NES', description: "Doesn't collect Mushrooms" },
      { skinNum: 1, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'SNES', description: "Doesn't collect Mushrooms" },
      { skinNum: 8, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'SNES', description: "Doesn't collect Mushrooms" },
      { skinNum: 2, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Operation C', consoleTag: 'GB', isGameBoy: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 11, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'GB', isGameBoy: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 10, name: 'Bill', hudName: 'Bill', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: '8B', description: "Doesn't collect Mushrooms" },
      { skinNum: 3, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'NES', isLance: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 16, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Super C', consoleTag: 'NES', isLance: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 4, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'SNES', isLance: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 9, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'SNES', isLance: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 5, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Operation C', consoleTag: 'GB', isLance: true, isGameBoy: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 17, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: 'GB', isLance: true, isGameBoy: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 14, name: 'Lance Bean', hudName: 'Lance', princessName: 'your buddy', sourceGame: 'Contra', consoleTag: '8B', isLance: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 6, name: 'RD-008', hudName: 'RD-008', princessName: 'your buddy', sourceGame: 'Probotector', consoleTag: 'NES', description: "Doesn't collect Mushrooms" },
      { skinNum: 12, name: 'RD-008', hudName: 'RD-008', princessName: 'your buddy', sourceGame: 'Probotector (GB)', consoleTag: 'GB', isGameBoy: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 7, name: 'RC-011', hudName: 'RC-011', princessName: 'your buddy', sourceGame: 'Probotector', consoleTag: 'NES', isLance: true, description: "Doesn't collect Mushrooms" },
      { skinNum: 13, name: 'RC-011', hudName: 'RC-011', princessName: 'your buddy', sourceGame: 'Probotector (GB)', consoleTag: 'GB', isLance: true, isGameBoy: true, description: "Doesn't collect Mushrooms" },
    ],
  },
  ryu: {
    id: 'ryu',
    charNum: 6,
    name: 'Ryu Hayabusa',
    shortName: 'Ryu',
    dialogName: 'Ryu',
    title: 'Dragon Ninja',
    originGame: 'Ninja Gaiden',
    consoleTag: 'NES',
    accentColor: '#4F46E5',
    controlsHint: 'Jump into walls to Cling & Climb; Attack slashes Dragon Sword; Up+Attack or Run casts Ninjitsu',
    abilities: ['Wall Cling, Climb & Jump', 'Dragon Sword & Jump Slash', 'Shuriken & Fire Wheel'],
    bmdPrefix: 'Ryu',
    portraitCid: 95,
    charSelEndDur: 1900,
    defaultPrincess: 'Irene',
    baseWidth: 27,
    baseHeight: 54,
    tallHeight: 54,
    walkSpeed: 185,
    runSpeed: 185,
    jumpPower: 565,
    gravity: 1400,
    gravityWater: 500,
    jumpPowerWater: 400,
    maxFallSpeed: 700,
    bouncyPitPower: 1000,
    bouncePower: 550,
    hasVariableJump: false,
    instantMove: true,
    canSprint: false,
    defaultSkins: [
      { skinNum: 0, name: 'Ryu', hudName: 'Ryu', princessName: 'Irene', sourceGame: 'Ninja Gaiden', consoleTag: 'NES' },
      { skinNum: 1, name: 'Ryu', hudName: 'Ryu', princessName: 'Irene', sourceGame: 'Ninja Gaiden', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Ryu', hudName: 'Ryu', princessName: 'Irene', sourceGame: 'Ninja Gaiden Shadow', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 8, name: 'Ryu', hudName: 'Ryu', princessName: 'Irene', sourceGame: 'Ninja Gaiden (SMS)', consoleTag: '8B' },
      { skinNum: 6, name: 'Ryu', hudName: 'Ryu', princessName: 'Irene', sourceGame: 'Ninja Gaiden', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 7, name: 'Ryu', hudName: 'Ryu', princessName: 'Irene', sourceGame: 'Ninja Gaiden', consoleTag: '8B' },
      { skinNum: 9, name: 'Ryu Clone', hudName: 'Ryu?', princessName: 'Irene', sourceGame: 'Ninja Gaiden II', consoleTag: 'NES' },
      { skinNum: 10, name: 'Hayate', hudName: 'Hayate', princessName: 'Kaede', sourceGame: 'Shadow of the Ninja', consoleTag: 'NES' },
      { skinNum: 11, name: 'Kaede', hudName: 'Kaede', princessName: 'Hayate', sourceGame: 'Shadow of the Ninja', consoleTag: 'NES' },
      { skinNum: 5, name: 'Shadow', hudName: 'Shadow', princessName: 'Interceptor', sourceGame: 'Final Fantasy VI', consoleTag: 'SNES' },
      { skinNum: 3, name: 'Haggle Man', hudName: 'Haggle Man', princessName: 'Koume', sourceGame: 'Haggle Man 3', consoleTag: 'NES', description: 'Attacks hit faster' },
      { skinNum: 4, name: 'Haggle Man', hudName: 'Haggle Man', princessName: 'Koume', sourceGame: 'Haggle Man 3', consoleTag: 'SNES', description: 'Attacks hit faster' },
    ],
  },
  sophia: {
    id: 'sophia',
    charNum: 9,
    name: 'Sophia III',
    shortName: 'Sophia III',
    dialogName: 'Jason',
    title: 'Nora MA-01 Battle Tank',
    originGame: 'Blaster Master',
    consoleTag: 'NES',
    accentColor: '#DB2777',
    controlsHint: 'Hold Jump to Hover; Up aims Cannon up; Attack fires Cannon; Run launches Missiles',
    abilities: ['Hover Thrusters', 'Wall & Ceiling Climb', 'Hyper Beam & Homing Missiles'],
    bmdPrefix: 'Sophia',
    portraitCid: 103,
    charSelEndDur: 2000,
    defaultPrincess: 'your frog',
    baseWidth: 38,
    baseHeight: 31,
    tallHeight: 31,
    walkSpeed: 185,
    runSpeed: 255,
    jumpPower: 400,
    gravity: 1050,
    maxFallSpeed: 500,
    bouncyPitPower: 950,
    hasVariableJump: true,
    canSprint: true,
    defaultSkins: [
      { skinNum: 0, name: 'Sophia III', hudName: 'Sophia III', princessName: 'your frog', sourceGame: 'Blaster Master', consoleTag: 'NES' },
      { skinNum: 1, name: 'Sophia III', hudName: 'Sophia III', princessName: 'your frog', sourceGame: 'Blaster Master', consoleTag: 'SNES' },
      { skinNum: 10, name: 'Sophia III', hudName: 'Sophia III', princessName: 'your frog', sourceGame: 'Blaster Master', consoleTag: 'SNES' },
      { skinNum: 2, name: 'Sophia III', hudName: 'Sophia III', princessName: 'your frog', sourceGame: 'BM: Enemy Below', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 8, name: 'Sophia III', hudName: 'Sophia III', princessName: 'your frog', sourceGame: 'Blaster Master', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 7, name: 'Sophia III', hudName: 'Sophia III', princessName: 'your frog', sourceGame: 'Blaster Master', consoleTag: '8B' },
      { skinNum: 3, name: 'Sophia J-7', hudName: 'Sophia J-7', princessName: 'your frog', sourceGame: 'BM: Blasting Again', consoleTag: 'NES' },
      { skinNum: 4, name: 'Sophia J-7', hudName: 'Sophia J-7', princessName: 'your frog', sourceGame: 'BM: Blasting Again', consoleTag: 'SNES' },
      { skinNum: 5, name: 'Sophia J-7', hudName: 'Sophia J-7', princessName: 'your frog', sourceGame: 'BM: Blasting Again', consoleTag: 'GB', isGameBoy: true },
      { skinNum: 6, name: 'Tetrimino', hudName: 'Tetrimino', princessName: 'our king', sourceGame: 'Tetris', consoleTag: 'NES' },
      { skinNum: 9, name: 'Tetrimino', hudName: 'Tetrimino', princessName: 'our king', sourceGame: 'Tetris & Dr. Mario', consoleTag: 'SNES' },
    ],
  },
};

export const STAT_UNLOCK_THRESHOLDS = {
  ammoPickups: 200,
  cheepCheeps: 300,
  enemiesDefeated: 1000,
  enemiesStomped: 200,
  bricksBroken: 1000,
  armoredDefeated: 200,
  hammerBrosDefeated: 50,
} as const;

export const DEFAULT_STAT_PROGRESS: StatProgressState = {
  enemiesDefeated: 0,
  enemiesStomped: 0,
  cheepCheepsDefeated: 0,
  hammerBrosDefeated: 0,
  continuesUsed: 0,
  ammoPickupsCollected: 0,
  armoredEnemiesDefeated: 0,
  bricksBroken: 0,
  unlockedCheatKeys: ['classicSamus', 'classicScreenScroll', 'classicSimon', 'everyoneCanStomp'],
  beatGameStatus: {
    smb: 'none',
    lostLevels: 'none',
    special: 'none',
  },
};

export const AS3_DISCLAIMER_TEXT =
  'Super Mario Bros. Crossover is a nonprofit fan game created out of love for retro games. Please support the companies that made the games it is based on by buying their current products.';

export const AS3_LINKS: Array<{ label: string; url: string }> = [
  { label: 'Super Retro Squad', url: 'http://www.explodingrabbit.com/games/super-retro-squad' },
  { label: 'Developer Website', url: 'http://www.explodingrabbit.com' },
  { label: 'Forum', url: 'http://www.explodingrabbit.com/forum/forums/super-mario-bros-crossover.32/' },
  { label: 'Wiki', url: 'http://www.explodingrabbit.com/wiki/Super_Mario_Bros._Crossover' },
  { label: 'Youtube', url: 'http://www.youtube.com/theexplodingrabbit' },
  { label: 'Twitter', url: 'http://www.twitter.com/explodingrabbit' },
  { label: 'Facebook', url: 'http://www.facebook.com/ExplodingRabbit' },
  { label: 'Google Plus', url: 'https://plus.google.com/+explodingrabbit' },
];

export const EXACT_CREDITS_TEXT =
  'Lead Designer and Programmer:\n' +
  'Jay Pavlina\n' +
  '\n' +
  'Additional Design:\n' +
  'Zach Robinson\n' +
  'Blaine Hanna\n' +
  '\n' +
  'Additional Programming:\n' +
  'Blaine Hanna\n' +
  '\n' +
  'Custom Graphics:\n' +
  'Zach Robinson\n' +
  'Blaine Hanna\n' +
  '\n' +
  'Custom Level Design:\n' +
  'Blaine Hanna\n' +
  'Zach Robinson\n' +
  'Jay Pavlina\n' +
  '\n' +
  'Custom Music:\n' +
  'Mathew Valente\n' +
  '\n' +
  'Additional Skins:\n' +
  '1337star\n' +
  'Alias X Beoulve\n' +
  'Alkerion\n' +
  'Bean\n' +
  'Clippit\n' +
  'Colin McFarlane\n' +
  'Cuvis the Conqueror\n' +
  'DarkBowser007\n' +
  'Dave Knox\n' +
  'Davias\n' +
  'DJ Coco\n' +
  'Dochobin\n' +
  'Fusion\n' +
  'Giga\n' +
  'Ittan-Momen\n' +
  'King Soukutu\n' +
  'Mario-Fan\n' +
  'Mariofan5000\n' +
  'MissingNo2\n' +
  'Mister Man\n' +
  'mitsymckenzie777\n' +
  'Mystic\n' +
  'Natmanoleon\n' +
  'Neonlare\n' +
  'Nick Calogero\n' +
  'Nitratez\n' +
  'Omegaman\n' +
  'Pinkie Pie\n' +
  'PrincessRosalina\n' +
  'Rey D\n' +
  'Ryan914\n' +
  'silentshadowxp\n' +
  'SmithyGCN\n' +
  'Squaff\n' +
  'TheomanZero\n' +
  'ThomasMink\n' +
  'twinAgkistrodon\n' +
  'Tymime\n' +
  'uglyrodent\n' +
  'Valtteri\n' +
  'Zarran\n' +
  'Zephyr light\n' +
  'zerotails96\n' +
  '\n' +
  'Testers:\n' +
  'aliceandsven\n' +
  'ArtSorr0w\n' +
  'Colin McFarlane\n' +
  'Ganymede\n' +
  'Jean-Marc Giffin\n' +
  'Kyoo\n' +
  'ReNeX\n' +
  'Ryan Robinson\n' +
  '\n' +
  'Special Thanks:\n' +
  'Iggy\n' +
  'Blargg\n' +
  'Dwedit\n' +
  'Fabien Campaner\n' +
  'Mike Glenn\n' +
  'J Squared\n' +
  'NesDev Forums\n' +
  'Exploding Rabbit Community\n' +
  '\n' +
  'Based on the game\n' +
  'Super Mario Bros. (1985, Nintendo)\n' +
  '\n' +
  'Sound, Graphics, and/or Gameplay borrowed from the following games:\n' +
  'Akumajo Densetsu (Konami)\n' +
  'All Night Nippon Super Mario Bros. (Nintendo)\n' +
  "Arkista's Ring (American Sammy)\n" +
  'BS The Legend of Zelda (Nintendo)\n' +
  'Blaster Master (Sunsoft)\n' +
  'Blaster Master: Blasting Again (Sunsoft)\n' +
  'Blaster Master: Enemy Below (Sunsoft)\n' +
  'Castlevania (Konami)\n' +
  "Castlevania II: Belmont's Revenge (Konami)\n" +
  "Castlevania II: Simon's Quest (Konami)\n" +
  "Castlevania III: Dracula's Curse (Konami)\n" +
  'Castlevania Legends (Konami)\n' +
  'Castlevania: Dracula X (Konami)\n' +
  'Castlevania: Portrait of Ruin (Konami)\n' +
  'Castlevania: Symphony of the Night (Konami)\n' +
  'Castlevania: The Adventure (Konami)\n' +
  'Castlevania: The Adventure ReBirth (Konami)\n' +
  'Contra (Konami)\n' +
  'Contra 3: The Alien Wars (Konami)\n' +
  'Double Dragon 2: The Revenge (Technos Japan)\n' +
  'Dragon Quest I & II (Square-Enix)\n' +
  'Dragon Quest I & II (GBC) (Square-Enix)\n' +
  'Dragon Warrior (Square-Enix)\n' +
  'Final Fantasy (Square-Enix)\n' +
  'Final Fantasy Adventure (Square-Enix)\n' +
  'Final Fantasy III (Square-Enix)\n' +
  'Final Fantasy IV (Square-Enix)\n' +
  'Final Fantasy Mystic Quest (Square-Enix)\n' +
  'Final Fantasy V (Square-Enix)\n' +
  'Final Fantasy VI (Square-Enix)\n' +
  'Game Center CX 2 (indieszero)\n' +
  'Gimmick! (Sunsoft)\n' +
  'Haggle Man 3 (indieszero)\n' +
  'Kid Icarus (Nintendo)\n' +
  'Kid Icarus: Uprising (Nintendo)\n' +
  'Mega Man (Capcom)\n' +
  'Mega Man 10 (Capcom)\n' +
  'Mega Man 2 (Capcom)\n' +
  'Mega Man 3 (Capcom)\n' +
  'Mega Man 4 (Capcom)\n' +
  'Mega Man 5 (Capcom)\n' +
  'Mega Man 6 (Capcom)\n' +
  'Mega Man 7 (Capcom)\n' +
  'Mega Man 8 (Capcom)\n' +
  'Mega Man 9 (Capcom)\n' +
  'Mega Man II (GB) (Capcom)\n' +
  'Mega Man III (Game Boy) (Capcom)\n' +
  'Mega Man IV (Game Boy) (Capcom)\n' +
  'Mega Man V (Game Boy) (Capcom)\n' +
  'Mega Man and Bass (Capcom)\n' +
  "Mega Man: Dr. Wily's Revenge (Capcom)\n" +
  'Mega Man: The Wily Wars (Capcom)\n' +
  'Metroid (Nintendo)\n' +
  'Metroid II: Return of Samus (Nintendo)\n' +
  'Metroid Prime 3: Corruption (Nintendo)\n' +
  'Metroid: Zero Mission (Nintendo)\n' +
  'Ninja Gaiden (Tecmo)\n' +
  'Ninja Gaiden (Sega Master System) (Tecmo)\n' +
  'Ninja Gaiden 3 (Tecmo)\n' +
  'Ninja Gaiden II: The Dark Sword of Chaos (Tecmo)\n' +
  'Ninja Gaiden Shadow (Tecmo)\n' +
  'Ninja Gaiden Trilogy (Tecmo)\n' +
  'Operation C (Konami)\n' +
  'Probotector (Konami)\n' +
  'Probotector (GB) (Konami)\n' +
  'Retro Game Challenge (indieszero)\n' +
  'River City Ransom (Technos Japan)\n' +
  'River City Ransom EX (Atlus)\n' +
  'Rockman (Mobile) (Capcom)\n' +
  'Rockman: Battle & Fighters (Capcom)\n' +
  'Rokko Chan (King Soukutu)\n' +
  'SMB: Lost Levels (Nintendo)\n' +
  'Shadow of the Ninja (Natsume)\n' +
  'Super Adventure Rockman (Capcom)\n' +
  'Super C (Konami)\n' +
  'Super Castlevania IV (Konami)\n' +
  'Super Demon Returns (indieszero)\n' +
  'Super Mario 3D World (Nintendo)\n' +
  'Super Mario All-Stars (Nintendo)\n' +
  'Super Mario Bros. (Nintendo)\n' +
  'Super Mario Bros. 2 (Nintendo)\n' +
  'Super Mario Bros. 3 (Nintendo)\n' +
  'Super Mario Bros. Deluxe (Nintendo)\n' +
  'Super Mario Bros. Special (Hudson Soft)\n' +
  'Super Mario Land (Nintendo)\n' +
  'Super Mario Land 2: 6 Golden Coins (Nintendo)\n' +
  'Super Mario World (Nintendo)\n' +
  'Super Metroid (Nintendo)\n' +
  'Tetris (Nintendo)\n' +
  'Tetris & Dr. Mario (Nintendo)\n' +
  'Tetris (GB) (Nintendo)\n' +
  'The Krion Conquest (Vic Tokai)\n' +
  'The Legend of Zelda (Nintendo)\n' +
  'The Legend of Zelda: A Link To The Past (Nintendo)\n' +
  "The Legend of Zelda: Link's Awakening (Nintendo)\n" +
  'The Legend of Zelda: Ocarina of Time (Nintendo)\n' +
  'The Legend of Zelda: Oracle of Ages (Nintendo)\n' +
  'The Legend of Zelda: Oracle of Seasons (Nintendo)\n' +
  'Zelda II: The Adventure of Link (Nintendo)\n' +
  '\n' +
  "Music emulated with Blargg's Game Music Emu\n" +
  '\n' +
  'All copyrights belong to their respective holders.\n' +
  '\n' +
  'No profit is being made from this game. It was created as a celebration of classic video games, and there is no intent to inhibit the copyright holders in any way.\n' +
  '\n' +
  'If you enjoyed this game, consider checking out our other game, Super Action Squad.\n' +
  '\n' +
  'Thanks for playing\n' +
  'Super Mario Bros. Crossover\n' +
  '\n\n' +
  'An Exploding Rabbit Game\n' +
  'www.explodingrabbit.com';

export const SUBWEAPON_LABELS: Record<SubWeaponId, string> = {
  none: 'Standard',
  fire_flower: 'Fireballs',
  hammer: 'Hammer Suit',
  boomerang: 'Boomerang',
  magic_boomerang: 'Magic Boomerang',
  bomb: 'Bomb',
  bow: 'Bow & Arrow',
  metal_blade: 'Metal Blade',
  pharaoh_shot: 'Pharaoh Shot',
  flame_blast: 'Flame Blast',
  screw_crusher: 'Screw Crusher',
  water_shield: 'Water Shield',
  hard_knuckle: 'Hard Knuckle',
  super_arm: 'Super Arm',
  charge_kick: 'Charge Kick',
  magma_bazooka: 'Magma Bazooka',
  rush_coil: 'Rush Coil',
  missile: 'Missiles',
  ice_beam: 'Ice Beam',
  wave_beam: 'Wave Beam',
  bomb_morph: 'Morph Bomb',
  dagger: 'Dagger',
  axe: 'Throwing Axe',
  cross: 'Holy Cross',
  holy_water: 'Holy Water',
  stopwatch: 'Stopwatch',
  machine_gun: 'Machine Gun',
  spread_gun: 'Spread Gun',
  laser_gun: 'Laser Rifle',
  flare_gun: 'Flare Gun',
  shuriken: 'Shuriken',
  windmill_shuriken: 'Windmill Star',
  fire_wheel: 'Art of Fire Wheel',
  sophia_missile: 'Triple Missile',
  homing_missile: 'Homing Missile',
  crusher_beam: 'Crusher Beam',
};

export const DEFAULT_CHEATS: CheatSettings = {
  unlockedAll: false,
  allHammerBros: false,
  allWeaponsPierce: false,
  allGroundIsBricks: false,
  alwaysBreakBricks: false,
  bouncyPits: false,
  classicSamus: false,
  classicScreenScroll: false,
  classicSimon: false,
  everyoneCanStomp: false,
  evilHammerBros: false,
  extraCheckpoints: false,
  infiniteAmmo: false,
  infiniteLives: false,
  infiniteTime: false,
  invincible: false,
  levelSelectUnlocked: false,
  waterMode: false,
};

export const DEFAULT_SETTINGS: GameSettingsState = {
  difficulty: 'normal',
  mapDifficulty: 'normal',
  gameMode: 'standard',
  powerupMode: 'classic',
  mapSkin: 0,
  randomMapSkin: false,
  enemySkin: -1,
  interfaceSkin: -1,
  disableSkins: false,
  gameBoyFilter: false,
  crtScanlines: false,
  sfxEnabled: true,
  bgmEnabled: true,
  sfxVolume: 0.55,
  bgmVolume: 0.75,
  coinSoundType: 'normal',
  musicConsole: 'character',
  musicSet: 'character',
  classicUpgrades: true,
  classicSpecialInput: false,
  classicDamageResponse: 'lose_everything',
  classicWeapons: {
    bass: 'water_shield',
    billFirst: 'machine_gun',
    billSecond: 'spread_gun',
    link: 'bomb',
    megaman: 'metal_blade',
    ryuStart: 'shuriken',
    ryuExtra: 'windmill_shuriken',
    samus: 'wave_beam',
    simonStart: 'axe',
    simonExtra: 'cross',
    sophia: 'sophia_missile',
  },
  sophiaWeapon: 'triple_missile',
  initialLivesCount: 3,
  attackStrength: 'normal',
  enemySpeed: 'normal',
  goombaReplacementType: 'goomba',
  damageResponse: 'lose_some',
  piranhaSpawnType: 'some',
  itemDropRate: 'normal',
  startWithMushroom: false,
  lockFrameRate: true,
  tutorials: false,
  cheatNotify: true,
  perCharSkin: {
    mario: 0,
    luigi: 0,
    link: 0,
    megaman: 0,
    bass: 0,
    samus: 0,
    simon: 0,
    bill: 0,
    ryu: 0,
    sophia: 0,
  },
  enabledCharacters: {
    mario: true,
    luigi: true,
    link: true,
    megaman: true,
    bass: true,
    samus: true,
    simon: true,
    bill: true,
    ryu: true,
    sophia: true,
  },
  disabledCharSkins: {},
  disabledMapSkins: [7],
  cheats: DEFAULT_CHEATS,
};

interface ThemeTableEntry {
  theme: number;
  set: number;
  musicType?: string;
}

interface ThemeTablesFile {
  skins: Record<
    string,
    {
      gameClass: string;
      default: Record<string, ThemeTableEntry>;
      packs?: Record<string, Record<string, ThemeTableEntry>>;
    }
  >;
}

const THEME_TABLES = themeTablesJson as unknown as ThemeTablesFile;

/**
 * Exact AS3 `Themes.determineTheme(fullLevStr, levelType)` lookup over `themeTables.json`.
 * Lookup priority mirrors `Themes.as`:
 * 1) Pack-specific override table (`lostLevels` / `special`), checking `[fullKey, world + areaType, areaType]`
 * 2) Default skin table (`default`), checking `[fullKey, world + areaType, areaType]`
 */
export function resolveAreaTheme(
  levelId: string,
  areaId: string,
  areaType: AreaType,
  mapSkin = 0,
  campaignId: CampaignId = 'smb'
): { themeNum: number; setNum: number; bgColor: string; musicType?: string } {
  const world = levelId.split('-')[0] || '1';
  const fullKey = `${levelId}${areaId}`;
  const skinKey = String(Math.max(0, mapSkin));
  const skinDef = THEME_TABLES.skins[skinKey] || THEME_TABLES.skins['0'];

  const keysToTry = [fullKey, `${world}${areaType}`, areaType, 'normal'];
  let matched: ThemeTableEntry | undefined;

  if (skinDef?.packs && (campaignId === 'lostLevels' || campaignId === 'special')) {
    const packTable = skinDef.packs[campaignId];
    if (packTable) {
      for (const k of keysToTry.slice(0, 3)) {
        if (packTable[k]) {
          matched = packTable[k];
          break;
        }
      }
    }
  }

  if (!matched && skinDef?.default) {
    for (const k of keysToTry) {
      if (skinDef.default[k]) {
        matched = skinDef.default[k];
        break;
      }
    }
  }

  const themeNum = matched?.theme ?? 1;
  const setNum = matched?.set ?? 1;
  const musicType = matched?.musicType;

  let bgColor = '#5c94fc';
  if (areaType === 'underGround' || areaType === 'pipeBonus' || areaType === 'castle') {
    bgColor = '#000000';
  } else if (areaType === 'water') {
    bgColor = world === '8' && mapSkin === 0 ? '#000000' : '#2038ec';
  } else if (themeNum === 5) {
    bgColor = '#000000';
  } else if (themeNum === 4) {
    bgColor = '#2038ec';
  } else if (
    (world === '3' || world === '6' || world === 'D') &&
    areaType !== 'coinHeaven'
  ) {
    bgColor = '#000000';
  } else if (mapSkin === 8) {
    bgColor = '#000000';
  } else if (mapSkin === 2) {
    bgColor = '#c4cfa1';
  }

  return { themeNum, setNum, bgColor, musicType };
}
