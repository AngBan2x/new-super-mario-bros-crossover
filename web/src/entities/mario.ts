import { isSolid, TILE } from '../core/tiles.ts';
import type { Area } from '../core/levelParser.ts';

/**
 * Fisica de Mario portada de MarioBase.as / Mario.as (unidades originales: px y px/s, tile = 32 px).
 * Fase 1: caminar/correr, derrape, salto variable y colision con tiles. Sin agua, vides ni power-ups.
 * x = centro horizontal, y = pies. Eje Y hacia abajo.
 */
export interface Input { left: boolean; right: boolean; run: boolean; jump: boolean }

// Constantes (Mario.as / MarioBase.as)
const GRAVITY = 1500;
const AX = 350;
const MAX_WALK = 175;
const MAX_RUN = 300;
const MIN_WALK_SPEED = 40;
const FX_WALK = 0.075;
const FX_SKID = 0.03;
const FX_RUN_TO_WALK = 0.02;
const FY = 0.000001;
const VY_MAX_FALL = 600;
const JUMP_RUN_VX = 175;
const JUMP = { normal: { speed: 400, height: 84 }, run: { speed: 420, height: 112 } };
const JUMP_HEIGHT_MIN = 38;

// Hitbox de Mario chico (aproximada; se ajustara contra el original en la Fase 2).
export const HIT_W = 24;
export const HIT_H = 32;

export class Mario {
  x = 0; y = 0; vx = 0; vy = 0;
  facing: 1 | -1 = 1;
  onGround = false;
  /** Pared invisible izquierda (borde izquierdo de la camara). null = desactivada. */
  wallX: number | null = null;
  /** true si la pared lo dejo atrapado contra un solido en este paso (aplastado). */
  crushed = false;
  private vxMax = MAX_WALK;
  private jumpRise = false;
  private jumpEnd = 0;
  private jumpEndMin = 0;
  private releasedJump = true;
  private frictionY = false;
  private jumpHeld = false;

  private readonly area: Area;
  constructor(area: Area) { this.area = area; }

  step(dt: number, inp: Input): void {
    this.horizontal(dt, inp);
    this.vertical(dt, inp);
    this.moveX(dt);
    this.moveY(dt);
  }

  private horizontal(dt: number, i: Input): void {
    const dirPressed = i.left !== i.right;
    if (i.right && !i.left) {
      this.vx += AX * dt;
      if (this.onGround) { this.facing = 1; if (this.vx < 0) this.vx *= Math.pow(FX_SKID, dt); }
    } else if (i.left && !i.right) {
      this.vx -= AX * dt;
      if (this.onGround) { this.facing = -1; if (this.vx > 0) this.vx *= Math.pow(FX_SKID, dt); }
    } else if ((i.left && i.right) || (!i.left && !i.right && this.onGround)) {
      this.vx *= Math.pow(FX_WALK, dt);
      if (Math.abs(this.vx) < MIN_WALK_SPEED) this.vx = 0;
    }
    if (i.run) this.vxMax = MAX_RUN;
    this.vx = Math.max(-this.vxMax, Math.min(this.vxMax, this.vx));
    if (!i.run) {
      if (Math.abs(this.vx) > MAX_WALK) { if (dirPressed) this.vx *= Math.pow(FX_RUN_TO_WALK, dt); }
      else this.vxMax = MAX_WALK;
    }
  }

  private endRise(): void {
    if (!this.jumpRise) return;
    this.jumpRise = false;
    if (this.releasedJump) this.frictionY = true;
  }

  private vertical(dt: number, i: Input): void {
    // Flanco de subida / bajada del boton de salto
    if (i.jump && !this.jumpHeld && this.onGround) {
      const j = Math.abs(this.vx) >= JUMP_RUN_VX ? JUMP.run : JUMP.normal;
      this.jumpEnd = this.y - j.height;
      this.jumpEndMin = this.y - JUMP_HEIGHT_MIN;
      this.vy = -j.speed;
      this.onGround = false;
      this.jumpRise = true;
      this.frictionY = false;
      this.releasedJump = false;
    }
    if (!i.jump && this.jumpHeld && !this.releasedJump) {
      this.releasedJump = true;
      if (this.y <= this.jumpEndMin) { this.frictionY = true; this.jumpRise = false; }
    }
    this.jumpHeld = i.jump;

    if (!this.onGround && this.jumpRise) {
      if (this.y <= this.jumpEnd) { this.y = this.jumpEnd; this.endRise(); }
      else if (this.releasedJump && this.y <= this.jumpEndMin) { this.y = this.jumpEndMin; this.endRise(); }
    }
    if (this.frictionY) { if (this.vy < 0) this.vy *= Math.pow(FY, dt); else this.frictionY = false; }
    if (!this.jumpRise) this.vy = Math.min(this.vy + GRAVITY * dt, VY_MAX_FALL);
  }

  private solidAt(col: number, row: number): boolean {
    if (col < 0 || col >= this.area.cols) return col < 0; // pared invisible a la izquierda
    if (row < 0) return false;
    if (row >= this.area.rows) return false;
    return isSolid(this.area.cells[row]![col]!);
  }

  private overlaps(x: number, y: number): boolean {
    const c0 = Math.floor((x - HIT_W / 2) / TILE), c1 = Math.floor((x + HIT_W / 2 - 1e-6) / TILE);
    const r0 = Math.floor((y - HIT_H) / TILE), r1 = Math.floor((y - 1e-6) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.solidAt(c, r)) return true;
    return false;
  }

  private moveX(dt: number): void {
    let nx = this.x + this.vx * dt;
    if (this.overlaps(nx, this.y)) {
      // Ajusta al borde del tile contra el que choca
      const half = HIT_W / 2;
      nx = this.vx > 0 ? Math.floor((nx + half) / TILE) * TILE - half : (Math.floor((nx - half) / TILE) + 1) * TILE + half;
      this.vx = 0;
    }
    this.x = nx;
    this.crushed = false;
    if (this.wallX !== null && this.x - HIT_W / 2 < this.wallX) {
      this.x = this.wallX + HIT_W / 2;
      if (this.vx < 0) this.vx = 0;
      // Empujado contra la pared y contra un solido a la vez: aplastado (como en la NES).
      if (this.overlaps(this.x, this.y)) this.crushed = true;
    }
  }

  private moveY(dt: number): void {
    let ny = this.y + this.vy * dt;
    this.onGround = false;
    if (this.overlaps(this.x, ny)) {
      if (this.vy > 0) { ny = Math.floor(ny / TILE) * TILE; this.onGround = true; }
      else { ny = (Math.floor((ny - HIT_H) / TILE) + 1) * TILE + HIT_H; this.endRise(); }
      this.vy = 0;
    }
    this.y = ny;
  }
}
