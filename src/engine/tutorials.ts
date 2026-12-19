/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ActionMappings, CheatSettings } from '../types';

export interface TutorialDefinition {
  id: string;
  messages: string[];
}

export const STORAGE_VIEWED_TUTORIALS = 'smbc_viewed_tutorials_v3';

export const CHEAT_DISPLAY_NAMES: Partial<Record<keyof CheatSettings | 'levelSelect', string>> = {
  allGroundIsBricks: 'All Ground is Bricks',
  allHammerBros: 'All Hammer Bros.',
  allWeaponsPierce: 'All Weapons Pierce',
  alwaysBreakBricks: 'Always Break Bricks',
  bouncyPits: 'Bouncy Pits',
  classicSamus: 'Classic Samus',
  classicScreenScroll: 'Classic Screen Scroll',
  classicSimon: 'Classic Simon',
  everyoneCanStomp: 'Everyone Can Stomp',
  evilHammerBros: 'Evil Hammer Bros.',
  extraCheckpoints: 'Extra Checkpoints',
  infiniteAmmo: 'Infinite Ammo',
  infiniteLives: 'Infinite Lives',
  infiniteTime: 'Infinite Time',
  invincible: 'Invincible',
  waterMode: 'Water Mode',
  levelSelect: 'Level Select',
  levelSelectUnlocked: 'Level Select',
};

// Exact TUT_VEC definitions from src/com/smbc/managers/TutorialManager.as
export const TUTORIAL_DEFINITIONS: TutorialDefinition[] = [
  {
    id: 'characterSelect',
    messages: [
      'Use the arrow keys to move the cursor, and press JMP_BTN to select a character.',
    ],
  },
  {
    id: 'firstCharacterStart',
    messages: [
      'Each character controls just like they do in their own games. Use arrow keys to move, and press JMP_BTN to jump and ATK_BTN to attack.  Hold ATK_BTN to run with Mario and Luigi.',
      'Some skins control a bit differently than the base character. The descriptions for the differences can be seen on the skin selection menu.',
      'Note that Mario and Luigi are the only characters that can jump on enemies. For some characters, you can press SPC_BTN for an alternate attack and SEL_BTN to change weapons.',
      'You can pause the game by pressing PSE_BTN. In the pause menu, you can save or load a game and change several options. If the game runs slowly, try changing music consoles or turn the music off.',
      'Also, playing with a gamepad is highly recommended. If you have questions about the game, you can review the options and button bindings at any time from the pause menu.',
    ],
  },
  {
    id: 'survival',
    messages: [
      'Suvival mode:\nWhen a character dies in this mode, they will be unusable until you revive them. Reviving a character costs one life. To revive a character, select the character and press JMP_BTN.',
      'If you revive a character that is already alive, that character will gain 2 random power ups plus ammo. You will only be able to revive characters when you enter a new world (after a bowser level).',
      "When you're done reviving characters, press ATK_BTN to enter character select mode.",
    ],
  },
  {
    id: 'star',
    messages: [
      'A star will give you temporary invincibility. All characters have infinite ammo for the duration of the star.',
    ],
  },
  {
    id: 'cheat',
    messages: [
      'Cheats can be unlocked by meeting certain conditions. To find out the required conditions for a cheat, pause the game, go into the cheats menu and select a locked cheat.',
    ],
  },
  {
    id: 'bassStart',
    messages: [
      'Bass:\nPress DWN_BTN and JMP_BTN to dash. Bass can perform a dash jump if you jump while dashing. Bass can also double jump in the air. Press SEL_BTN or SPC_BTN to cycle through weapons when you have them.',
    ],
  },
  {
    id: 'billStart',
    messages: [
      'Bill:\nBill can shoot in different directions if you hold UP_BTN and DWN_BTN while moving. He cannot collect a mushroom and will be killed in one hit.',
    ],
  },
  {
    id: 'billRapid1',
    messages: [
      "Rapid:\nRapid slightly increases Bill's firing speed. He can have two at a time.",
    ],
  },
  {
    id: 'linkStart',
    messages: [
      'Link:\nWhile in the air, Link can perform an upward thrust or downward thrust by pressing UP_BTN or DWN_BTN.',
      'He can throw his boomerang to stun enemies and grab items by pressing SPC_BTN. Press SEL_BTN to switch subweapons if you have more than one.',
    ],
  },
  {
    id: 'UPG_blueRing',
    messages: [
      'Blue Ring:\nThe blue ring prevents Link from getting damaged by his bombs.',
    ],
  },
  {
    id: 'UPG_bow',
    messages: [
      'Bow and Arrows:\nPress SPC_BTN to shoot an arrow across the screen.',
    ],
  },
  {
    id: 'UPG_bomb',
    messages: [
      'Bomb:\nPress SPC_BTN place a bomb. It will explode after a short time. Bombs damage Link if he does not have a mushroom.',
    ],
  },
  {
    id: 'UPG_bombBag',
    messages: [
      "Bomb Bag:\nThe bomb bag increases Link's bomb capacity.",
    ],
  },
  {
    id: 'UPG_quiver',
    messages: [
      "Quiver:\nThe quiver increases Link's arrow capacity.",
    ],
  },
  {
    id: 'UPG_redRing',
    messages: [
      'Red Ring:\nThe red ring allows Link to shoot sword beams across the screen.',
    ],
  },
  {
    id: 'luigiStart',
    messages: [
      'Luigi:\nLuigi can run if you hold ATK_BTN while moving. If he has firepower, press ATK_BTN to throw fireballs.',
      'He controls similarly to Mario, but his controls are more loose and he can jump higher.',
    ],
  },
  {
    id: 'marioStart',
    messages: [
      'Mario:\nMario can run if you hold ATK_BTN while moving. If he has firepower, press ATK_BTN to throw fireballs.',
    ],
  },
  {
    id: 'megamanStart',
    messages: [
      'Mega Man:\nMega man can slide by pressing DWN_BTN and JMP_BTN while on the ground. Press SEL_BTN or SPC_BTN to cycle through weapons when you have them.',
      'Mega Man begins with Rush Coil, which can be used to help Mega Man make some long or high jumps. Press SEL_BTN or SPC_BTN to switch to Rush Coil.',
    ],
  },
  {
    id: 'megamanPowerUp',
    messages: [
      'When Mega Man has a mushroom, hold ATK_BTN to charge up his mega buster.',
      "Note that some Mega Man skins can't charge up their mega buster.",
    ],
  },
  {
    id: 'UPG_chargeKick',
    messages: [
      'Charge Kick:\nPress DWN_BTN and JMP_BTN to damage enemies while sliding.',
    ],
  },
  {
    id: 'UPG_hardKnuckle',
    messages: [
      'Hard Knuckle:\nWhile the hard knuckle is on the screen, press UP_BTN or DWN_BTN to move it up or down.',
    ],
  },
  {
    id: 'UPG_metalBlade',
    messages: [
      'Metal Blade:\nMetal blades can be thrown in 8 directions.',
    ],
  },
  {
    id: 'UPG_pharaohShot',
    messages: [
      'Pharaoh Shot:\nYou can hold ATK_BTN to charge up the pharaoh shot.',
    ],
  },
  {
    id: 'UPG_superArm',
    messages: [
      'Super Arm:\nPress ATK_BTN when touching a brick to pick it up. Press ATK_BTN again to throw it.',
    ],
  },
  {
    id: 'UPG_waterShield',
    messages: [
      'Water Shield:\nPress ATK_BTN to form a shield around you. Press ATK_BTN again to shoot the shield outward.',
    ],
  },
  {
    id: 'UPG_energyBalancer',
    messages: [
      'Energy Balancer:\nWhen you pick up weapon energy, the energy balancer will automatically fill the weapon with the least amount of ammo if you have no weapon selected or if your current weapon is full.',
    ],
  },
  {
    id: 'mushroom',
    messages: [
      'Mushroom:\nA mushroom gives you an extra hit and enhances most characters. By default, if you take damage you will lose the mushroom and some upgrades you collected. You can get most of them back by collecting another mushroom.',
    ],
  },
  {
    id: 'ryuStart',
    messages: [
      'Ryu:\nRyu can climb any wall by jumping toward it. While climbing, press back and JMP_BTN to jump backwards off a wall, or press down and JMP_BTN to detach from a wall.',
      "If you're near the top of a wall, press JMP_BTN to jump on top of it. Press SPC_BTN or UP_BTN and ATK_BTN to throw special weapons when you have enough ammo.",
    ],
  },
  {
    id: 'samusStart',
    messages: [
      'Samus:\nSamus can shoot upward while standing, running, and jumping. Press down while crouching to turn into the morph ball. While in morph ball state, you can set bombs with ATK_BTN.',
    ],
  },
  {
    id: 'UPG_jumpSlash',
    messages: [
      'Jump Slash:\nPress SPC_BTN or UP_BTN and ATK_BTN while in the air to use the jump slash.',
    ],
  },
  {
    id: 'UPG_scroll',
    messages: [
      "Scroll:\nThe scroll increases Ryu's ammo capacity.",
    ],
  },
  {
    id: 'UPG_iceBeam',
    messages: [
      'Ice Beam:\nShooting enemies with the ice beam will freeze them in place for a short time.  Frozen enemies can be used as platforms.',
    ],
  },
  {
    id: 'UPG_waveBeam',
    messages: [
      'Wave Beam:\nThe wave beam arcs up and down as it travels across the screen and passes through walls and pipes.',
    ],
  },
  {
    id: 'UPG_missileExpansion',
    messages: [
      "Missile Expansion:\nThe missile expansion increases Samus' ammo capacity.",
    ],
  },
  {
    id: 'UPG_morphBall',
    messages: [
      'Morph Ball:\nPress down while crouching to turn into the morph ball. If you have bombs, you can set them with ATK_BTN.',
    ],
  },
  {
    id: 'UPG_screwAttack',
    messages: [
      'Screw Attack:\nScrew attack causes spin jumps to damage enemies.',
    ],
  },
  {
    id: 'UPG_variaSuit',
    messages: [
      "Varia Suit:\nThe varia suit protects Samus from fire bars in Bowser's castle.",
    ],
  },
  {
    id: 'samusAmmo',
    messages: [
      'This gives Samus 2 missiles. Press SPC_BTN to fire a missile. Missiles can damage enemies that are invulnerable to regular attacks.',
      'While the Classic Samus cheat is active, press SPC_BTN to toggle missile mode and ATK_BTN while in missile mode to fire missiles.',
    ],
  },
  {
    id: 'simonStart',
    messages: [
      'Simon:\nSimon can double jump if you press JMP_BTN while in the air. Press SPC_BTN or UP_BTN and ATK_BTN to use subweapons if you have enough ammo.',
    ],
  },
  {
    id: 'sophiaStart',
    messages: [
      'Sophia:\nSophia can use special weapons with SPC_BTN or DWN_BTN and ATK_BTN when you have them. Press SEL_BTN to switch between them.',
    ],
  },
  {
    id: 'UPG_ceilingClimb',
    messages: [
      'Ceiling Climb:\nJump into a ceiling to grapple to it. To temporarily disable grapple, hold down while in the air.',
    ],
  },
  {
    id: 'UPG_hover',
    messages: [
      'Hover:\nPress and hold JMP_BTN while in the air to hover. The hover bar will recharge over time.',
    ],
  },
  {
    id: 'UPG_homingMissile',
    messages: [
      'Homing Missile:\nPress SPC_BTN or DWN_BTN and ATK_BTN to fire a homing missile when enemies are on screen. If you have multiple weapons, press SEL_BTN to switch between them.',
    ],
  },
  {
    id: 'UPG_wallClimb',
    messages: [
      'Wall Climb:\nHold up while approaching a wall to climb up it. Hold down while approaching a cliff to climb down it. Sophia can climb into gaps by holding the direction toward the gap while driving over it.',
      'While climbing a wall, press JMP_BTN to jump off and grapple to a nearby wall. To drop from a wall without jumping, hold the direction toward the wall and press JMP_BTN.',
    ],
  },
];

const TUTORIAL_MAP = new Map<string, TutorialDefinition>(
  TUTORIAL_DEFINITIONS.map((def) => [def.id, def])
);

function formatButtonLabel(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map: Record<string, string> = {
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
    Space: 'Space',
    Enter: 'Enter',
    Tab: 'Tab',
    Backspace: 'Backsp',
    Escape: 'Esc',
  };
  return map[code] || code;
}

export function formatTutorialMessage(template: string, keyMappings: ActionMappings): string {
  return template
    .replaceAll('LFT_BTN', formatButtonLabel(keyMappings.left))
    .replaceAll('RHT_BTN', formatButtonLabel(keyMappings.right))
    .replaceAll('UP_BTN', formatButtonLabel(keyMappings.up))
    .replaceAll('DWN_BTN', formatButtonLabel(keyMappings.down))
    .replaceAll('JMP_BTN', formatButtonLabel(keyMappings.jump))
    .replaceAll('ATK_BTN', formatButtonLabel(keyMappings.attack))
    .replaceAll('SPC_BTN', formatButtonLabel(keyMappings.run))
    .replaceAll('PSE_BTN', formatButtonLabel(keyMappings.start))
    .replaceAll('SEL_BTN', formatButtonLabel(keyMappings.select));
}

export function loadViewedTutorialIds(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_VIEWED_TUTORIALS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // ignore invalid JSON
  }
  return new Set();
}

export function saveViewedTutorialIds(viewed: Set<string>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_VIEWED_TUTORIALS, JSON.stringify(Array.from(viewed)));
  } catch {
    // ignore quota errors
  }
}

export function resetAllViewedTutorials(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(STORAGE_VIEWED_TUTORIALS);
  } catch {
    // ignore
  }
}

const TUTORIAL_ALIASES: Record<string, string> = {
  UPG_rapid1: 'billRapid1',
  UPG_rapid2: 'billRapid1',
  fireFlower: 'UPG_fireFlower',
};

export function consumeTutorialMessages(
  tutId: string,
  tutorialsEnabled: boolean,
  keyMappings: ActionMappings,
  viewedCache?: Set<string>
): string[] {
  if (!tutorialsEnabled) return [];
  const canonicalId = TUTORIAL_ALIASES[tutId] ?? tutId;
  const def = TUTORIAL_MAP.get(canonicalId);
  if (!def) return [];
  const viewed = viewedCache ?? loadViewedTutorialIds();
  if (viewed.has(canonicalId)) return [];
  viewed.add(canonicalId);
  saveViewedTutorialIds(viewed);
  return def.messages.map((msg) => formatTutorialMessage(msg, keyMappings));
}

export function formatCheatUnlockMessages(
  newlyUnlocked: Array<keyof CheatSettings>,
  cheatNotify: boolean
): string[] {
  if (!cheatNotify || newlyUnlocked.length === 0) return [];
  return newlyUnlocked.map((key) => {
    const label = CHEAT_DISPLAY_NAMES[key] || String(key);
    return `You unlocked ${label} cheat!`;
  });
}
