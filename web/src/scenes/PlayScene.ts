import Phaser from 'phaser';
import { parseLevel, type Area } from '../core/levelParser.ts';
import { TILE } from '../core/tiles.ts';
import { FixedStep } from '../core/fixedStep.ts';
import { FPS_OPTIONS, loadSettings, saveSettings } from '../core/settings.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { MarioSprite } from '../graphics/marioSprite.ts';
import { Atlas, type AtlasData } from '../graphics/atlas.ts';
import { LevelView } from '../graphics/levelView.ts';
import { themeForAreaType, themeShift } from '../graphics/themes.ts';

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
  private themeNo = 1;
  private loadingSkin = false;

  constructor() { super('play'); }

  preload(): void {
    this.load.text('lvl', 'assets/level/Smb.xml');
    this.load.json('atlas', 'assets/atlas.json');
    // Skin 0 (SMB clasico). Las demas skins/paletas llegan con la Fase 2C.
    this.load.image('src:theme0', 'assets/images/BmdInfo_theme_000.png');
    this.load.image('src:map0', 'assets/images/BmdInfo_Map000.png');
    this.load.image('src:mario0', 'assets/images/BmdInfo_Mario000.png');
    this.load.image('src:enemy', 'assets/images/BmdInfo_Enemy000.png');
  }

  create(): void {
    const level = parseLevel(this.cache.text.get('lvl') as string, '1-1');
    this.area = level.areas.get(level.mainArea)!;
    this.atlas = new Atlas(this, this.cache.json.get('atlas') as AtlasData,
      { theme: 'src:theme0', map: 'src:map0', mario: 'src:mario0', enemy: 'src:enemy' },
      { theme: themeShift(themeForAreaType(this.area.type)) });
    this.themeNo = themeForAreaType(this.area.type);
    this.view = new LevelView(this, this.atlas, this.area);
    this.applySky();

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
    this.skin = 0;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,SPACE,SHIFT,Z,F,W,DOWN,G,H,K,N,T,OPEN_BRACKET,CLOSED_BRACKET') as Record<string, Phaser.Input.Keyboard.Key>;
    this.applySettings();
    this.cameras.main.setBounds(0, 0, this.area.cols * TILE, VIEW_H);
    this.applySky();
  }

  /** Color de cielo segun el tema (normal azul; subterraneo/castillo/agua oscuros). */
  private applySky(): void {
    const dark = this.themeNo === 3 || this.themeNo === 5;
    this.cameras.main.setBackgroundColor(dark ? 0x000000 : this.themeNo === 4 ? 0x2038ec : 0x5c94fc);
  }

  /** Cambia de skin (hojas Mario/Map/theme con otro estilo; mismo atlas). Carga bajo demanda. */
  private changeSkin(n: number): void {
    if (this.loadingSkin) return;
    const pad = String(n).padStart(3, '0');
    const files: [string, string][] = [
      [`src:theme${n}`, `assets/images/BmdInfo_theme_${pad}.png`],
      [`src:map${n}`, `assets/images/BmdInfo_Map${pad}.png`],
      [`src:mario${n}`, `assets/images/BmdInfo_Mario${pad}.png`],
    ];
    const todo = files.filter(([k]) => !this.textures.exists(k));
    const apply = (): void => {
      this.atlas.swapSheet('theme', `src:theme${n}`);
      this.atlas.swapSheet('map', `src:map${n}`);
      this.atlas.swapSheet('mario', `src:mario${n}`);
      this.skin = n; this.loadingSkin = false;
      this.rebuildView();
    };
    if (!todo.length) { apply(); return; }
    this.loadingSkin = true;
    for (const [k, f] of todo) this.load.image(k, f);
    this.load.once('complete', apply);
    this.load.once('loaderror', () => { this.loadingSkin = false; });
    this.load.start();
  }

  /** Numero de bloques de tema que caben en la hoja actual. */
  private themeCount(): number {
    const h = (this.textures.get(`src:theme${this.skin}`).getSourceImage() as HTMLImageElement).height;
    return [1, 245, 483, 721].filter((y) => y + 237 <= h + 7).length * 4;
  }

  private cycleTheme(): void {
    this.themeNo = (this.themeNo % this.themeCount()) + 1;
    const sh = themeShift(this.themeNo);
    this.atlas.setShift('theme', sh.dx, sh.dy);
    this.applySky();
    this.rebuildView();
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
      if (JD(k.N!)) this.changeSkin((this.skin + 1) % 16);
      if (JD(k.T!)) this.cycleTheme();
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
      `pared izq. ${this.settings.leftWall ? 'ON' : 'OFF'} (W)  ${m.power} ${m.phase} skin ${this.skin} tema ${this.themeNo - 1}  vx ${m.vx.toFixed(0)}\n` +
      '← → mover · ↓ agacharse · Shift/Z correr · Espacio/↑ saltar' + (this.debug ? '\nDEBUG: G crecer · H golpe · K morir · N skin · T tema' : ''),
    );

  }
}
