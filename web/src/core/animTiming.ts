/**
 * Temporizacion de animaciones del original.
 *
 * Las animaciones usan `CustomTimer` (flash.utils.Timer): un frame por tick, con el retardo de
 * `AnimationTimers.as`. Un Timer de Flash solo dispara en los limites de frame del reproductor, y el
 * original corre por defecto a 30 fps (`GameSettings.FRAME_RATE_LOCKED = 30`; 60 si se desbloquea),
 * asi que el periodo real es el retardo redondeado hacia arriba a un multiplo de 1000/30 ms.
 * (Con fisica en segundos reales, la velocidad del juego no depende de ese limite; solo estas animaciones.)
 */
export const ANIM_FRAME_MS = 1000 / 30;

/** Retardos de AnimationTimers.as (ms). */
export const DEL = {
  SLOWEST: 130, // bloques, monedas, bandera, olas
  SUPER_SLOWEST: 280, // arbustos
  VERY_SLOW: 115,
  SLOW: 100,
  MODERATE: 75,
  MIN_FAST: 1000 / 20,
  FAST: 1000 / 30,
} as const;

/** Periodo ideal (ms): el retardo redondeado hacia arriba a un multiplo del frame de 30 fps. */
export function timerPeriodIdeal(delayMs: number): number {
  return Math.ceil(delayMs / ANIM_FRAME_MS - 1e-9) * ANIM_FRAME_MS;
}

/**
 * Periodo efectivo (ms) de un timer compartido del original. Medido en grabaciones del original
 * (Goomba, DEL.SLOW = 100 ms = 3 frames exactos): el cambio de frame ocurre cada 4 frames (133 ms), no 3.
 * Un Timer de Flash se rearma desde el instante en que se despacha su evento (siempre algo despues del
 * limite de frame), asi que un retardo que es multiplo exacto de 2+ frames pierde ese limite y espera
 * uno mas. Un retardo de exactamente 1 frame (FAST) sigue disparando cada frame.
 */
export function timerPeriod(delayMs: number): number {
  const frames = delayMs / ANIM_FRAME_MS;
  const exact = Math.abs(frames - Math.round(frames)) < 1e-9;
  if (exact && Math.round(frames) >= 2) return (Math.round(frames) + 1) * ANIM_FRAME_MS;
  return timerPeriodIdeal(delayMs);
}

/**
 * Frame (0..n-1) de una animacion ciclica de n frames en el tick dado. El primer frame se mantiene
 * `startDelay` ticks extra (CustomMovieClip.animStartFrameDelay: bloques `?` y monedas).
 */
export function cycleFrame(tick: number, n: number, startDelay = 0): number {
  const len = n + startDelay;
  const p = ((tick % len) + len) % len;
  return p <= startDelay ? 0 : p - startDelay;
}

/** CustomMovieClip.animEndFrameNum: the frames a skin leaves blank at the end of an animation are not played. */
export function trimmedFrames(n: number, isEmpty: (frame: number) => boolean): number {
  while (n > 1 && isEmpty(n - 1)) n--;
  return n;
}

/** Tick actual de un timer de periodo `timerPeriod(delayMs)` a los `timeMs` de juego. */
export function tickAt(timeMs: number, delayMs: number): number {
  return Math.floor(timeMs / timerPeriod(delayMs));
}
