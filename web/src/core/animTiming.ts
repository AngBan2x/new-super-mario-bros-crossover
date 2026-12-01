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

/** Periodo efectivo (ms) de un timer con ese retardo. */
export function timerPeriod(delayMs: number): number {
  return Math.ceil(delayMs / ANIM_FRAME_MS - 1e-9) * ANIM_FRAME_MS;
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

/** Tick actual de un timer de periodo `timerPeriod(delayMs)` a los `timeMs` de juego. */
export function tickAt(timeMs: number, delayMs: number): number {
  return Math.floor(timeMs / timerPeriod(delayMs));
}
