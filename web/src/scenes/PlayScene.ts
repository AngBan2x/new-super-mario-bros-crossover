import { titleChoices } from '../core/newGameMenu.ts';
import { TitleScreen } from '../core/titleScreen.ts';
import { TitleDemo } from '../core/titleDemo.ts';
import { TitleOverlay } from '../graphics/titleOverlay.ts';
import { featherVisible } from '../graphics/featherFrames.ts';
import { COIN_KEY_BY_SKIN, SKY_COLOR_BY_SKIN, blockSkyColor, clearExteriorSky, coinRects, skyRects } from '../graphics/skySheet.ts';
import { BossCamera } from '../core/camera.ts';
import { Bowser } from '../core/bowser.ts';
import { backgroundLayers, FG_DEPTH } from '../graphics/backgrounds.ts';
import { BackgroundView, textureKey } from '../graphics/backgroundView.ts';
import Phaser from 'phaser';
import type { PickupKind } from '../core/pickups.ts';
import { parseLevel, levelIds, type Area } from '../core/levelParser.ts';
import { BlackScreen, type BlackScreenKind } from '../core/blackScreen.ts';
import { Game, THANKS_LINE_DELAY } from '../core/game.ts';
import type { GameState } from '../core/gameState.ts';
import type { World } from '../core/world.ts';
import { ActorsView } from '../graphics/actorsView.ts';
import { PauseMenu } from './pauseMenu.ts';
import { pauseMusic, updateMusic } from '../audio/music.ts';
import { updateSfx } from '../audio/sfx.ts';
import { DEL, timerPeriod, cycleFrame, tickAt } from '../core/animTiming.ts';
import { glyphAdvance } from '../core/scoreFont.ts';
import { ContinueScreen, continueLevel } from '../core/continueScreen.ts';
import { musicFor } from '../core/music.ts';
import { t, setLanguage } from '../i18n/index.ts';
import { BitmapText, FontSet, TEXT_TYPE, type TextStyle } from '../graphics/bitmapText.ts';
import { Hud } from '../graphics/hud.ts';
import { playerName, princessName, levelLabel, selectableLevels } from '../core/names.ts';
import { TILE } from '../core/tiles.ts';
import { FixedStep } from '../core/fixedStep.ts';
import { FPS_OPTIONS, DIFFICULTIES, PACKS, loadSettings, saveSettings } from '../core/settings.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { MarioSprite } from '../graphics/marioSprite.ts';
import { Atlas, SHEET_IDS, type AtlasData } from '../graphics/atlas.ts';
import { LevelView } from '../graphics/levelView.ts';
import { themeShift } from '../graphics/themes.ts';
import { PaletteSheet, frameDelay, THEME_TYPE, replacementsFor } from '../core/paletteSheet.ts';
import { decodePng, type RawImage } from '../core/png.ts';
import { recolorSheet, recolorEnemySheet, recolorMario, MARIO_PORTRAIT_RECTS, recolorMarioFlash, marioFlashRows, MARIO_PAL_COL, MARIO_STAR_ITEM, MARIO_FLASH_ITEM, SCORE_DIGITS, recolorScoreDigits } from '../graphics/recolor.ts';
import { debugStart } from '../core/debugStart.ts';
import { skinFiles } from '../graphics/skinSheets.ts';
import { gameOfSkin, themeFor, themeGroupsOfSkin, NUM_SKINS, type ThemeGroup } from '../core/themes.ts';

export const VIEW_W = 512, VIEW_H = 480;

/** Fase 1: nivel 1-1 con rectangulos de color como placeholder (los sprites llegan en la Fase 2). */
/** Debug key P: pickups dropped next to Mario, in this order. */
const DEBUG_PICKUPS: PickupKind[] = ['mushroom', 'fireFlower', 'star', 'oneUp', 'poison', 'clock', 'atom', 'bee', 'hammer', 'wing', 'rabbit'];

/** ScreenManager.CASTLE_TXT_WIDTH. */
const CASTLE_TEXT_WIDTH = 360;

export class PlayScene extends Phaser.Scene {
  private area!: Area;
  private play!: Game;
  private world!: World;
  private mario!: Mario;
  private actorsView!: ActorsView;
  private marioSprite!: MarioSprite;
  private worldTime = 0;
  private debug = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');
  private hud!: Phaser.GameObjects.Text;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private loop = new FixedStep();
  private settings = loadSettings();
  private start = { x: 0, y: 0 };
  private cameraX = 0;
  private bossCam = new BossCamera();
  private bgView?: BackgroundView;
  private fgView?: BackgroundView;
  private haze = false;
  private bgSig = '';
  private showBounds = false;
  private showInput = true;
  private inputGfx?: Phaser.GameObjects.Graphics;
  private inputLabels: Phaser.GameObjects.Text[] = [];
  private atlas!: Atlas;
  private view!: LevelView;
  private skin = 0;
  private group: ThemeGroup = { name: '?', theme: 1, set: 1 };
  private groupIdx = 0;
  private levelFullId = '1-1a';
  private levelId = '1-1';
  private carry?: { state: GameState; power: 'small' | 'big'; fire: boolean };
  private completeHandled = false;
  /** Game over screen: while it is up the simulation is stopped, until the player answers "continue?". */
  private over?: ContinueScreen;
  private overObjs: { destroy(): void }[] = [];
  private overShown = '';
  private selector?: Phaser.GameObjects.Image;
  /** "WORLD x-y" with the lives, or "TIME UP": like the game over screen, it stops the simulation. */
  private screen?: BlackScreen;
  private screenObjs: { destroy(): void }[] = [];
  private screenShown = false;
  /** Title screen: its state, the demo that walks Mario and what is drawn over the level. */
  private title?: TitleScreen;
  private demo?: TitleDemo;
  private titleOverlay?: TitleOverlay;
  /** Seconds the title banner has scrolled; it carries on when the demo starts over. */
  private tickerTime = 0;
  /** Level collection loaded (`?pack=` when debugging). */
  private pack = 'Smb';
  private pal = new Map<number, PaletteSheet>();
  /** PNG decodificados sin canvas (clave `src:...`). Ver core/png.ts. */
  private raws = new Map<string, RawImage>();

  private async raw(key: string): Promise<RawImage> {
    let r = this.raws.get(key);
    if (!r) { r = await decodePng(this.cache.binary.get(`bin:${key}`) as ArrayBuffer); this.raws.set(key, r); }
    return r;
  }

  private loadingSkin = false;
  private debugPickup = -1;
  private skinCursor = 0;

  constructor() { super('play'); }

  /** Scene data: `{ level, carry }` when moving on to the next level; `?debug&level=2-1` picks a level for testing. */
  init(data?: { level?: string; title?: TitleScreen | true; carry?: { state: GameState; power: 'small' | 'big'; fire: boolean } }): void {
    const q = this.debug ? new URLSearchParams(location.search).get('level') : null;
    this.levelId = data?.level ?? q ?? '1-1';
    // The game opens on the title screen, unless a debug URL asks for a level.
    const params = new URLSearchParams(location.search);
    const direct = this.debug && ['level', 'col', 'pack'].some((p) => params.has(p));
    const title = data?.title ?? (!data?.level && !direct ? true : undefined);
    if (title) this.levelId = '1-1';
    this.title = title === true ? new TitleScreen(this.settings) : title;
    if (!title) this.tickerTime = 0;
    this.demo = undefined; this.titleOverlay = undefined;
    this.carry = data?.carry;
    this.completeHandled = false; this.thanksTxt = []; this.over = undefined; this.overObjs = []; this.overShown = ''; this.selector = undefined; this.screen = undefined; this.screenObjs = []; this.screenShown = false;
    // A restarted scene keeps this instance: drop display objects of the previous run (they are destroyed with it).
    this.bgView = undefined; this.fgView = undefined; this.haze = false; this.bgSig = ''; this.inputGfx = undefined; this.inputLabels = []; this.outline = undefined; this.bannerTxt = undefined; this.loadingSkin = false;
  }

  preload(): void {
    // The map set of the new game; the title level is always SMB's. Debug URLs: `?pack=`, or SMB when only a level is asked for.
    const params = new URLSearchParams(location.search);
    const asked = this.debug ? PACKS.find((p) => p === params.get('pack')) : undefined;
    const direct = this.debug && (params.has('level') || params.has('col'));
    this.pack = this.title ? titleChoices(this.settings).pack : asked ?? (direct ? 'Smb' : this.settings.pack);
    this.load.text(`lvl:${this.pack}`, `assets/level/${this.pack}.xml`);
    this.load.json('atlas', 'assets/atlas.json');
    this.load.binary('bin:src:mpal', 'assets/images/BmdInfo_mario_palette.png'); // Mario's power-up palettes (one row per skin)
    this.loadSkinFiles(0);
  }

  private loadSkinFiles(n: number): boolean {
    const todo = skinFiles(n).filter(([k]) => !this.textures.exists(k));
    for (const [k, f] of todo) { this.load.image(k, f); this.load.binary(`bin:${k}`, f); }
    return todo.length > 0;
  }

  create(): void {
    setLanguage(this.settings.lang);
    const level = parseLevel(this.cache.text.get(`lvl:${this.pack}`) as string, this.levelId, { difficulty: this.choices.difficulty });
    this.area = level.areas.get(level.mainArea)!;
    this.levelFullId = `${this.levelId}${this.area.id}`;
    this.atlas = new Atlas(this, this.cache.json.get('atlas') as AtlasData,
      { theme: 'src:theme0', map: 'src:map0', mario: 'src:mario0', enemy: 'src:enemy0', interface: 'src:iface0' });
    this.play = new Game(this.area, { time: level.time, state: this.carry?.state, difficulty: this.choices.difficulty, rules: this.choices.rules, levelId: level.id, lockedCp: level.lockedCp, areas: level.areas, mainArea: level.mainArea, hwArea: level.hwArea });
    this.world = this.play.world;
    this.mario = this.play.mario;
    this.play.onAreaChange = () => this.syncArea();
    this.play.onTeleport = () => { this.bossCam.reset(); this.cameraX = Math.max(0, Math.min(this.mario.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W)); };
    this.view = new LevelView(this, this.atlas, this.area, this.world);
    this.actorsView = new ActorsView(this, this.atlas);
    this.fxSkin = -1;
    this.start = { ...this.play.start };
    // Depuracion: ?debug&col=190 coloca a Mario (y la camara) en esa columna para probar zonas lejanas del nivel.
    const col = this.debug ? Number(new URLSearchParams(location.search).get('col')) : 0;
    if (col > 0) this.start = debugStart(this.play.world, col) ?? { ...this.start, x: col * TILE + TILE / 2 };
    this.play.start = { ...this.start };
    this.mario.reset(this.start.x, this.start.y);
    if (this.carry) { this.mario.power = this.carry.power; this.mario.fire = this.carry.fire; }
    this.respawn();
    this.marioSprite = new MarioSprite(this, this.atlas, this.mario);
    if (this.title) this.demo = new TitleDemo(this.play);

    this.fonts = new FontSet(this);
    this.gameHud = new Hud(this, this.fonts, this.atlas, VIEW_W);
    this.hud = this.add.text(8, 74, '', { fontFamily: 'monospace', fontSize: '12px', color: '#fff', backgroundColor: '#000a', wordWrap: { width: VIEW_W - 16, useAdvancedWrap: true } })
      .setScrollFactor(0).setDepth(20);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,SPACE,SHIFT,Z,X,F,W,DOWN,G,H,K,N,T,OPEN_BRACKET,CLOSED_BRACKET,V,I,U,D,O') as Record<string, Phaser.Input.Keyboard.Key>;
    this.pauseMenu = new PauseMenu(this, VIEW_W, VIEW_H, this.levelList(), {
      resume: () => { this.lastNow = performance.now(); },
      restart: () => this.scene.restart({ level: this.levelId }),
      select: (id) => this.scene.restart({ level: id }),
      blocked: () => this.over !== undefined || this.screen !== undefined || this.title !== undefined,
      isOn: (what) => this.settings[what],
      toggle: (what) => { this.settings[what] = !this.settings[what]; saveSettings(this.settings); },
      nextLanguage: () => { this.settings.lang = this.settings.lang === 'en' ? 'es' : 'en'; setLanguage(this.settings.lang); saveSettings(this.settings); this.rebuildView(); }, // the warp zone text is part of the level view
    }, this.fonts);
    const onKey = (e: KeyboardEvent): void => { this.onContinueKey(e); this.onTitleKey(e); };
    kb.on('keydown', onKey);
    const onClick = (): void => { if (this.title && !this.title.menuOpen) this.title.press('confirm'); };
    this.input.on('pointerdown', onClick);
    this.events.once('shutdown', () => { kb.off('keydown', onKey); this.input.off('pointerdown', onClick); });
    if (this.title) this.titleOverlay = new TitleOverlay(this, this.atlas, this.fonts, VIEW_W, VIEW_H);
    this.applySettings();
    this.cameras.main.setBounds(0, 0, this.area.cols * TILE, VIEW_H);
    this.useSkin(this.skin);
    if (!this.title) this.showScreen('preLevel'); // every level starts with it, as ScreenManager.createLevel does for a new level
    // Depuracion/pruebas automaticas: estado legible desde la consola o Playwright.
    if (this.debug) Object.defineProperty(window, '__smbc', { configurable: true, get: () => ({ x: this.mario.x, y: this.mario.y, vx: this.mario.vx, world: this.worldTime, sim: this.simTime, atlas: this.atlas, group: this.group?.name, skin: this.skin, loadingSkin: this.loadingSkin, cam: this.cameraX, power: this.mario.power, phase: this.mario.phase, w: this.world, state: this.play.state, game: this.play, missing: [...this.view.missing] }) });
  }

  /** Color de cielo provisional segun el grupo de tema (los fondos reales `bg_*` llegan en 2C.4). */
  private applySky(): void {
    const n = this.group.name;
    const dark = /UNDERGROUND|CASTLE|NIGHT|BLACK|CAVE|DARK/.test(n);
    this.cameras.main.setBackgroundColor(dark ? 0x000000 : 0x5c94fc);
  }

  /** Selecciona un skin: carga sus hojas si hace falta, elige el tema del nivel segun el juego del skin y recolorea. */
  /** Interface sheet of the skin (menu cursor, score digits): recolored with its palette, digit spacing measured. */
  private applyInterface(n: number): void {
    const src = this.raws.get(`src:iface${n}`)!;
    const img = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
    const rows = this.paletteOf(n);
    const from = rows.box(5, 0, 0, THEME_TYPE.INTERFACE), to = rows.box(5, 1, 1, THEME_TYPE.INTERFACE);
    const pairs = from && to ? replacementsFor([from, to]) : null;
    if (pairs) recolorScoreDigits(img, pairs);
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.atlas.swapSheetSource('interface', c, { width: img.width, height: img.height, data: img.data });
    // FontChar.calcPos measures the main color; SMB3 SNES (4) and Blaster Master (6) add the second one.
    const colors = (to ?? []).slice(1, n === 4 || n === 6 ? 3 : 2);
    this.fonts.setSkin(n, src, rows);
    this.gameHud.setSkin(n, c);
    this.portraitKey = '';
    this.atlas.scoreAdvance = [...Array(10).keys()].map((d) => glyphAdvance(img, SCORE_DIGITS.x + d * SCORE_DIGITS.pitch, SCORE_DIGITS.y, SCORE_DIGITS.cellW, SCORE_DIGITS.h, colors));
  }

  private useSkin(n: number): void {
    if (this.loadingSkin) return;
    const go = async (): Promise<void> => {
      try { await go0(); } catch (e) { this.loadingSkin = false; console.warn(`[smbc] skin ${n} could not be loaded (missing sheets?)`, e); } // never leave the selector locked
    };
    const go0 = async (): Promise<void> => {
      // Se decodifican las hojas del skin antes de usarlas (todo el recoloreado trabaja sobre estos pixeles exactos).
      await Promise.all(skinFiles(n).map(([k]) => this.raw(k)));
      await this.raw('src:mpal');
      this.skin = n; this.loadingSkin = false;
      this.atlas.swapSheet('mario', `src:mario${n}`, this.raws.get(`src:mario${n}`));
      this.applyInterface(n);
      this.marioPalKey = 'normal'; this.marioFlashCache.clear(); this.applyMarioPalette();
      this.groupsOfSkin = themeGroupsOfSkin(n);
      const g = themeFor(n, this.levelFullId, this.area.type);
      this.groupIdx = Math.max(0, this.groupsOfSkin.findIndex((x) => x.name === g?.name));
      this.applyGroup(g ?? this.groupsOfSkin[0] ?? { name: '?', theme: 1, set: 1 });
    };
    if (this.loadSkinFiles(n)) {
      this.loadingSkin = true;
      this.load.once('complete', () => { void go(); });
      this.load.once('loaderror', (f: { key: string }) => { console.warn(`[smbc] skin ${n}: missing file ${f.key}`); });
      this.load.start();
    } else void go();
  }

  /** Palette key currently applied to Mario's sheet: 'normal', 'fire' or `f<step>` (power-up flash). */
  private marioPalKey = 'normal';
  private marioPal?: PaletteSheet;
  private marioFlashCache = new Map<string, { c: HTMLCanvasElement; data: { width: number; height: number; data: Uint8ClampedArray } }>();

  private characterPalette(): PaletteSheet | undefined {
    const pr = this.raws.get('src:mpal');
    if (!pr) return undefined;
    return this.marioPal ??= new PaletteSheet((x, y) => {
      if (x < 0 || y < 0 || x >= pr.width || y >= pr.height) return 0;
      const i = (y * pr.width + x) * 4, a = pr.data[i + 3]!;
      return a === 0 ? 0 : ((a << 24) | (pr.data[i]! << 16) | (pr.data[i + 1]! << 8) | pr.data[i + 2]!) >>> 0;
    }, pr.width, pr.height, 1); // character sheet: one theme type per column
  }

  /** Key of the palette Mario should use now (fire flower = column 3 of the character palette; power-up flash cycles item 2). */
  private wantedMarioPalKey(): string {
    const step = this.mario.flashStep;
    const pal = this.characterPalette();
    if (step >= 0 && pal) {
      const star = this.mario.flashPalette === 'star';
      const n = marioFlashRows(pal, this.skin, star ? MARIO_STAR_ITEM : MARIO_FLASH_ITEM).length;
      if (n > 0) return `${star ? 's' : 'f'}${step % n}`;
    }
    return this.mario.fire && step < 0 ? 'fire' : 'normal';
  }

  private fxSkin = -1;
  /** Mario's projectiles use the fire column of the character palette, whatever Mario himself is flashing. */
  private applyProjectilePalette(raw: RawImage, pal: PaletteSheet | undefined): void {
    if (this.fxSkin === this.skin) return;
    const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    if (pal) recolorMario(img, pal, this.skin, MARIO_PAL_COL.fire);
    const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.atlas.setFxSheet(c); this.fxSkin = this.skin;
  }

  /** Recolors Mario's sheet to match his power. */
  private applyMarioPalette(): void {
    const key = this.wantedMarioPalKey();
    this.marioPalKey = key;
    const raw = this.raws.get(`src:mario${this.skin}`), pr = this.raws.get('src:mpal');
    if (!raw || !pr) return;
    const pal = this.characterPalette();
    this.applyProjectilePalette(raw, pal);
    // Normal power is the sheet recoloured to the 'normal' column too (MarioBase.setPowerState); it differs from the raw sheet in skins 12 and 15.
    if (!pal) { if (key === 'normal') { this.atlas.swapSheet('mario', `src:mario${this.skin}`, raw); this.marioSprite?.refresh(); } return; }
    const cacheKey = `${this.skin}|${key}`;
    let hit = this.marioFlashCache.get(cacheKey);
    if (!hit) {
      const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
      const ok = key === 'fire' ? recolorMario(img, pal, this.skin, MARIO_PAL_COL.fire) : key === 'normal' ? recolorMario(img, pal, this.skin, MARIO_PAL_COL.normal) : recolorMarioFlash(img, pal, this.skin, Number(key.slice(1)), key[0] === 's' ? MARIO_STAR_ITEM : MARIO_FLASH_ITEM);
      if (!ok) return;
      const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
      c.getContext('2d')!.putImageData(img, 0, 0);
      hit = { c, data: { width: img.width, height: img.height, data: img.data } };
      this.marioFlashCache.set(cacheKey, hit);
    }
    this.atlas.swapSheetSource('mario', hit.c, hit.data);
    this.marioSprite?.refresh();
  }

  private groupsOfSkin: ThemeGroup[] = [];
  /** Segundos simulados (depuracion: debe avanzar 1 s por segundo real). */
  private simTime = 0;

  private paletteOf(skin: number): PaletteSheet {
    let p = this.pal.get(skin);
    if (p) return p;
    const img = this.raws.get(`src:pal${skin}`)!;
    const d = img.data, W = img.width, H = img.height;
    p = new PaletteSheet((x, y) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return 0;
      const i = (y * W + x) * 4, a = d[i + 3]!;
      return a === 0 ? 0 : ((a << 24) | (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!) >>> 0;
    }, W, H);
    this.pal.set(skin, p);
    return p;
  }

  /** Aplica un grupo de tema (bloque de tema + set de color) recoloreando las hojas de tema y de mapa. */
  private applyGroup(g: ThemeGroup): void {
    this.group = g;
    const pal = this.paletteOf(this.skin);
    const sh = themeShift(g.theme); // px a 2x del bloque del tema respecto al bloque 1
    for (const kind of ['theme', 'map'] as const) {
      const raw = this.raws.get(`src:${kind}${this.skin}`)!;
      const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
      const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
      const sky = SKY_COLOR_BY_SKIN[this.skin];
      const blockSky = kind === 'theme' ? blockSkyColor(this.skin, g.theme) : sky;
      if (blockSky !== undefined) { // transparent sprite corners (before the recolor, while the sky still has the sheet's own colour)
        const ox = kind === 'theme' ? sh.dx / 2 : 0, oy = kind === 'theme' ? sh.dy / 2 : 0;
        const rects = skyRects((this.cache.json.get('atlas') as AtlasData).clips, SHEET_IDS[kind]);
        clearExteriorSky(img, rects.map((r) => ({ ...r, x: r.x + ox, y: r.y + oy })), blockSky);
      }
      const coinKey = COIN_KEY_BY_SKIN[this.skin];
      if (kind === 'map' && coinKey !== undefined) clearExteriorSky(img, coinRects((this.cache.json.get('atlas') as AtlasData).clips, SHEET_IDS.map), coinKey);
      recolorSheet(img, pal, kind, g.set, g.theme, sh.dx / 2, sh.dy / 2);
      c.getContext('2d')!.putImageData(img, 0, 0);
      this.atlas.swapSheetSource(kind, c, { width: img.width, height: img.height, data: img.data });
    }
    this.applyEnemyPalette(g);
    this.atlas.setShift('theme', sh.dx, sh.dy);
    this.applySky();
    this.applyBackgrounds();
    this.rebuildView();
  }

  /** Draws the skin's own enemy sheet, recolored with its palette for this level's theme (GraphicsManager.recolorItems, TYPE_ENEMY). */
  private applyEnemyPalette(g: ThemeGroup): void {
    const raw = this.raws.get(`src:enemy${this.skin}`); if (!raw) return;
    const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    recolorEnemySheet(img, this.paletteOf(this.skin), g.set, g.theme);
    const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.atlas.swapSheetSource('enemy', c, { width: img.width, height: img.height, data: img.data });
  }

  /** Level backgrounds of the current skin / theme / set (parallax and animated layers in water areas only); images load on demand. */
  private applyBackgrounds(): void {
    const water = this.world.area.type === 'water' ? this.cache.json.get('atlas') as AtlasData : undefined;
    const layers = (['bg', 'fg'] as const).flatMap((k) => backgroundLayers(this.skin, this.group.theme, this.group.set, k, water));
    const sig = `${this.skin}|${this.area.cols}|` + layers.map((l) => l.file).join();
    if (sig === this.bgSig) return;
    this.bgSig = sig;
    const missing = layers.filter((l) => !this.textures.exists(textureKey(l.file)));
    const build = (): void => {
      if (this.bgSig !== sig) return; // another theme was applied while loading
      this.bgView?.destroy();
      this.bgView = new BackgroundView(this, layers.filter((l) => l.kind === 'bg'), this.area.cols * TILE);
      this.fgView?.destroy();
      this.fgView = new BackgroundView(this, layers.filter((l) => l.kind === 'fg'), this.area.cols * TILE, FG_DEPTH);
      this.haze = layers.some((l) => l.haze);
      this.view.setHaze(this.haze);
    };
    if (!missing.length) { build(); return; }
    for (const l of new Set(missing.map((m) => m.file))) this.load.image(textureKey(l), `assets/images/${l}.png`);
    this.load.once('complete', build);
    this.load.start();
  }

  private cycleGroup(): void {
    if (!this.groupsOfSkin.length) return;
    this.groupIdx = (this.groupIdx + 1) % this.groupsOfSkin.length;
    this.applyGroup(this.groupsOfSkin[this.groupIdx]!);
  }

  private rebuildView(): void {
    this.view.destroy();
    this.actorsView?.destroy(); // composite sprites (platforms) die with the recolored sheets; views are recreated on the next sync
    const pal = this.paletteOf(this.skin);
    // ItemBlock=55, Coin=57, Brick=51 (MapInfo.as): ticks extra del primer frame segun la hoja de paletas del skin.
    this.view = new LevelView(this, this.atlas, this.area, this.world, { itemBlock: frameDelay(pal, 55), coin: frameDelay(pal, 57), brick: frameDelay(pal, 51) }, this.skin, this.fonts);
    this.view.setHaze(this.haze);
    this.marioSprite.skin = this.skin;
    this.marioSprite.refresh();
  }

  /** Depuracion: cuenta de muertes y causa de la ultima, para aclarar reapariciones raras. */
  private deaths = 0;
  private lastDeath = '';
  private outline?: Phaser.GameObjects.Graphics;

  /** Pantalla de entradas (debug, tecla I): botones que la simulacion ve ahora mismo, abajo a la izquierda. */
  private drawInputs(): void {
    const k = this.keys;
    // Arrows as an inverted T on the left, the two action buttons beside it: [label, column, row, width, pressed].
    const btns: [string, number, number, number, boolean][] = [
      ['\u2191', 1, 0, 1, k.UP!.isDown],
      ['\u2190', 0, 1, 1, k.LEFT!.isDown], ['\u2193', 1, 1, 1, k.DOWN!.isDown], ['\u2192', 2, 1, 1, k.RIGHT!.isDown],
      [t('input.jump'), 3, 1, 2, k.Z!.isDown || k.SPACE!.isDown], [t('input.run'), 5, 1, 2, k.X!.isDown || k.SHIFT!.isDown],
    ];
    const S = 26, G = 2, X0 = 8, Y0 = VIEW_H - 2 * (S + G) - 8;
    this.inputGfx ??= this.add.graphics().setScrollFactor(0).setDepth(21);
    const g = this.inputGfx.clear();
    if (!this.inputLabels.length) {
      for (const b of btns) this.inputLabels.push(this.add.text(0, 0, b[0], { fontFamily: 'monospace', fontSize: '10px', color: '#fff' }).setScrollFactor(0).setDepth(22).setOrigin(0.5));
    }
    btns.forEach(([label, cx, cy, w, on], i) => {
      const x = X0 + cx * (S + G), y = Y0 + cy * (S + G), ww = w * S + (w - 1) * G;
      g.fillStyle(on ? 0x39d353 : 0x101820, on ? 0.95 : 0.7).fillRect(x, y, ww, S).lineStyle(1, 0xffffff, 0.6).strokeRect(x + 0.5, y + 0.5, ww - 1, S - 1);
      this.inputLabels[i]!.setText(label).setPosition(x + ww / 2, y + S / 2).setVisible(true).setColor(on ? '#000' : '#fff');
    });
  }

  private fonts!: FontSet;
  private gameHud!: Hud;
  private thanksTxt: BitmapText[] = [];
  private bannerTxt?: BitmapText;
  private bannerUntil = 0;
  /** Debug block (controls, state) is shown or hidden with U; the simple HUD is always visible. */
  private showDebugHud = this.debug;

  private portraitKey = '';
  /** The HUD face follows Mario's power colors (not the star or power-up flashes). */
  private updatePortrait(): void {
    const key = `${this.skin}|${this.mario.fire ? 'fire' : 'normal'}`;
    const raw = this.raws.get(`src:mario${this.skin}`);
    if (key === this.portraitKey || !raw) return;
    const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    const pal = this.characterPalette();
    if (pal) recolorMario(img, pal, this.skin, this.mario.fire ? MARIO_PAL_COL.fire : MARIO_PAL_COL.normal, MARIO_PORTRAIT_RECTS);
    const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.gameHud.setPortrait(key, c);
    this.portraitKey = key;
  }

  private updateHud(): void {
    if (this.title) { this.gameHud.hide(); return; }
    if (this.over) return; // the black screen keeps the score and coins of the lost game
    this.updatePortrait();
    const st = this.play.state;
    const pal = this.raws.get(`src:pal${this.skin}`) ? this.paletteOf(this.skin) : undefined;
    this.gameHud.update({ name: playerName(this.skin), score: st.score, coins: st.coins, world: levelLabel(this.levelId), time: this.screen ? this.play.levelTime : st.time, // the black screens show the level's full time
      power: this.mario.power, fire: this.mario.fire, coinFrame: pal ? cycleFrame(tickAt(this.worldTime, DEL.SLOWEST), 4, frameDelay(pal, 57)) : 0 });
    if (this.bannerTxt && performance.now() > this.bannerUntil) { this.bannerTxt.destroy(); this.bannerTxt = undefined; }
  }

  /** End of level: banner, then the next level of the list (or stay at the last one). */
  private onLevelComplete(): void {
    this.completeHandled = true;
    const castle = this.levelId.endsWith('-4'); // castle levels end with Toad's message instead of the banner
    if (!castle) this.banner(t('game.levelClear'));
    const ids = this.levelList();
    const next = ids[ids.indexOf(this.levelId) + 1];
    if (!next) return;
    this.time.delayedCall(castle ? 500 : 2500, () => this.scene.restart({ level: next, carry: { state: this.play.state, power: this.mario.power, fire: this.mario.fire } }));
  }

  private levelList(): string[] {
    return selectableLevels(this.pack, levelIds(this.cache.text.get(`lvl:${this.pack}`) as string));
  }

  private showScreen(kind: BlackScreenKind): void {
    this.hideScreen();
    this.screen = new BlackScreen(kind);
    this.screenObjs = [this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x000000).setOrigin(0).setScrollFactor(0).setDepth(23)];
  }

  private hideScreen(): void {
    for (const x of this.screenObjs) x.destroy();
    this.screenObjs = []; this.screen = undefined; this.screenShown = false;
  }

  /** The skin's sheets and fonts arrive after the scene starts: the timer waits for them. */
  private get screenReady(): boolean { return this.fonts.ready && !this.loadingSkin && this.raws.has(`src:mario${this.skin}`); }

  /** Texts and positions of InformativeBlackScreen (WORLD at 175,155; "x" at 242,224; lives at 269,225; TIME UP at y 251). */
  private drawScreen(): void {
    if (!this.screen || this.screenShown || !this.screenReady) return;
    this.screenShown = true;
    const text = (x: number, y: number, s: string, style: TextStyle = {}) =>
      this.screenObjs.push(new BitmapText(this, this.fonts, x, y, { depth: 26, ...style }).setText(s));
    if (this.screen.kind === 'timeUp') { text(247, 251, t('game.timeUp'), { center: true }); return; }
    text(247, 155, t('screen.world', { level: levelLabel(this.levelId) }), { center: true });
    text(242, 224, '*');
    text(269, 225, String(this.play.state.lives).padStart(2, ' '));
    this.drawPreview();
  }

  /** The hero standing with the power he has, what is drawn of him centered on (206, 232). */
  private drawPreview(): void {
    const label = this.mario.power === 'big' ? 'stand_2' : 'stand_1', frame = this.atlas.indexOf('MarioMc', label);
    const drop = featherVisible(this.mario.fire, this.skin, label) ? [] : [1];
    const s = this.atlas.sprite('MarioMc', frame, drop), b = this.atlas.visibleBounds('MarioMc', frame, drop);
    if (!s || !b) return;
    const x = 206 - Math.round((b.x0 + b.x1) / 2), y = 232 - Math.round((b.y0 + b.y1) / 2);
    this.screenObjs.push(this.add.image(x + s.offX, y + s.offY, s.tex, s.frame).setOrigin(0).setScrollFactor(0).setDepth(26));
  }

  /** TIME UP gives way to the lives check (ScreenManager.timeUpScreenFinished); "WORLD x-y" to the level. */
  private stepScreen(dt: number): void {
    if (!this.screen || !this.screenShown || !this.screen.step(dt)) return;
    const kind = this.screen.kind;
    this.hideScreen();
    if (kind === 'timeUp') this.afterDeath();
  }

  /** A life is lost: the level starts again, or the game is over. */
  private afterDeath(): void {
    if (this.play.onMarioDied() === 'gameOver') this.onGameOver(); else this.showScreen('preLevel');
  }

  /** No lives left: GAME OVER, then CONTINUE? (core/continueScreen.ts). Either answer starts a fresh game (score, coins, lives). */
  private onGameOver(): void {
    this.over = new ContinueScreen();
    this.bannerTxt?.destroy(); this.bannerTxt = undefined;
  }

  private onContinueKey(e: KeyboardEvent): void {
    const o = this.over;
    if (!o || e.repeat) return;
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      const s = o.toggle();
      if (s) this.play.state.sfx.add(s);
      return;
    }
    if (!['KeyZ', 'Space', 'Enter', 'NumpadEnter', 'Escape', 'KeyP'].includes(e.code)) return;
    const choice = o.confirm();
    if (!choice) return;
    this.play.state.sfx.add(choice.sfx);
    updateSfx(this.play.state.sfx, false, this.settings.sfx); // now: the restart drops this game's state
    const level = continueLevel(this.levelList(), this.levelId, choice.yes);
    this.scene.restart(level ? { level } : { title: true });
  }

  /** Any key opens the start menu; in it, up/down, jump to choose and attack to close (ButtonManager, StartMenu). */
  private onTitleKey(e: KeyboardEvent): void {
    if (!this.title || e.repeat) return;
    const key = e.code === 'ArrowUp' ? 'up' : e.code === 'ArrowDown' ? 'down' : e.code === 'ArrowLeft' ? 'left' : e.code === 'ArrowRight' ? 'right'
      : ['KeyZ', 'Space', 'Enter', 'NumpadEnter'].includes(e.code) ? 'confirm' : ['KeyX', 'ShiftLeft', 'ShiftRight'].includes(e.code) ? 'cancel' : 'other';
    const r = this.title.press(key);
    if (r?.sfx) this.play.state.sfx.add(r.sfx);
    if (r?.changed) saveSettings(this.settings);
    if (r?.fullscreen) this.scale.toggleFullscreen();
    if (r?.choice === 'newGame') {
      updateSfx(this.play.state.sfx, false, this.settings.sfx); // now: the restart drops the demo's state
      this.scene.restart({ level: '1-1' }); // every map set starts there
    }
  }

  /** The level behind the title starts over (TitleLevel.completeLevel); an open menu stays. */
  private restartTitle(): void {
    this.completeHandled = true;
    this.scene.restart({ title: this.title?.menuOpen ? this.title : true });
  }

  private drawGameOver(): void {
    const o = this.over;
    if (!o) return;
    const key = `${o.phase}:${o.yes}`;
    if (key === this.overShown) return;
    this.overShown = key;
    for (const x of this.overObjs) x.destroy();
    this.overObjs = [this.add.rectangle(0, 0, VIEW_W, VIEW_H, 0x000000).setOrigin(0).setScrollFactor(0).setDepth(23)];
    // `y` is the middle of the line (the cells are 16 px tall on screen).
    const text = (y: number, s: string, style: TextStyle = {}) =>
      this.overObjs.push(new BitmapText(this, this.fonts, VIEW_W / 2, y - 8, { depth: 26, center: true, ...style }).setText(s));
    if (o.phase === 'over') { text(VIEW_H / 2, t('game.gameOver')); return; }
    text(180, t('continue.title'), { kind: 'menu', type: TEXT_TYPE.CREDITS });
    text(250, t('continue.yes'), { kind: 'menu', type: this.fonts.onBlack(o.yes ? TEXT_TYPE.SELECTED : TEXT_TYPE.NORMAL) });
    text(300, t('continue.no'), { kind: 'menu', type: this.fonts.onBlack(o.yes ? TEXT_TYPE.NORMAL : TEXT_TYPE.SELECTED) });
  }

  /** MushroomSelector beside the chosen answer or menu line: its four interface frames on the slow timer. */
  private drawSelector(): void {
    const o = this.over;
    const at = this.title ? this.titleOverlay?.cursor : this.pauseMenu.open ? this.pauseMenu.cursor : o?.phase === 'ask' ? { x: VIEW_W / 2 - 60, y: o.yes ? 250 : 300 } : undefined;
    const f = Math.floor(performance.now() / 1000 / timerPeriod(DEL.SLOW)) % this.atlas.frameCount('MushroomSelectorMc');
    const s = at && this.atlas.sprite('MushroomSelectorMc', f);
    if (!at || !s) { this.selector?.setVisible(false); return; }
    if (!this.selector?.scene) this.selector = this.add.image(0, 0, s.tex, s.frame).setOrigin(0).setScrollFactor(0);
    this.selector.setTexture(s.tex, s.frame).setPosition(at.x + s.offX, at.y + s.offY).setDepth(this.title || this.pauseMenu.open ? 42 : 26).setVisible(true);
  }

  /** A warp pipe leads to another level: load it carrying score, lives and power. */
  private onWarp(level: string): void {
    this.completeHandled = true;
    this.scene.restart({ level, carry: { state: this.play.state, power: this.mario.power, fire: this.mario.fire } });
  }

  /** ScreenManager.displayThankYouText: the thanks at y 150, then (1.5 s later) the princess line at y 220; the last world says the quest is over. */
  private updateThanks(): void {
    const tt = this.play.thanksTime;
    if (tt < 0) return;
    const text = (y: number, s: string) => new BitmapText(this, this.fonts, VIEW_W / 2, y, { depth: 30, block: true, maxWidth: CASTLE_TEXT_WIDTH }).setText(s);
    this.thanksTxt[0] ??= text(150, t('castle.thanks', { name: playerName(this.skin) }));
    if (tt >= THANKS_LINE_DELAY && !this.thanksTxt[1]) {
      const last = this.levelId.startsWith('8-');
      this.thanksTxt[1] = text(last ? 200 : 220, last ? t('castle.questOver') : t('castle.princess', { princess: princessName(this.skin) ?? t('castle.ourPrincess') }));
    }
  }

  private banner(message: string): void {
    this.bannerTxt?.destroy();
    this.bannerTxt = new BitmapText(this, this.fonts, VIEW_W / 2, VIEW_H / 2 - 48, { depth: 30, center: true }).setText(message);
    this.bannerUntil = performance.now() + 2500;
  }

  /** The game moved Mario to another area (pipe, pit, respawn): swap area, world, view and camera. */
  private syncArea(): void {
    this.area = this.play.area;
    this.world = this.play.world;
    this.cameras.main.setBounds(0, 0, this.area.cols * TILE, VIEW_H);
    this.levelFullId = `${this.levelId}${this.area.id}`;
    const g = this.groupsOfSkin.length ? themeFor(this.skin, this.levelFullId, this.area.type) : undefined;
    if (g && g.name !== this.group?.name) { this.groupIdx = Math.max(0, this.groupsOfSkin.findIndex((x) => x.name === g.name)); this.applyGroup(g); } // recolors and rebuilds the view
    else if (this.view) { this.applyBackgrounds(); this.rebuildView(); }
    this.bossCam.reset();
    this.cameraX = Math.max(0, Math.min(this.mario.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
    // The left wall follows the camera: refresh it now or the steps left in this frame clamp Mario to the old area's camera x (he would be shoved to x ~3100 of a 512 px room and fall).
    this.mario.wallX = this.settings.leftWall ? this.cameraX : null;
    this.world.viewLeft = this.cameraX;
  }

  private respawn(): void {
    this.bossCam.reset();
    this.cameraX = Math.max(0, Math.min(this.mario.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
    this.mario.wallX = this.settings.leftWall ? this.cameraX : null;
    this.world.viewLeft = this.cameraX;
  }

  private applySettings(): void {
    this.game.loop.setFPSLimit(this.settings.fps);
    this.loop.frameskip = this.settings.frameskip;
    saveSettings(this.settings);
  }

  /** The choices the current level is built with. */
  private get choices() { return this.title ? titleChoices(this.settings) : this.settings; }

  private readSettingsKeys(): void {
    if (this.title) return; // on the title every key belongs to the menu
    const JD = Phaser.Input.Keyboard.JustDown;
    let changed = false;
    if (JD(this.keys.F!)) { this.settings.frameskip = !this.settings.frameskip; changed = true; }
    // TEMPORAL: cuando exista el menu de pausa, esta opcion se movera ahi y se quitara la tecla W.
    if (JD(this.keys.W!)) { this.settings.leftWall = !this.settings.leftWall; changed = true; }
    const i = (FPS_OPTIONS as readonly number[]).indexOf(this.settings.fps);
    if (JD(this.keys.OPEN_BRACKET!) && i > 0) { this.settings.fps = FPS_OPTIONS[i - 1]!; changed = true; }
    if (JD(this.keys.CLOSED_BRACKET!) && i < FPS_OPTIONS.length - 1) { this.settings.fps = FPS_OPTIONS[i + 1]!; changed = true; }
    if (changed) this.applySettings();
    // Minimal difficulty selector (the real menu comes in Phase 6): changing it reloads the level, since
    // difficulty decides which objects exist and the clock bonus.
    if (this.debug && !this.screen && JD(this.keys.D!)) {
      this.settings.difficulty = DIFFICULTIES[(DIFFICULTIES.indexOf(this.settings.difficulty) + 1) % DIFFICULTIES.length]!;
      saveSettings(this.settings);
      this.scene.restart({ level: this.levelId });
    }
  }

  /** Instante (performance.now) del ultimo update, para medir el tiempo real transcurrido. */
  private lastNow = 0;
  private pauseMenu!: PauseMenu;
  private wasPaused = false;

  override update(): void {
    // El `delta` de Phaser llega inflado con fps.limit (medido: la simulacion iba hasta 1.8x mas rapida que el tiempo real),
    // asi que el tiempo se mide directamente con el reloj del navegador.
    const now = performance.now();
    const delta = this.lastNow ? now - this.lastNow : 1000 / 60;
    this.lastNow = now;
    if (this.pauseMenu.open !== this.wasPaused) { this.wasPaused = this.pauseMenu.open; this.play.state.sfx.add('pause'); } // SoundManager.pauseGame / resumeGame
    updateSfx(this.play.state.sfx, this.play.stage === 'timeScore' && this.play.state.time > 0 && !this.pauseMenu.open, this.settings.sfx);
    pauseMusic(this.pauseMenu.open || !this.settings.music);
    const g = this.play;
    updateMusic(g, this.screen ? null : musicFor({ // the black screens are silent
      stage: g.stage, alive: this.mario.alive, areaId: g.areaId, mainArea: g.mainArea, areaType: this.world.area.type, gameOver: this.over !== undefined,
      skin: this.skin, theme: this.group, title: this.title !== undefined, hurry: g.hurryTime, star: this.mario.starMusic, boss: g.bossSeen, finalBoss: g.finalBoss, winSong: g.winSong,
    }));
    this.drawSelector();
    if (this.pauseMenu.open) return; // paused: the simulation and views stay frozen
    this.readSettingsKeys();
    const k = this.keys;
    const inp: Input = {
      left: k.LEFT!.isDown, right: k.RIGHT!.isDown,
      run: k.X!.isDown || k.SHIFT!.isDown, jump: k.Z!.isDown || k.SPACE!.isDown, down: k.DOWN!.isDown, up: k.UP!.isDown,
    };
    // Teclas de depuracion (solo en desarrollo o con ?debug): G crecer, H recibir golpe, K morir, O soltar el siguiente pickup
    if (this.debug && !this.screen && !this.title) {
      const JD = Phaser.Input.Keyboard.JustDown;
      if (JD(k.G!)) { this.mario.grow(); if (this.mario.phase === 'growing') this.play.state.sfx.add('powerUp'); }
      if (JD(k.H!)) this.mario.hit();
      if (JD(k.K!)) this.mario.die();
      if (JD(k.O!)) { this.debugPickup = (this.debugPickup + 1) % DEBUG_PICKUPS.length; this.play.debugDrop(DEBUG_PICKUPS[this.debugPickup]!); }
      if (JD(k.N!)) { this.skinCursor = (this.skinCursor + 1) % Math.min(NUM_SKINS, 16); this.useSkin(this.skinCursor); } // the cursor moves on even if a skin fails to load
      if (JD(k.T!)) this.cycleGroup();
      if (JD(k.I!)) { this.showInput = !this.showInput; if (!this.showInput) { this.inputGfx?.clear(); this.inputLabels.forEach((t) => t.setVisible(false)); } }
      if (JD(k.U!)) this.showDebugHud = !this.showDebugHud;
      if (JD(k.V!)) { this.showBounds = !this.showBounds; if (!this.showBounds) this.outline?.clear(); }
    }
    // La pared sigue al borde izquierdo de la camara (que solo avanza hacia la derecha).
    this.mario.wallX = this.settings.leftWall ? this.cameraX : null;
    this.world.viewLeft = this.cameraX;
    this.loop.advance(delta, (dt) => {
      if (this.over) { this.over.step(dt); return; }
      if (this.screen) { this.stepScreen(dt); return; }
      this.simTime += dt;
      if (this.demo) { this.title!.step(dt); this.tickerTime += dt; this.demo.step(dt); } else this.play.step(dt, inp);
      if (this.mario.crushed) this.mario.die();
      else if (this.mario.alive && !this.play.inTransit && this.mario.y > (this.area.rows + 2) * TILE) this.mario.die(true);
      if (this.mario.needsRespawn) {
        this.deaths++;
        this.lastDeath = `x ${this.mario.x.toFixed(0)} y ${this.mario.y.toFixed(0)} cam ${this.cameraX.toFixed(0)} -> (${this.start.x}, ${this.start.y})`;
        if (this.debug) console.info(`[smbc] muerte #${this.deaths}: ${this.lastDeath}`);
        this.mario.needsRespawn = false;
        if (this.title) this.restartTitle(); else if (this.play.timeUp) this.showScreen('timeUp'); else this.afterDeath();
      }
      this.marioSprite.update(dt);
    });
    // A palette swap recreates Mario's images: redraw him in the same frame or he would vanish for one render per swap.
    if (this.wantedMarioPalKey() !== this.marioPalKey) { this.applyMarioPalette(); this.marioSprite.update(0); }
    this.updateThanks();
    this.drawScreen();
    this.drawGameOver();
    this.drawSelector();
    if (this.demo?.over && !this.completeHandled) this.restartTitle();
    if (this.play.stage === 'complete' && !this.completeHandled) this.onLevelComplete();
    this.titleOverlay?.draw(this.title!, `${this.settings.lang}:${this.skin}:${this.fonts.version}`);
    this.titleOverlay?.drawTicker(this.tickerTime);
    if (this.play.warpTo && !this.completeHandled) this.onWarp(this.play.warpTo);

    const m = this.mario;
    // Una transicion (crecer/encoger) congela el mundo: las animaciones de nivel se detienen.
    if (!m.freezesWorld) this.worldTime += delta;
    this.view.update(this.worldTime);
    this.view.syncBlocks(this.worldTime);
    this.bgView?.update(this.worldTime); this.fgView?.update(this.worldTime);
    this.actorsView.sync(this.world);
    // Como en el original, la camara solo avanza hacia la derecha.
    const mapW = this.area.cols * TILE;
    const bowser = this.world.actors.find((a): a is Bowser => a instanceof Bowser && !a.removed);
    const axe = this.world.byKind('axe')[0]; // Level.screenMaxRightScroll: the camera never goes past the axe while it exists
    const arena = !!bowser && this.play.stage === 'play' && bowser.isOnScreen(this.cameraX);
    const after = this.play.axeGrabbedAt !== null;
    const scrollsLeft = !this.settings.leftWall;
    const prev = this.cameraX;
    let cam = this.bossCam.step(prev, delta / 1000, { marioX: m.x, marioHalfW: m.hitW / 2, bowserOnScreen: arena, axeLimit: axe ? axe.x + TILE / 2 + 16 + 8 - VIEW_W : null, keepOnRight: after, atExit: this.play.stage === 'exit' || this.play.stage === 'thanks', marioVx: m.vx, scrollsLeft, mapW });
    // The port keeps the camera from jumping when the limit lies behind it (e.g. the axe is already past the view).
    this.cameraX = scrollsLeft ? cam : Math.max(prev, cam);
    if (after) this.play.exitCameraDone = this.bossCam.exitDone;
    this.play.viewLeft = Math.max(0, this.cameraX);
    this.cameras.main.scrollX = Math.round(Math.max(0, this.cameraX)); // entero: ver marioSprite (frames vecinos en el atlas)
    const b = this.debug && this.showBounds ? this.marioSprite.image?.getBounds() : undefined;
    if (b) {
      this.outline ??= this.add.graphics().setDepth(15);
      this.outline.clear().lineStyle(1, 0xff00ff, 1).strokeRect(b.x, b.y, b.width, b.height)
        .lineStyle(1, 0x00ffff, 1).lineBetween(this.cameraX, 0, this.cameraX, VIEW_H);
    }
    if (this.debug && this.showInput && !this.title) this.drawInputs();
    this.updateHud();
    const onOff = (v: boolean) => t(v ? 'debug.on' : 'debug.off');
    this.hud.setVisible(!this.screen && !this.title && (this.showDebugHud || !this.debug)).setText(
      `${t('hud.difficulty')} ${t(`diff.${this.settings.difficulty}`)} (D) · ${t('debug.settings', { fps: String(this.settings.fps), skip: onOff(this.settings.frameskip), wall: onOff(this.settings.leftWall) })}\n` +
      t('debug.controls') +
      (this.debug
        ? `\n${t('debug.keys')}\n${t(`debug.power.${m.power}`)} · ${t(`debug.phase.${m.phase}`)} · vx ${m.vx.toFixed(0)} · vy ${m.vy.toFixed(0)}\n` +
          `x ${m.x.toFixed(0)} · y ${m.y.toFixed(0)} · ${t('debug.camera')} ${this.cameraX.toFixed(0)} · ${t('debug.deaths')} ${this.deaths}${this.lastDeath ? ' (' + this.lastDeath + ')' : ''}\n` +
          `skin ${this.skin + 1}/${Math.min(NUM_SKINS, 16)} [${this.skin}] (${gameOfSkin(this.skin).replace('Game', '')})\n${t('debug.theme')} ${this.groupIdx + 1}/${this.groupsOfSkin.length} ${this.group.name} (${this.group.theme},${this.group.set})`
        : ''),
    );
  }
}
