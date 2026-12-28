/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GamepadMappings } from '../types';

export interface ConnectedGamepadInfo {
  index: number;
  id: string;
  buttonsCount: number;
  axesCount: number;
}

export function getConnectedGamepads(): ConnectedGamepadInfo[] {
  if (!navigator.getGamepads) return [];
  const gamepads = navigator.getGamepads();
  const list: ConnectedGamepadInfo[] = [];
  for (let i = 0; i < gamepads.length; i++) {
    const gp = gamepads[i];
    if (gp) {
      list.push({
        index: gp.index,
        id: gp.id,
        buttonsCount: gp.buttons.length,
        axesCount: gp.axes.length
      });
    }
  }
  return list;
}

// Default standard mappings for controllers
export const DEFAULT_GAMEPAD_MAPPINGS: GamepadMappings = {
  left: 14,     // D-pad Left button (usually index 14 on standard gamepads)
  right: 15,    // D-pad Right button (index 15)
  up: 12,       // D-pad Up (index 12)
  down: 13,     // D-pad Down (index 13)
  jump: 0,      // Button A (usually index 0 on standard mapping)
  attack: 2,    // Button X (usually index 2)
  special: 3,   // Button Y (usually index 3)
  run: 1,       // Button B (index 1)
  start: 9,     // Start button (index 9)
  select: 8     // Select button (index 8)
};

export interface GamepadState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  attack: boolean;
  special: boolean;
  run: boolean;
  start: boolean;
  select: boolean;
}

export function pollGamepad(gpIndex: number, mappings: GamepadMappings): GamepadState {
  const state: GamepadState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    special: false,
    run: false,
    start: false,
    select: false
  };

  if (!navigator.getGamepads) return state;
  const gamepads = navigator.getGamepads();
  const gp = gamepads[gpIndex];
  if (!gp) return state;

  // 1. Read D-pad / Buttons mapped
  const checkButton = (index: number): boolean => {
    if (index >= 0 && index < gp.buttons.length) {
      return gp.buttons[index].pressed;
    }
    return false;
  };

  state.jump = checkButton(mappings.jump);
  state.attack = checkButton(mappings.attack);
  state.special = checkButton(mappings.special);
  state.run = checkButton(mappings.run);
  state.start = checkButton(mappings.start);
  state.select = checkButton(mappings.select);

  // 2. Read directions (check both mapped button index and standard axes as fallback)
  state.left = checkButton(mappings.left);
  state.right = checkButton(mappings.right);
  state.up = checkButton(mappings.up);
  state.down = checkButton(mappings.down);

  // Fallback to primary analog stick axes (Axis 0 = horizontal, Axis 1 = vertical)
  if (gp.axes.length >= 2) {
    const horiz = gp.axes[0];
    const vert = gp.axes[1];

    if (horiz < -0.4) state.left = true;
    if (horiz > 0.4) state.right = true;
    if (vert < -0.4) state.up = true;
    if (vert > 0.4) state.down = true;
  }

  return state;
}
