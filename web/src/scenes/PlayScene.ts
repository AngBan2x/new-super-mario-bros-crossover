import Phaser from 'phaser';
import { parseLevel, type Area } from '../core/levelParser.ts';
import { TILE, isSolid } from '../core/tiles.ts';
import { FixedStep } from '../core/fixedStep.ts';
import { FPS_OPTIONS, loadSettings, saveSettings } from '../core/settings.ts';
import { Mario, HIT_W, HIT_H, type Input } from '../entities/mario.ts';

export const VIEW_W = 512, VIEW_H = 480;

/** Fase 1: nivel 1-1 con rectangulos de color como placeholder (los sprites llegan en la Fase 2). */
export class PlayScene extends Phaser.Scene {
  private area!: Area;
  private mario!: Mario;
  private marioGfx!: Phaser.GameObjects.Rectangle;
  private hud!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private loop = new FixedStep();
  private settings = loadSettings();
  private start = { x: 0, y: 0 };
  private cameraX = 0;

  constructor() { super('play'); }

  preload(): void { this.load.text('lvl', 'assets/level/Smb.xml'); }

  create(): void {
    const level = parseLevel(this.cache.text.get('lvl') as string, '1-1');
    this.area = level.areas.get(level.mainArea)!;
    this.drawTiles();

    this.mario = new Mario(this.area);
    this.area.cells.forEach((row, r) => row.forEach((cell, c) => {
      if (cell.some((o) => o.name === 'playerStart')) this.start = { x: c * TILE + TILE / 2, y: (r + 1) * TILE };
    }));
    this.respawn();
    this.marioGfx = this.add.rectangle(0, 0, HIT_W, HIT_H, 0xe52521).setOrigin(0.5, 1).setDepth(10);

    this.hud = this.add.text(8, 8, '', { fontFamily: 'monospace', fontSize: '14px', color: '#fff', backgroundColor: '#000a' })
      .setScrollFactor(0).setDepth(20);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,SPACE,SHIFT,Z,F,W,OPEN_BRACKET,CLOSED_BRACKET') as Record<string, Phaser.Input.Keyboard.Key>;
    this.applySettings();
    this.cameras.main.setBounds(0, 0, this.area.cols * TILE, VIEW_H);
  }

  private drawTiles(): void {
    const g = this.add.graphics();
    this.cameras.main.setBackgroundColor(0x5c94fc);
    this.area.cells.forEach((row, r) => row.forEach((cell, c) => {
      if (cell.length === 0) return;
      const solid = isSolid(cell);
      const n = cell[0]!.name;
      const color = solid ? (n === 'brick' ? 0xb84c00 : n.startsWith('groundPipe') ? 0x00a800 : n === 'itemBlock' ? 0xfcb800 : 0x8b5a2b)
        : n === 'coin' ? 0xfcd800 : n.startsWith('enemy') ? 0xa4452a : 0;
      if (!color) return;
      g.fillStyle(color).fillRect(c * TILE, r * TILE, TILE, TILE);
      if (solid) g.lineStyle(1, 0x000000, 0.35).strokeRect(c * TILE + 0.5, r * TILE + 0.5, TILE - 1, TILE - 1);
    }));
  }

  private respawn(): void {
    Object.assign(this.mario, { x: this.start.x, y: this.start.y, vx: 0, vy: 0 });
    this.cameraX = 0;
  }

  private applySettings(): void {
    this.game.loop.setFPSLimit(this.settings.fps);
    this.loop.frameskip = this.settings.frameskip;
    saveSettings(this.settings);
  }

  private readSettingsKeys(): void {
    const JD = Phaser.Input.Keyboard.JustDown;
    let changed = false;
    if (JD(this.keys.F!)) { this.settings.frameskip = !this.settings.frameskip; changed = true; }
    // TEMPORAL: cuando exista el menu de pausa, esta opcion se movera ahi y se quitara la tecla W.
    if (JD(this.keys.W!)) { this.settings.leftWall = !this.settings.leftWall; changed = true; }
    const i = (FPS_OPTIONS as readonly number[]).indexOf(this.settings.fps);
    if (JD(this.keys.OPEN_BRACKET!) && i > 0) { this.settings.fps = FPS_OPTIONS[i - 1]!; changed = true; }
    if (JD(this.keys.CLOSED_BRACKET!) && i < FPS_OPTIONS.length - 1) { this.settings.fps = FPS_OPTIONS[i + 1]!; changed = true; }
    if (changed) this.applySettings();
  }

  override update(_time: number, delta: number): void {
    this.readSettingsKeys();
    const k = this.keys;
    const inp: Input = {
      left: k.LEFT!.isDown, right: k.RIGHT!.isDown,
      run: k.SHIFT!.isDown || k.Z!.isDown, jump: k.SPACE!.isDown || k.UP!.isDown,
    };
    // La pared sigue al borde izquierdo de la camara (que solo avanza hacia la derecha).
    this.mario.wallX = this.settings.leftWall ? this.cameraX : null;
    this.loop.advance(delta, (dt) => {
      this.mario.step(dt, inp);
      if (this.mario.crushed || this.mario.y > (this.area.rows + 2) * TILE) this.respawn();
    });

    const m = this.mario;
    this.marioGfx.setPosition(m.x, m.y);
    // Como en el original, la camara solo avanza hacia la derecha.
    this.cameraX = Math.max(this.cameraX, Math.min(m.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
    this.cameras.main.scrollX = Math.max(0, this.cameraX);
    this.hud.setText(
      `fps max ${this.settings.fps} ([ ])  frameskip ${this.settings.frameskip ? 'ON' : 'OFF'} (F)\n` +
      `pared izq. ${this.settings.leftWall ? 'ON' : 'OFF'} (W)  ${m.onGround ? 'suelo' : 'aire'}  vx ${m.vx.toFixed(0)}\n` +
      '← → mover · Shift/Z correr · Espacio/↑ saltar',
    );

  }
}
