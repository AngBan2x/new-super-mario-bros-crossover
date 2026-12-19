/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ActionMappings, GamepadMappings } from '../types';
import { pollGamepad } from '../utils/gamepad';

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  attack: boolean;
  run: boolean;
  start: boolean;
  select: boolean;
}

export const EMPTY_INPUT: InputSnapshot = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  attack: false,
  run: false,
  start: false,
  select: false
};

export function captureInput(
  keysPressed: Record<string, boolean>,
  keyMappings: ActionMappings,
  selectedGamepadIndex: number,
  gamepadMappings: GamepadMappings,
  virtualButtons?: Partial<InputSnapshot>
): InputSnapshot {
  const gp =
    selectedGamepadIndex >= 0
      ? pollGamepad(selectedGamepadIndex, gamepadMappings)
      : EMPTY_INPUT;

  return {
    left: Boolean(keysPressed[keyMappings.left]) || gp.left || Boolean(virtualButtons?.left),
    right: Boolean(keysPressed[keyMappings.right]) || gp.right || Boolean(virtualButtons?.right),
    up: Boolean(keysPressed[keyMappings.up]) || gp.up || Boolean(virtualButtons?.up),
    down: Boolean(keysPressed[keyMappings.down]) || gp.down || Boolean(virtualButtons?.down),
    jump: Boolean(keysPressed[keyMappings.jump]) || gp.jump || Boolean(virtualButtons?.jump),
    attack: Boolean(keysPressed[keyMappings.attack]) || gp.attack || Boolean(virtualButtons?.attack),
    run: Boolean(keysPressed[keyMappings.run]) || gp.run || Boolean(virtualButtons?.run),
    start: Boolean(keysPressed[keyMappings.start]) || gp.start || Boolean(virtualButtons?.start),
    select: Boolean(keysPressed[keyMappings.select]) || gp.select || Boolean(virtualButtons?.select)
  };
}

export function isHeld(curr: InputSnapshot, action: keyof InputSnapshot): boolean {
  return curr[action];
}

export function isJustPressed(
  curr: InputSnapshot,
  prev: InputSnapshot,
  action: keyof InputSnapshot
): boolean {
  return curr[action] && !prev[action];
}
