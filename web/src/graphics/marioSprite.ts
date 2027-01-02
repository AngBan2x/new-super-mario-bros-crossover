import { featherVisible } from './featherFrames.ts';
import { DEL, timerPeriod, timerPeriodIdeal } from '../core/animTiming.ts';
import Phaser from 'phaser';
import type { Atlas } from './atlas.ts';
import { swimLabel } from '../core/water.ts';
import { GROW_FRAME_TIME, HURT_FRAME_TIME, type HitSize, type Mario } from '../entities/mario.ts';
import { marioAlpha } from '../core/cheats.ts';

const CLIP = 'MarioMc';

/**
 * Intervalo (s) entre frames de caminar/correr segun |vx| (MarioBase.as: WALK_TMR_*, RUN_TMR_*, AnimationTimers.as),
 * redondeado al limite de frame de Flash (ver animTiming.ts). Los skins 4 y 5 usan timers mas lentos al correr.
 */
/** Walking animation speed while entering a horizontal pipe (Character.horzPipeSpeed). */
const PIPE_WALK_VX = 50;
export function walkFrameTime(vxAbs: number, skin = 0): number {
  const slowSet = skin === 4 || skin === 5;
  let ms: number;
  if (vxAbs <= 50) ms = DEL.VERY_SLOW;
  else if (vxAbs <= 100) ms = DEL.SLOW;
  else if (vxAbs <= 165) ms = slowSet ? DEL.SLOW : DEL.MODERATE;
  else if (vxAbs <= 220) ms = slowSet ? DEL.MODERATE : DEL.MIN_FAST;
  else ms = slowSet ? DEL.MIN_FAST : DEL.FAST;
  return timerPeriodIdeal(ms) / 1000; // Mario's walk timing was validated against the ideal period (not re-measured)
}

/**
 * Elige y dibuja el frame de MarioMc segun el estado de `Mario`.
 * Etiquetas: stand/walk-1..4/skid/jumpStart/fallStart/crouch/die con sufijo _1 (chico) o _2 (grande);
 * growStart..growEnd y takeDamageStart..takeDamageEnd son secuencias de frames sin etiqueta intermedia.
 */
export class MarioSprite {
  /** Una imagen por (frame, orientacion): no se cambia la textura de una imagen viva (evita barras/parpadeos por UV obsoletos). */
  private pool = new Map<string, Phaser.GameObjects.Image>();
  private cur: Phaser.GameObjects.Image | null = null;
  private readonly scene: Phaser.Scene;
  get image(): Phaser.GameObjects.Image { return this.cur!; }
  private walkPhase = 0;
  /** recorrido de las secuencias de crecer y recibir dano, en frames del atlas */
  /** Capa de pluma (featherStg): segunda capa de los frames con apariencia grande; solo visible con flor de fuego. */
  private static readonly FEATHER_LAYER = [1] as const;
  /** Propiedades que dependen de las hojas del skin actual (se recalculan en refresh()). */
  /** Numero de skin (afecta a los timers de caminar). */
  skin = 0;
  private walkLen = 4;
  private hasFall = true;
  private hasSmallCrouch = true;
  private leftByJump = true;
  private wasOnGround = true;
  private heldFrame = 0;
  readonly growRange: [number, number];
  readonly hurtRange: [number, number];

  constructor(scene: Phaser.Scene, private atlas: Atlas, private mario: Mario) {
    this.scene = scene;
    this.growRange = [atlas.indexOf(CLIP, 'growStart'), atlas.indexOf(CLIP, 'growEnd')];
    this.hurtRange = [atlas.indexOf(CLIP, 'takeDamageStart'), atlas.indexOf(CLIP, 'takeDamageEnd')];
    mario.growDuration = (this.growRange[1] - this.growRange[0] + 1) * GROW_FRAME_TIME;
    mario.hurtDuration = (this.hurtRange[1] - this.hurtRange[0] + 1) * HURT_FRAME_TIME;
    this.setHitboxesFromAtlas();
    this.refresh();
  }

  /** Reglas por skin del original (MarioBase.setCurrentBmdSkin): se llama al crear y al cambiar de skin. */
  private climbPhase = 0;
  private swimClock = 0;
  refresh(): void {
    const a = this.atlas, empty = (l: string) => {
      const i = a.indexOf(CLIP, l); return i < 0 || a.frameIsEmpty(CLIP, i, MarioSprite.FEATHER_LAYER);
    };
    this.walkLen = empty('walk-4_2') ? 3 : 4; // skins de 3 frames (estilo NES) o de 4
    this.hasFall = !empty('fallStart_2');
    this.hasSmallCrouch = !empty('crouch_1');
    this.mario.canCrouchSmall = this.hasSmallCrouch;
    // Las texturas/frames se recrean al cambiar de skin o de hoja: se descartan las imagenes.
    for (const im of this.pool.values()) im.destroy();
    this.pool.clear(); this.cur = null;
  }

  /** HRect de cada apariencia (stand_1, stand_2, crouch_2) -> cajas de colision de Mario. */
  private setHitboxesFromAtlas(): void {
    const box = (label: string): HitSize | null => {
      const f = this.atlas.frameData(CLIP, this.atlas.indexOf(CLIP, label));
      const b = f?.boxes.find((x) => x.kind === 'hit');
      return b ? { w: b.w, h: b.h } : null;
    };
    const small = box('stand_1'), big = box('stand_2'), crouch = box('crouch_2');
    if (small) this.mario.hitboxes.small = small;
    if (big) this.mario.hitboxes.big = big;
    if (crouch) this.mario.hitboxes.crouch = crouch;
  }

  private heldWasStand = true; // before touching ground the held pose is the stand pose (relocated Mario falls with the jump frame)
  /** Vertical pipe pose (`pipe` frame, MarioBase.enterPipeVert); skins that do not draw it keep the stand pose. */
  private pipePose(suf: string): number {
    const i = this.atlas.indexOf(CLIP, `pipe${suf}`);
    return i >= 0 && !this.atlas.frameIsEmpty(CLIP, i, MarioSprite.FEATHER_LAYER) ? i : this.atlas.indexOf(CLIP, `stand${suf}`);
  }

  /** Indice de frame del atlas para el estado actual. */
  frameIndex(): number {
    const m = this.mario, a = this.atlas, suf = m.power === 'big' ? '_2' : '_1';
    const by = (l: string) => { const i = a.indexOf(CLIP, l); return i >= 0 ? i : a.indexOf(CLIP, `stand${suf}`); };
    if (m.phase === 'dying') return by('die_1');
    // Sliding: climbStart/climbEnd alternate every FLAG_POLE_SLIDE_ANIM_TMR (ANIM_MIN_FAST) while moving; stopped, the frame is locked on climbStart.
    if (m.phase === 'flagSlide') return by(m.vy !== 0 && Math.floor(this.climbPhase) % 2 === 1 ? `climbEnd${suf}` : `climbStart${suf}`);
    // Character.vineAnimTmr (ANIM_SLOW_TMR): climbStart/climbEnd alternate while he moves; stopped, the animation stops on the current frame.
    if (m.phase === 'vine') return by(Math.floor(this.climbPhase) % 2 === 1 ? `climbEnd${suf}` : `climbStart${suf}`);
    if (m.phase === 'pipe') return m.pipeMode === 'enterH' ? by(`walk-${(Math.floor(this.walkPhase) % this.walkLen) + 1}${suf}`) : this.pipePose(suf);
    if (m.phase === 'growing') {
      const [s, e] = this.growRange;
      return Math.min(e, s + Math.floor(m.phaseTime / GROW_FRAME_TIME));
    }
    if (m.phase === 'shrinking') {
      const [s, e] = this.hurtRange;
      return Math.min(e, s + Math.floor(m.phaseTime / HURT_FRAME_TIME));
    }
    if (m.crouching || (m.power === 'big' && m.hitH === m.hitboxes.crouch.h && m.hitboxes.crouch.h < m.hitboxes.big.h)) return by(`crouch${suf}`);
    if (!m.onGround) {
      if (m.fire && m.shootTime > 0) return by('shoot_2');
      if (m.waterLevel) return by(swimLabel(m.stroke, m.strokeFast, this.swimClock) + suf);
      if (this.hasFall) return by(m.vy < 0 ? `jumpStart${suf}` : `fallStart${suf}`);
      // Sin frame de caida: tras saltar se queda jumpStart; al caer de un borde se mantiene el frame que tenia.
      // MarioBase.checkState: leaving the ground from the stand pose switches to the jump frame.
      if (this.heldFrame === a.indexOf(CLIP, `skid${suf}`)) this.heldFrame = by(`walk-${this.walkLen}${suf}`); // MarioBase.checkState: skid -> walkEndLab in the air
      return this.leftByJump || this.heldWasStand ? by(`jumpStart${suf}`) : this.heldFrame;
    }
    const throwing = m.fire && m.shootTime > 0;
    if (m.skidding) return by(`skid${suf}`);
    // MarioBase.setCurrentBmdSkin: singleFirePowerFrame = skinNum != 0. Only the NES skin has walkShoot-N frames; every other skin shows the single
    // `shoot` frame while shooting, even when walking (their walkShoot slots are empty: Mario vanished).
    if (throwing && this.skin !== 0) return by('shoot_2');
    if (Math.abs(m.vx) < 1) {
      if (throwing) return by('shoot_2');
      const up = m.lookingUp ? a.indexOf(CLIP, `standUp${suf}`) : -1; // skins that do not draw it keep the stand pose
      return up >= 0 && !a.frameIsEmpty(CLIP, up, MarioSprite.FEATHER_LAYER) ? up : by(`stand${suf}`);
    }
    if (throwing) { const w = a.indexOf(CLIP, `walkShoot-${(Math.floor(this.walkPhase) % this.walkLen) + 1}_2`); if (w >= 0) return w; }
    return by(`walk-${(Math.floor(this.walkPhase) % this.walkLen) + 1}${suf}`);
  }

  /** Cheats.invincible (also on the title screen; the demo's own invincibility stays opaque). */
  invincibleCheat = false;

  update(dt: number): void {
    const m = this.mario;
    if (m.phase === 'flagSlide') { if (m.vy !== 0) this.climbPhase += dt * 1000 / timerPeriod(DEL.MIN_FAST); }
    else if (m.phase === 'vine') { if (m.vy !== 0) this.climbPhase += dt * 1000 / timerPeriod(DEL.SLOW); } else this.climbPhase = 0;
    if (m.phase === 'normal' && m.onGround && Math.abs(m.vx) >= 1) this.walkPhase += dt / walkFrameTime(Math.abs(m.vx), this.skin);
    else if (m.phase === 'pipe' && m.pipeMode === 'enterH') this.walkPhase += dt / walkFrameTime(PIPE_WALK_VX, this.skin); // walks into a horizontal pipe
    else if (!m.onGround || Math.abs(m.vx) < 1) this.walkPhase = 0;
    this.swimClock += dt;

    if (this.wasOnGround && !m.onGround) this.leftByJump = m.vy < 0;
    this.wasOnGround = m.onGround;
    const fi = this.frameIndex();
    if (m.onGround) { this.heldFrame = fi; this.heldWasStand = fi === this.atlas.indexOf(CLIP, `stand${m.power === 'big' ? '_2' : '_1'}`) || fi === this.atlas.indexOf(CLIP, `standUp${m.power === 'big' ? '_2' : '_1'}`) || (m.phase === 'pipe' && m.pipeMode !== 'enterH'); }
    // La pluma solo aparece con la flor de fuego (y solo en los skins que la dibujan).
    const showFeather = featherVisible(m.fire, this.skin, this.atlas.labelAt(CLIP, fi));
    const s = this.atlas.sprite(CLIP, fi, showFeather ? [] : MarioSprite.FEATHER_LAYER);
    if (!s) return;
    const flip = m.facing === -1, key = `${s.tex}|${s.frame}|${flip ? 1 : 0}`;
    let img = this.pool.get(key);
    if (!img) { img = this.scene.add.image(0, 0, s.tex, s.frame).setOrigin(0).setFlipX(flip); this.pool.set(key, img); }
    img.setDepth(m.phase === 'pipe' ? 1.9 : 10); // inside a pipe Mario is drawn behind the ground
    if (this.cur && this.cur !== img) this.cur.setVisible(false);
    this.cur = img;
    const left = flip ? m.x - (s.offX + s.w) : m.x + s.offX;
    img.setPosition(Math.round(left), Math.round(m.y + s.offY)); // posicion entera: con coordenadas fraccionarias el muestreo se sale del frame y aparecen columnas del frame vecino
    // Hurt Mario is only translucent (TD_ALPHA): no flicker, which the original keeps for Samus and Mega Man.
    img.setVisible(m.visible).setAlpha(marioAlpha(m.translucent, this.invincibleCheat));
  }
}
