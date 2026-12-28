import { describe, expect, it } from 'vitest';
import { captureInput, EMPTY_INPUT } from '../engine/input';
import { DEFAULT_GAMEPAD_MAPPINGS, DEFAULT_KEY_MAPPINGS } from '../engine/menuState';

describe('input mappings', () => {
  it('keeps the dedicated special button independent from attack and run', () => {
    expect(DEFAULT_KEY_MAPPINGS.special).toBe('KeyC');
    expect(DEFAULT_GAMEPAD_MAPPINGS.special).toBe(3);

    const input = captureInput(
      { KeyC: true, KeyZ: false, ShiftLeft: false },
      DEFAULT_KEY_MAPPINGS,
      -1,
      DEFAULT_GAMEPAD_MAPPINGS,
    );

    expect(input.special).toBe(true);
    expect(input.attack).toBe(false);
    expect(input.run).toBe(false);
  });

  it('keeps the special action released in the empty input snapshot', () => {
    expect(EMPTY_INPUT.special).toBe(false);
  });
});
