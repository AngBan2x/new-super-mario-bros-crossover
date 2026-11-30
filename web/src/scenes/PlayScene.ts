import Phaser from 'phaser';
import { parseLevel, type Area } from '../core/levelParser.ts';
import { TILE } from '../core/tiles.ts';
import { FixedStep } from '../core/fixedStep.ts';
import { FPS_OPTIONS, loadSettings, saveSettings } from '../core/settings.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { MarioSprite } from '../graphics/marioSprite.ts';
import { Atlas, type AtlasData } from '../graphics/atlas.ts';
import { LevelView } from '../graphics/levelView.ts';
import { themeShift } from '../graphics/themes.ts';
import { PaletteSheet } from '../core/paletteSheet.ts';
import { recolorSheet } from '../graphics/recolor.ts';
import { gameOfSkin, themeFor, themeGroupsOfSkin, NUM_SKINS, type ThemeGroup } from '../core/themes.ts';

export const VIEW_W = 512, VIEW_H = 480;

/** Fase 1: nivel 1-1 con rectangulos de color como placeholder (los sprites llegan en la Fase 2). */
export class PlayScene extends Phaser.Scene {
  private area!: Area;
  private mario!: Mario;
  private marioSprite!: MarioSprite;
  private worldTime = 0;
  private debug = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');
  private hud!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private loop = new FixedStep();
  private settings = loadSettings();
  private start = { x: 0, y: 0 };
  private cameraX = 0;
  private atlas!: Atlas;
  private view!: LevelView;
  private skin = 0;
  private group: ThemeGroup = { name: '?', theme: 1, set: 1 };
  private groupIdx = 0;
  private levelFullId = '1-1a';
  private pal = new Map<number, PaletteSheet>();
  private loadingSkin = false;

  constructor() { super('play'); }

  preload(): void {
    this.load.text('lvl', 'assets/level/Smb.xml');
    this.load.json('atlas', 'assets/atlas.json');
    this.load.image('src:enemy', 'assets/images/BmdInfo_Enemy000.png');
    this.loadSkinFiles(0);
  }

  private static skinFiles(n: number): [string, string][] {
    const pad = String(n).padStart(3, '0');
    return [
      [`src:theme${n}`, `assets/images/BmdInfo_theme_${pad}.png`],
      [`src:map${n}`, `assets/images/BmdInfo_Map${pad}.png`],
      [`src:mario${n}`, `assets/images/BmdInfo_Mario${pad}.png`],
      [`src:pal${n}`, `assets/images/BmdInfo_palette_${pad}.png`],
    ];
  }

  private loadSkinFiles(n: number): boolean {
    const todo = PlayScene.skinFiles(n).filter(([k]) => !this.textures.exists(k));
    for (const [k, f] of todo) this.load.image(k, f);
    return todo.length > 0;
  }

  create(): void {
    const level = parseLevel(this.cache.text.get('lvl') as string, '1-1');
    this.area = level.areas.get(level.mainArea)!;
    this.levelFullId = `1-1${this.area.id}`;
    this.atlas = new Atlas(this, this.cache.json.get('atlas') as AtlasData,
      { theme: 'src:theme0', map: 'src:map0', mario: 'src:mario0', enemy: 'src:enemy' });
    this.view = new LevelView(this, this.atlas, this.area);

    this.mario = new Mario(this.area);
    this.area.cells.forEach((row, r) => row.forEach((cell, c) => {
      if (cell.some((o) => o.name === 'playerStart')) this.start = { x: c * TILE + TILE / 2, y: (r + 1) * TILE };
    }));
    // Depuracion: ?debug&col=190 coloca a Mario (y la camara) en esa columna para probar zonas lejanas del nivel.
    const col = this.debug ? Number(new URLSearchParams(location.search).get('col')) : 0;
    if (col > 0) this.start.x = col * TILE + TILE / 2;
    this.respawn();
    this.marioSprite = new MarioSprite(this, this.atlas, this.mario);

    this.hud = this.add.text(8, 8, '', { fontFamily: 'monospace', fontSize: '14px', color: '#fff', backgroundColor: '#000a' })
      .setScrollFactor(0).setDepth(20);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,SPACE,SHIFT,Z,F,W,DOWN,G,H,K,N,T,OPEN_BRACKET,CLOSED_BRACKET') as Record<string, Phaser.Input.Keyboard.Key>;
    this.applySettings();
    this.cameras.main.setBounds(0, 0, this.area.cols * TILE, VIEW_H);
    this.useSkin(0);
  }

  /** Color de cielo provisional segun el grupo de tema (los fondos reales `bg_*` llegan en 2C.4). */
  private applySky(): void {
    const n = this.group.name;
    const dark = /UNDERGROUND|CASTLE|NIGHT|BLACK|CAVE|DARK/.test(n);
    this.cameras.main.setBackgroundColor(dark ? 0x000000 : 0x5c94fc);
  }

  /** Selecciona un skin: carga sus hojas si hace falta, elige el tema del nivel segun el juego del skin y recolorea. */
  private useSkin(n: number): void {
    if (this.loadingSkin) return;
    const go = (): void => {
      this.skin = n; this.loadingSkin = false;
      this.atlas.swapSheet('mario', `src:mario${n}`);
      this.groupsOfSkin = themeGroupsOfSkin(n);
      const g = themeFor(n, this.levelFullId, this.area.type);
      this.groupIdx = Math.max(0, this.groupsOfSkin.findIndex((x) => x.name === g?.name));
      this.applyGroup(g ?? this.groupsOfSkin[0] ?? { name: '?', theme: 1, set: 1 });
    };
    if (this.loadSkinFiles(n)) {
      this.loadingSkin = true;
      this.load.once('complete', go);
      this.load.once('loaderror', () => { this.loadingSkin = false; });
      this.load.start();
    } else go();
  }

  private groupsOfSkin: ThemeGroup[] = [];

  private paletteOf(skin: number): PaletteSheet {
    let p = this.pal.get(skin);
    if (p) return p;
    const img = this.textures.get(`src:pal${skin}`).getSourceImage() as HTMLImageElement;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    p = new PaletteSheet((x, y) => {
      if (x < 0 || y < 0 || x >= c.width || y >= c.height) return 0;
      const i = (y * c.width + x) * 4, a = d[i + 3]!;
      return a === 0 ? 0 : ((a << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0;
    }, c.width, c.height);
    this.pal.set(skin, p);
    return p;
  }

  /** Aplica un grupo de tema (bloque de tema + set de color) recoloreando las hojas de tema y de mapa. */
  private applyGroup(g: ThemeGroup): void {
    this.group = g;
    const pal = this.paletteOf(this.skin);
    const sh = themeShift(g.theme); // px a 2x del bloque del tema respecto al bloque 1
    for (const kind of ['theme', 'map'] as const) {
      const src = this.textures.get(`src:${kind}${this.skin}`).getSourceImage() as HTMLImageElement;
      const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
      const ctx = c.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(src, 0, 0);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      recolorSheet(img, pal, kind, g.set, g.theme, sh.dx / 2, sh.dy / 2);
      ctx.putImageData(img, 0, 0);
      this.atlas.swapSheetSource(kind, c);
    }
    this.atlas.setShift('theme', sh.dx, sh.dy);
    this.applySky();
    this.rebuildView();
  }

  private cycleGroup(): void {
    if (!this.groupsOfSkin.length) return;
    this.groupIdx = (this.groupIdx + 1) % this.groupsOfSkin.length;
    this.applyGroup(this.groupsOfSkin[this.groupIdx]!);
  }

  private rebuildView(): void {
    this.view.destroy();
    this.view = new LevelView(this, this.atlas, this.area);
    this.marioSprite.refresh();
  }

  private respawn(): void {
    this.mario.reset(this.start.x, this.start.y);
    this.cameraX = Math.max(0, Math.min(this.start.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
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
      run: k.SHIFT!.isDown || k.Z!.isDown, jump: k.SPACE!.isDown || k.UP!.isDown, down: k.DOWN!.isDown,
    };
    // Teclas de depuracion (solo en desarrollo o con ?debug): G crecer, H recibir golpe, K morir
    if (this.debug) {
      const JD = Phaser.Input.Keyboard.JustDown;
      if (JD(k.G!)) this.mario.grow();
      if (JD(k.H!)) this.mario.hit();
      if (JD(k.K!)) this.mario.die();
      if (JD(k.N!)) this.useSkin((this.skin + 1) % Math.min(NUM_SKINS, 16));
      if (JD(k.T!)) this.cycleGroup();
    }
    // La pared sigue al borde izquierdo de la camara (que solo avanza hacia la derecha).
    this.mario.wallX = this.settings.leftWall ? this.cameraX : null;
    this.loop.advance(delta, (dt) => {
      this.mario.step(dt, inp);
      if (this.mario.crushed) this.mario.die();
      else if (this.mario.alive && this.mario.y > (this.area.rows + 2) * TILE) this.mario.die(true);
      if (this.mario.needsRespawn) this.respawn();
      this.marioSprite.update(dt);
    });

    const m = this.mario;
    // Una transicion (crecer/encoger) congela el mundo: las animaciones de nivel se detienen.
    if (!m.freezesWorld) this.worldTime += delta;
    this.view.update(this.worldTime);
    // Como en el original, la camara solo avanza hacia la derecha.
    this.cameraX = Math.max(this.cameraX, Math.min(m.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
    this.cameras.main.scrollX = Math.max(0, this.cameraX);
    this.hud.setText(
      `fps max ${this.settings.fps} ([ ])  frameskip ${this.settings.frameskip ? 'ON' : 'OFF'} (F)\n` +
      `pared izq. ${this.settings.leftWall ? 'ON' : 'OFF'} (W)  ${m.power} ${m.phase} skin ${this.skin} (${gameOfSkin(this.skin).replace('Game', '')}) ${this.group.name} (${this.group.theme},${this.group.set})  vx ${m.vx.toFixed(0)}\n` +
      '← → mover · ↓ agacharse · Shift/Z correr · Espacio/↑ saltar' + (this.debug ? '\nDEBUG: G crecer · H golpe · K morir · N skin · T tema' : ''),
    );

  }
}
