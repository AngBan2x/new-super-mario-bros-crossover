/** MarioBase.FEATHER_FRAMES_SHOW_ARR: the feather exists only in these MarioMc frames (not in crouch, swim-down...). */
export const FEATHER_FRAMES: ReadonlySet<string> = new Set([
    'stand_2', 'standUp_2', 'pipe_2', 'walk-1_2', 'walk-2_2', 'walk-3_2', 'walkShoot-1_2', 'walkShoot-2_2', 'walkShoot-3_2', 'jumpStart_2', 'jumpEnd_2',
    'skid_2', 'shoot_2', 'swimStillStart_2', 'swimStillEnd_2', 'paddleFastStart_2', 'paddleFast-2_2', 'paddleFast-3_2', 'paddleFast-4_2',
    'paddleFast-5_2', 'paddleFast-6_2', 'paddleFast-7_2', 'paddleFastEnd_2', 'paddleSlowStart_2', 'paddleSlow-2_2', 'paddleSlow-3_2',
    'paddleSlow-4_2', 'paddleSlow-5_2', 'paddleSlow-6_2', 'paddleSlow-7_2', 'paddleSlow-8_2', 'paddleSlow-9_2', 'paddleSlowEnd_2',
    'climbStart_2', 'climbEnd_2',
  ]);

/** Skins that have a feather (SML2 Mario, SML2 Space Mario, and skin 12). */
export const FEATHER_SKINS: readonly number[] = [2, 12, 14];

/** The feather is drawn only with the fire flower, in a skin that has one, and in a listed frame. */
export function featherVisible(fire: boolean, skin: number, label: string): boolean {
  return fire && FEATHER_SKINS.includes(skin) && FEATHER_FRAMES.has(label);
}

/**
 * In the exported MarioMc the feather layer of `pipe_2` sits at the crouch position (-48,-82) while the body is the standing pose,
 * so the feather floats beside the head when entering/leaving a vertical pipe. Put it where `stand_2` has it.
 */
export function fixPipeFeather(frames: { label: string | null; layers: { offX: number; offY: number }[] }[]): void {
  const stand = frames.find((f) => f.label === 'stand_2'), pipe = frames.find((f) => f.label === 'pipe_2');
  if (!stand || !pipe || !stand.layers[1] || !pipe.layers[1]) return;
  pipe.layers[1].offX = stand.layers[1].offX; pipe.layers[1].offY = stand.layers[1].offY;
}
