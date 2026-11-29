/**
 * Bucle de paso fijo desacoplado del render.
 *
 * - La simulación avanza siempre en pasos de SIM_DT (determinista, independiente del fps).
 * - Con frameskip ACTIVADO, si el render llega tarde se ejecutan varios pasos para
 *   mantener la velocidad real (hasta maxCatchUp); los frames intermedios no se dibujan.
 * - Con frameskip DESACTIVADO se ejecuta como máximo 1 paso por frame: en equipos lentos
 *   el juego se ralentiza en vez de saltar frames (como el Flash original).
 */
export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

export class FixedStep {
  frameskip = true;
  maxCatchUp = 5;
  private acc = 0;
  /** pasos ejecutados en la ultima llamada (para HUD/depuracion) */
  lastSteps = 0;

  advance(deltaMs: number, step: (dt: number) => void): number {
    this.acc += Math.min(deltaMs, 250) / 1000; // evita la "espiral de la muerte" tras pausas
    let n = 0;
    const limit = this.frameskip ? this.maxCatchUp : 1;
    while (this.acc >= SIM_DT && n < limit) {
      step(SIM_DT);
      this.acc -= SIM_DT;
      n++;
    }
    // Si se alcanzo el limite, descarta el atraso para no acumularlo indefinidamente.
    if (n === limit && this.acc >= SIM_DT) this.acc = this.acc % SIM_DT;
    this.lastSteps = n;
    return n;
  }
}
