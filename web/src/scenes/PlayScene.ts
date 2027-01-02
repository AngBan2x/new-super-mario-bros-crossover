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
import type { World } from '../core/world.ts';
import { ActorsView } from '../graphics/actorsView.ts';
import { PauseMenu } from './pauseMenu.ts';
import { pauseMusic, updateMusic } from '../audio/music.ts';
import { updateSfx } from '../audio/sfx.ts';
import { levelStats, restoreState, type LevelStats } from '../core/levelStats.ts';
import { DEL, cycleFrame, trimmedFrames, tickAt } from '../core/animTiming.ts';
import { glyphAdvance } from '../core/scoreFont.ts';
import { ContinueScreen, continueLevel } from '../core/continueScreen.ts';
import { musicFor } from '../core/music.ts';
import { t, setLanguage } from '../i18n/index.ts';
import { BitmapText, FontSet, TEXT_TYPE, type TextStyle } from '../graphics/bitmapText.ts';
import { Hud } from '../graphics/hud.ts';
import { playerName, princessName, levelLabel, selectableLevels } from '../core/names.ts';
import { TILE } from '../core/tiles.ts';
import { FixedStep } from '../core/fixedStep.ts';
import { DIFFICULTIES, PACKS, loadSettings, saveSettings } from '../core/settings.ts';
import { Mario, type Input } from '../entities/mario.ts';
import { MarioSprite } from '../graphics/marioSprite.ts';
import { Atlas, SHEET_IDS, type AtlasData } from '../graphics/atlas.ts';
import { LevelView } from '../graphics/levelView.ts';
import { themeShift } from '../graphics/themes.ts';
import { PaletteSheet, frameDelay, THEME_TYPE, replacementsFor } from '../core/paletteSheet.ts';
import { decodePng, type RawImage } from '../core/png.ts';
import { recolorSheet, recolorEnemySheet, recolorMario, MARIO_PORTRAIT_RECTS, recolorMarioFlash, marioFlashRows, MARIO_PAL_COL, MARIO_STAR_ITEM, MARIO_FLASH_ITEM, SCORE_DIGITS, recolorScoreDigits } from '../graphics/recolor.ts';
import { debugStart } from '../core/debugStart.ts';
import { skinFiles, mapSheet, marioSheet, type SkinSet } from '../graphics/skinSheets.ts';
import { absorb, gameBeaten, levelBeaten, type CheatId } from '../core/cheats.ts';
import { CHAR_ORDER, MAP_ORDER, randomEnabled, resolveSkin, type SkinKind } from '../core/skins.ts';
import { GRID_LAYOUT, type PauseState } from '../core/pauseMenu.ts';
import { gameOfSkin, themeFor, themeGroupsOfSkin, type ThemeGroup } from '../core/themes.ts';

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
  /** The skins on screen (map, Mario, enemies, interface). */
  private use: SkinSet = { map: 0, char: 0, enemy: 0, iface: 0 };
  /** This level's draw for enemy and interface skins set to random. */
  private rolls: [number, number] = [0, 0];
  private skinsReady = false;
  /** The choice changed while sheets were still loading. */
  private skinsStale = false;
  /** The options were closed by this key event, which the title must not read as well. */
  private swallowKey = false;
  /** Grid previews already composed. */
  private previews = new Map<string, HTMLCanvasElement>();
  private group: ThemeGroup = { name: '?', theme: 1, set: 1 };
  private groupIdx = 0;
  private levelFullId = '1-1a';
  private levelId = '1-1';
  private carry?: LevelStats;
  /** What this level was entered with: restart level goes back to it. */
  private entry!: LevelStats;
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

  constructor() { super('play'); }

  /** Scene data: `{ level, carry }` when moving on to the next level; `?debug&level=2-1` picks a level for testing. */
  init(data?: { level?: string; title?: TitleScreen | true; carry?: LevelStats; menu?: PauseState }): void {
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
    this.keptMenu = data?.menu;
    this.completeHandled = false; this.thanksTxt = []; this.over = undefined; this.overObjs = []; this.overShown = ''; this.selector = undefined; this.screen = undefined; this.screenObjs = []; this.screenShown = false;
    // A restarted scene keeps this instance: drop display objects of the previous run (they are destroyed with it).
    this.bgView = undefined; this.fgView = undefined; this.haze = false; this.bgSig = ''; this.inputGfx = undefined; this.inputLabels = []; this.outline = undefined; this.bannerTxt = undefined; this.loadingSkin = false; this.skinsReady = false; this.skinsStale = false; this.swallowKey = false;
  }

  preload(): void {
    // The map set of the new game; the title level is always SMB's. Debug URLs: `?pack=`, or SMB when only a level is asked for.
    const params = new URLSearchParams(location.search);
    const asked = this.debug ? PACKS.find((p) => p === params.get('pack')) : undefined;
    const direct = this.debug && !this.carry && (params.has('level') || params.has('col'));
    this.pack = this.title ? titleChoices(this.settings).pack : asked ?? (direct ? 'Smb' : this.settings.pack);
    this.load.text(`lvl:${this.pack}`, `assets/level/${this.pack}.xml`);
    this.load.json('atlas', 'assets/atlas.json');
    this.load.binary('bin:src:mpal', 'assets/images/BmdInfo_mario_palette.png'); // Mario's power-up palettes (one row per skin)
    // A random map skin is drawn again for every level that loads.
    const s = this.settings;
    this.rolls = [Math.random(), Math.random()];
    if (s.randomMapSkin && !this.title) { s.mapSkin = randomEnabled(s, 'map', Math.random); saveSettings(s); }
    this.loadFiles(skinFiles({ map: 0, char: 0, enemy: 0, iface: 0 })); // the atlas is built on these
    this.use = this.wantedSkins();
    this.loadFiles(skinFiles(this.use));
  }

  private wantedSkins(): SkinSet {
    const s = this.settings, map = s.mapSkin;
    return { map, char: s.charSkin, enemy: resolveSkin(s, s.enemySkin, map, () => this.rolls[0]), iface: resolveSkin(s, s.interfaceSkin, map, () => this.rolls[1]) };
  }

  /** Queues the files not loaded yet; true if there are any. */
  private loadFiles(files: [string, string][]): boolean {
    const todo = files.filter(([k]) => !this.textures.exists(k));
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
    this.play = new Game(this.area, { time: level.time, state: this.carry && restoreState(this.carry), difficulty: this.choices.difficulty, rules: this.choices.rules, levelId: level.id, cheats: this.title ? { ...this.settings.cheats.on } : this.settings.cheats.on, lockedCp: level.lockedCp, areas: level.areas, mainArea: level.mainArea, hwArea: level.hwArea });
    this.area = this.play.area; // the cheats may have changed the map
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
    this.entry = levelStats(this.play.state, this.mario);
    this.respawn();
    this.marioSprite = new MarioSprite(this, this.atlas, this.mario);
    this.marioSprite.invincibleCheat = this.settings.cheats.on.invincible === true;
    if (this.title) this.demo = new TitleDemo(this.play);

    this.fonts = new FontSet(this);
    this.gameHud = new Hud(this, this.fonts, this.atlas, VIEW_W);
    this.hud = this.add.text(8, 74, '', { fontFamily: 'monospace', fontSize: '12px', color: '#fff', backgroundColor: '#000a', wordWrap: { width: VIEW_W - 16, useAdvancedWrap: true } })
      .setScrollFactor(0).setDepth(20);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,SPACE,SHIFT,Z,X,DOWN,G,H,K,N,T,V,I,U,D,O') as Record<string, Phaser.Input.Keyboard.Key>;
    let lang = this.settings.lang;
    this.wasPaused = false;
    this.pauseMenu = new PauseMenu(this, this.atlas, this.fonts, VIEW_W, VIEW_H, this.settings, () => this.title !== undefined, () => this.levelId, {
      blocked: () => this.over !== undefined || this.screen !== undefined || this.title !== undefined,
      resume: () => { this.title?.optionsClosed(); this.swallowKey = this.title !== undefined; this.lastNow = performance.now(); this.input.keyboard!.resetKeys(); }, // a menu key still held must not act in the game
      restart: () => this.goTo(this.levelId, this.entry),
      quit: () => { updateSfx(this.play.state.sfx, false, false); this.scene.restart({ title: true }); },
      fullScreen: () => this.scale.toggleFullscreen(),
      select: (id) => this.goTo(id, levelStats(this.play.state, this.mario)),
      sound: (name) => { this.play.state.sfx.add(name); },
      loadPreviews: (kind, skins, ready) => this.loadPreviews(kind, skins, ready),
      preview: (kind, skin) => this.preview(kind, skin),
      changed: () => {
        setLanguage(this.settings.lang);
        this.applySkins();
        this.applySettings();
        this.mario.wallX = this.settings.classicScroll ? this.cameraX : null;
        if (lang !== this.settings.lang) { lang = this.settings.lang; this.rebuildView(); } // the warp zone text is part of the level view
        if (this.pauseMenu.open) this.redrawFrozen(); // options and cheats show at once, not on resume
      },
    }, this.keptMenu);
    const onKey = (e: KeyboardEvent): void => { this.onContinueKey(e); this.onTitleKey(e); };
    kb.on('keydown', onKey);
    const onClick = (): void => { if (this.title && !this.title.menuOpen) this.title.press('confirm'); };
    this.input.on('pointerdown', onClick);
    this.events.once('shutdown', () => { kb.off('keydown', onKey); this.input.off('pointerdown', onClick); });
    if (this.title) this.titleOverlay = new TitleOverlay(this, this.atlas, this.fonts, VIEW_W, VIEW_H);
    this.applySettings();
    this.cameras.main.setBounds(0, 0, this.area.cols * TILE, VIEW_H);
    this.applySkins();
    if (!this.title) this.showScreen('preLevel'); // every level starts with it, as ScreenManager.createLevel does for a new level
    // Depuracion/pruebas automaticas: estado legible desde la consola o Playwright.
    if (this.debug) Object.defineProperty(window, '__smbc', { configurable: true, get: () => ({ x: this.mario.x, y: this.mario.y, vx: this.mario.vx, world: this.worldTime, sim: this.simTime, atlas: this.atlas, group: this.group?.name, skin: this.use.map, charSkin: this.use.char, use: this.use, loadingSkin: this.loadingSkin, cam: this.cameraX, power: this.mario.power, phase: this.mario.phase, w: this.world, state: this.play.state, game: this.play, missing: [...this.view.missing] }) });
  }

  /** Color de cielo provisional segun el grupo de tema (los fondos reales `bg_*` llegan en 2C.4). */
  private applySky(): void {
    const n = this.group.name;
    const dark = /UNDERGROUND|CASTLE|NIGHT|BLACK|CAVE|DARK/.test(n);
    this.cameras.main.setBackgroundColor(dark ? 0x000000 : 0x5c94fc);
  }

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

  /** Brings what is on screen in line with the chosen skins, loading the sheets they need. */
  private applySkins(): void {
    if (this.loadingSkin) { this.skinsStale = true; return; }
    const want = this.wantedSkins(), old = this.use, first = !this.skinsReady;
    if (!first && old.map === want.map && old.char === want.char && old.enemy === want.enemy && old.iface === want.iface) return;
    const files = skinFiles(want);
    const go = async (): Promise<void> => {
      try {
        // Decoded before use: all the recoloring works on these exact pixels.
        await Promise.all(files.map(([k]) => this.raw(k)));
        await this.raw('src:mpal');
        this.loadingSkin = false; this.skinsReady = true; this.use = want;
        this.showSkins(old, first);
      } catch (e) { this.loadingSkin = false; console.warn('[smbc] a skin could not be loaded (missing sheets?)', e); }
      if (this.skinsStale) { this.skinsStale = false; this.applySkins(); }
    };
    this.loadingSkin = true;
    if (this.loadFiles(files)) {
      this.load.once('complete', () => { void go(); });
      this.load.start();
    } else void go();
  }

  private showSkins(old: SkinSet, first: boolean): void {
    const { map, char, enemy, iface } = this.use;
    if (first || old.char !== char) {
      this.atlas.swapSheet('mario', `src:mario${char}`, this.raws.get(`src:mario${char}`));
      this.marioPalKey = 'normal'; this.marioFlashCache.clear(); this.applyMarioPalette();
      this.marioSprite.skin = char; this.portraitKey = '';
    }
    if (first || old.iface !== iface) this.applyInterface(iface);
    if (first || old.map !== map || old.enemy !== enemy) {
      this.groupsOfSkin = themeGroupsOfSkin(map);
      const g = themeFor(map, this.levelFullId, this.area.type);
      this.groupIdx = Math.max(0, this.groupsOfSkin.findIndex((x) => x.name === g?.name));
      this.applyGroup(g ?? this.groupsOfSkin[0] ?? { name: '?', theme: 1, set: 1 });
    } else this.marioSprite.refresh();
    if (this.pauseMenu.open) this.redrawFrozen();
  }

  /** The menus freeze the game: a skin chosen in them is drawn at once. */
  private redrawFrozen(): void {
    this.marioSprite.invincibleCheat = this.settings.cheats.on.invincible === true;
    this.marioSprite.update(0);
    this.view.update(this.worldTime); this.view.syncBlocks(this.worldTime);
    this.actorsView.sync(this.world);
    this.bgView?.update(this.worldTime); this.fgView?.update(this.worldTime);
    this.updateHud();
    this.titleOverlay?.draw(this.title!, this.overlayKey(), true);
    this.pauseMenu.redraw();
  }

  private overlayKey(): string { return `${this.settings.lang}:${this.use.map}:${this.use.iface}:${this.fonts.version}`; }

  /** The sheets the cells of a skin grid are cut from. */
  private loadPreviews(kind: SkinKind, skins: readonly number[], ready: () => void): void {
    const files = skins.map((n) => (kind === 'map' ? mapSheet(n) : marioSheet(n)));
    const go = async (): Promise<void> => {
      try {
        await Promise.all(files.map(([k]) => this.raw(k)));
        ready();
      } catch (e) { console.warn('[smbc] a skin preview could not be loaded', e); }
    };
    if (this.loadFiles(files)) { this.load.once('complete', () => { void go(); }); this.load.start(); }
    else if (skins.some((n) => !this.preview(kind, n))) void go();
  }

  /** MapSkinMenu: a 32x32 piece of the map sheet. CharacterSkinMenu: Mario standing, with the power he has. */
  private preview(kind: SkinKind, skin: number): HTMLCanvasElement | undefined {
    const big = this.mario.power === 'big', fire = this.mario.fire;
    const key = kind === 'map' ? `map${skin}` : `char${skin}:${big}:${fire}`;
    let c = this.previews.get(key);
    if (c) return c;
    const { itemW, itemH } = GRID_LAYOUT[kind];
    c = document.createElement('canvas'); c.width = itemW; c.height = itemH;
    const ctx = c.getContext('2d')!; ctx.imageSmoothingEnabled = false;
    if (kind === 'map') {
      if (!this.textures.exists(`src:map${skin}`)) return undefined;
      ctx.drawImage(this.textures.get(`src:map${skin}`).getSourceImage() as HTMLImageElement, 154, 7, 32, 32, 2, 2, 64, 64);
    } else {
      const raw = this.raws.get(`src:mario${skin}`), pal = this.characterPalette();
      if (!raw || !pal || !CHAR_ORDER.includes(skin)) return undefined;
      const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
      recolorMario(img, pal, skin, fire ? MARIO_PAL_COL.fire : MARIO_PAL_COL.normal);
      const sheet = document.createElement('canvas'); sheet.width = raw.width; sheet.height = raw.height;
      sheet.getContext('2d')!.putImageData(img, 0, 0);
      const label = big ? 'stand_2' : 'stand_1';
      const layers = this.atlas.frameData('MarioMc', this.atlas.indexOf('MarioMc', label))?.layers ?? [];
      (featherVisible(fire, skin, label) ? layers : layers.slice(0, 1)).forEach((l) =>
        ctx.drawImage(sheet, l.srcX / 2, l.srcY / 2, l.w / 2, l.h / 2, itemW / 2 + l.offX, itemH - 4 + l.offY, l.w, l.h));
    }
    this.previews.set(key, c);
    return c;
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
      const n = marioFlashRows(pal, this.use.char, star ? MARIO_STAR_ITEM : MARIO_FLASH_ITEM).length;
      if (n > 0) return `${star ? 's' : 'f'}${step % n}`;
    }
    return this.mario.fire && step < 0 ? 'fire' : 'normal';
  }

  private fxSkin = -1;
  /** Mario's projectiles use the fire column of the character palette, whatever Mario himself is flashing. */
  private applyProjectilePalette(raw: RawImage, pal: PaletteSheet | undefined): void {
    if (this.fxSkin === this.use.char) return;
    const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    if (pal) recolorMario(img, pal, this.use.char, MARIO_PAL_COL.fire);
    const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.atlas.setFxSheet(c); this.fxSkin = this.use.char;
  }

  /** Recolors Mario's sheet to match his power. */
  private applyMarioPalette(): void {
    const key = this.wantedMarioPalKey();
    this.marioPalKey = key;
    const raw = this.raws.get(`src:mario${this.use.char}`), pr = this.raws.get('src:mpal');
    if (!raw || !pr) return;
    const pal = this.characterPalette();
    this.applyProjectilePalette(raw, pal);
    // Normal power is the sheet recoloured to the 'normal' column too (MarioBase.setPowerState); it differs from the raw sheet in skins 12 and 15.
    if (!pal) { if (key === 'normal') { this.atlas.swapSheet('mario', `src:mario${this.use.char}`, raw); this.marioSprite?.refresh(); } return; }
    const cacheKey = `${this.use.char}|${key}`;
    let hit = this.marioFlashCache.get(cacheKey);
    if (!hit) {
      const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
      const ok = key === 'fire' ? recolorMario(img, pal, this.use.char, MARIO_PAL_COL.fire) : key === 'normal' ? recolorMario(img, pal, this.use.char, MARIO_PAL_COL.normal) : recolorMarioFlash(img, pal, this.use.char, Number(key.slice(1)), key[0] === 's' ? MARIO_STAR_ITEM : MARIO_FLASH_ITEM);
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
    const map = this.use.map, pal = this.paletteOf(map);
    const sh = themeShift(g.theme); // px a 2x del bloque del tema respecto al bloque 1
    for (const kind of ['theme', 'map'] as const) {
      const raw = this.raws.get(`src:${kind}${map}`)!;
      const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
      const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
      const sky = SKY_COLOR_BY_SKIN[map];
      const blockSky = kind === 'theme' ? blockSkyColor(map, g.theme) : sky;
      if (blockSky !== undefined) { // transparent sprite corners (before the recolor, while the sky still has the sheet's own colour)
        const ox = kind === 'theme' ? sh.dx / 2 : 0, oy = kind === 'theme' ? sh.dy / 2 : 0;
        const rects = skyRects((this.cache.json.get('atlas') as AtlasData).clips, SHEET_IDS[kind]);
        clearExteriorSky(img, rects.map((r) => ({ ...r, x: r.x + ox, y: r.y + oy })), blockSky);
      }
      const coinKey = COIN_KEY_BY_SKIN[map];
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
    const n = this.use.enemy, raw = this.raws.get(`src:enemy${n}`); if (!raw) return;
    // Another game's enemies take their own palette and theme for this level.
    const own = n === this.use.map ? g : themeFor(n, this.levelFullId, this.area.type) ?? g;
    const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    recolorEnemySheet(img, this.paletteOf(n), own.set, own.theme);
    const c = document.createElement('canvas'); c.width = raw.width; c.height = raw.height;
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.atlas.swapSheetSource('enemy', c, { width: img.width, height: img.height, data: img.data });
  }

  /** Level backgrounds of the current skin / theme / set (parallax and animated layers in water areas only); images load on demand. */
  private applyBackgrounds(): void {
    const water = this.world.area.type === 'water' ? this.cache.json.get('atlas') as AtlasData : undefined;
    const layers = (['bg', 'fg'] as const).flatMap((k) => backgroundLayers(this.use.map, this.group.theme, this.group.set, k, water));
    const sig = `${this.use.map}|${this.area.cols}|` + layers.map((l) => l.file).join();
    if (sig === this.bgSig) return;
    this.bgSig = sig;
    const missing = layers.filter((l) => !this.textures.exists(textureKey(l.file)));
    const build = (): void => {
      if (this.bgSig !== sig) return; // another theme was applied while loading
      this.bgView?.destroy();
      this.bgView = new BackgroundView(this, layers.filter((l) => l.kind === 'bg'), this.area.cols * TILE);
      this.fgView?.destroy();
      this.fgView = new BackgroundView(this, layers.filter((l) => l.kind === 'fg'), this.area.cols * TILE, FG_DEPTH);
      this.bgView.update(this.worldTime); this.fgView.update(this.worldTime);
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
    const pal = this.paletteOf(this.use.map);
    // ItemBlock=55, Coin=57, Brick=51 (MapInfo.as): ticks extra del primer frame segun la hoja de paletas del skin.
    this.view = new LevelView(this, this.atlas, this.area, this.world, { itemBlock: frameDelay(pal, 55), coin: frameDelay(pal, 57), brick: frameDelay(pal, 51) }, this.use.map, this.fonts);
    this.view.setHaze(this.haze);
    this.marioSprite.skin = this.use.char;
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
    const key = `${this.use.char}|${this.mario.fire ? 'fire' : 'normal'}`;
    const raw = this.raws.get(`src:mario${this.use.char}`);
    if (key === this.portraitKey || !raw) return;
    const img = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    const pal = this.characterPalette();
    if (pal) recolorMario(img, pal, this.use.char, this.mario.fire ? MARIO_PAL_COL.fire : MARIO_PAL_COL.normal, MARIO_PORTRAIT_RECTS);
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
    const pal = this.raws.get(`src:pal${this.use.iface}`) ? this.paletteOf(this.use.iface) : undefined;
    this.gameHud.update({ name: playerName(this.use.char), score: st.score, coins: st.coins, world: levelLabel(this.levelId), time: st.cheats.infiniteTime ? null : this.screen ? this.play.levelTime : st.time, // the black screens show the level's full time
      power: this.mario.power, fire: this.mario.fire, coinFrame: pal ? cycleFrame(tickAt(this.worldTime, DEL.SLOWEST), trimmedFrames(4, (i) => this.atlas.frameIsEmpty('CoinSymbolMc', i)), frameDelay(pal, 57)) : 0 });
    if (this.bannerTxt && performance.now() > this.bannerUntil) { this.bannerTxt.destroy(); this.bannerTxt = undefined; }
  }

  /** End of level: banner, then the next level of the list (or stay at the last one). */
  private onLevelComplete(): void {
    this.completeHandled = true;
    const castle = this.levelId.endsWith('-4'); // castle levels end with Toad's message instead of the banner
    if (!castle) this.banner(t('game.levelClear'));
    const ids = this.levelList();
    const next = ids[ids.indexOf(this.levelId) + 1];
    const { cheats, progress } = this.settings;
    this.announce([
      ...levelBeaten(cheats, Number(this.levelId.split('-')[1])),
      ...(next ? [] : gameBeaten(cheats, progress, this.pack, this.settings.difficulty)),
    ]);
    if (!next) return;
    this.time.delayedCall(castle ? 500 : 2500, () => this.goTo(next, levelStats(this.play.state, this.mario)));
  }

  /** Cheats just unlocked: saved, and said on screen if "cheat notify" is on. */
  private announce(ids: CheatId[]): void {
    saveSettings(this.settings);
    if (ids.length && this.settings.cheatNotify) this.banner(ids.map((id) => t('cheat.unlocked', { name: t(`menu.${id}`) })).join(' '));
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
  private get screenReady(): boolean { return this.fonts.ready && !this.loadingSkin && this.raws.has(`src:mario${this.use.char}`); }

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
    const drop = featherVisible(this.mario.fire, this.use.char, label) ? [] : [1];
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
    if (choice.yes) { this.settings.progress.continues++; saveSettings(this.settings); } // StatManager.continueAfterDyingHandler
    this.scene.restart(level ? { level } : { title: true });
  }

  /** Any key opens the start menu; in it, up/down, jump to choose and attack to close (ButtonManager, StartMenu). */
  private onTitleKey(e: KeyboardEvent): void {
    if (this.swallowKey) { this.swallowKey = false; return; }
    if (!this.title || this.pauseMenu.open || e.repeat) return;
    const key = e.code === 'ArrowUp' ? 'up' : e.code === 'ArrowDown' ? 'down' : e.code === 'ArrowLeft' ? 'left' : e.code === 'ArrowRight' ? 'right'
      : ['KeyZ', 'Space', 'Enter', 'NumpadEnter'].includes(e.code) ? 'confirm' : ['KeyX', 'ShiftLeft', 'ShiftRight'].includes(e.code) ? 'cancel' : 'other';
    const r = this.title.press(key);
    if (r?.sfx) this.play.state.sfx.add(r.sfx);
    if (r?.changed) saveSettings(this.settings);
    if (r?.fullscreen) this.scale.toggleFullscreen();
    if (r?.openOptions) {
      this.titleOverlay?.draw(this.title, this.overlayKey(), true);
      this.pauseMenu.openOptions();
    }
    if (r?.choice === 'newGame') {
      updateSfx(this.play.state.sfx, false, this.settings.sfx); // now: the restart drops the demo's state
      this.settings.progress.continues = 0; saveSettings(this.settings);
      this.scene.restart({ level: '1-1' }); // every map set starts there
    }
  }

  /** The level behind the title starts over (TitleLevel.completeLevel); an open menu stays. */
  private restartTitle(): void {
    this.completeHandled = true;
    this.scene.restart({ title: this.title?.menuOpen ? this.title : true, menu: this.pauseMenu.kept });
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
    const at = this.pauseMenu.open ? this.pauseMenu.cursor : this.title ? this.titleOverlay?.cursor : o?.phase === 'ask' ? { x: VIEW_W / 2 - 60, y: o.yes ? 250 : 300 } : undefined;
    const f = tickAt(performance.now(), DEL.SLOW) % this.atlas.frameCount('MushroomSelectorMc');
    const s = at && this.atlas.sprite('MushroomSelectorMc', f);
    if (!at || !s) { this.selector?.setVisible(false); return; }
    if (!this.selector?.scene) this.selector = this.add.image(0, 0, s.tex, s.frame).setOrigin(0).setScrollFactor(0);
    this.selector.setTexture(s.tex, s.frame).setPosition(at.x + s.offX, at.y + s.offY).setDepth(this.title || this.pauseMenu.open ? 42 : 26).setVisible(true);
  }

  private goTo(level: string, carry: LevelStats): void {
    updateSfx(this.play.state.sfx, false, this.settings.sfx); // now: the restart drops this game's state
    this.scene.restart({ level, carry });
  }

  /** A warp pipe leads to another level: load it carrying score, lives and power. */
  private onWarp(level: string): void {
    this.completeHandled = true;
    this.goTo(level, levelStats(this.play.state, this.mario));
  }

  /** ScreenManager.displayThankYouText: the thanks at y 150, then (1.5 s later) the princess line at y 220; the last world says the quest is over. */
  private updateThanks(): void {
    const tt = this.play.thanksTime;
    if (tt < 0) return;
    const text = (y: number, s: string) => new BitmapText(this, this.fonts, VIEW_W / 2, y, { depth: 30, block: true, maxWidth: CASTLE_TEXT_WIDTH }).setText(s);
    this.thanksTxt[0] ??= text(150, t('castle.thanks', { name: playerName(this.use.char) }));
    if (tt >= THANKS_LINE_DELAY && !this.thanksTxt[1]) {
      const last = this.levelId.startsWith('8-');
      this.thanksTxt[1] = text(last ? 200 : 220, last ? t('castle.questOver') : t('castle.princess', { princess: princessName(this.use.char) ?? t('castle.ourPrincess') }));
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
    const g = this.groupsOfSkin.length ? themeFor(this.use.map, this.levelFullId, this.area.type) : undefined;
    if (g && g.name !== this.group?.name) { this.groupIdx = Math.max(0, this.groupsOfSkin.findIndex((x) => x.name === g.name)); this.applyGroup(g); } // recolors and rebuilds the view
    else if (this.view) { this.applyBackgrounds(); this.rebuildView(); }
    this.bossCam.reset();
    this.cameraX = Math.max(0, Math.min(this.mario.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
    // The left wall follows the camera: refresh it now or the steps left in this frame clamp Mario to the old area's camera x (he would be shoved to x ~3100 of a 512 px room and fall).
    this.mario.wallX = this.settings.classicScroll ? this.cameraX : null;
    this.world.viewLeft = this.cameraX;
  }

  private respawn(): void {
    this.bossCam.reset();
    this.cameraX = Math.max(0, Math.min(this.mario.x - VIEW_W / 2, this.area.cols * TILE - VIEW_W));
    this.mario.wallX = this.settings.classicScroll ? this.cameraX : null;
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
  /** Title options that stay open while the demo starts over. */
  private keptMenu?: PauseState;
  private wasPaused = false;

  override update(): void {
    // El `delta` de Phaser llega inflado con fps.limit (medido: la simulacion iba hasta 1.8x mas rapida que el tiempo real),
    // asi que el tiempo se mide directamente con el reloj del navegador.
    const now = performance.now();
    const delta = this.lastNow ? now - this.lastNow : 1000 / 60;
    this.lastNow = now;
    const frozen = this.pauseMenu.freezesWorld;
    if (frozen !== this.wasPaused) { this.wasPaused = frozen; this.play.state.sfx.add('pause'); } // SoundManager.pauseGame / resumeGame
    updateSfx(this.play.state.sfx, this.play.stage === 'timeScore' && this.play.state.time > 0 && !frozen, this.settings.sfx, this.settings.coinSound);
    this.pauseMenu.step(delta / 1000);
    pauseMusic(frozen || !this.settings.music);
    const g = this.play;
    updateMusic(g, this.screen ? null : musicFor({ // the black screens are silent
      stage: g.stage, alive: this.mario.alive, areaId: g.areaId, mainArea: g.mainArea, areaType: this.world.area.type, gameOver: this.over !== undefined,
      skin: this.use.map, theme: this.group, title: this.title !== undefined, hurry: g.hurryTime, star: this.mario.starMusic, boss: g.bossSeen, finalBoss: g.finalBoss, winSong: g.winSong,
    }));
    this.drawSelector();
    if (frozen) return; // paused: the simulation and views stay frozen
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
      if (JD(k.N!)) { this.settings.mapSkin = (this.settings.mapSkin + 1) % MAP_ORDER.length; this.settings.randomMapSkin = false; saveSettings(this.settings); this.applySkins(); }
      if (JD(k.T!)) this.cycleGroup();
      if (JD(k.I!)) { this.showInput = !this.showInput; if (!this.showInput) { this.inputGfx?.clear(); this.inputLabels.forEach((t) => t.setVisible(false)); } }
      if (JD(k.U!)) this.showDebugHud = !this.showDebugHud;
      if (JD(k.V!)) { this.showBounds = !this.showBounds; if (!this.showBounds) this.outline?.clear(); }
    }
    // La pared sigue al borde izquierdo de la camara (que solo avanza hacia la derecha).
    this.mario.wallX = this.settings.classicScroll ? this.cameraX : null;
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
    if (!this.title) {
      const found = absorb(this.settings.cheats, this.settings.progress, this.play.state.tally);
      if (found.length) this.announce(found);
    }
    if (this.play.stage === 'complete' && !this.completeHandled) this.onLevelComplete();
    this.titleOverlay?.draw(this.title!, this.overlayKey(), this.pauseMenu.open);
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
    const scrollsLeft = !this.settings.classicScroll;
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
    this.hud.setVisible(!this.screen && !this.title && (this.showDebugHud || !this.debug)).setText(
      `${t('hud.difficulty')} ${t(`diff.${this.settings.difficulty}`)} (D) · ${t('debug.settings')}\n` +
      t('debug.controls') +
      (this.debug
        ? `\n${t('debug.keys')}\n${t(`debug.power.${m.power}`)} · ${t(`debug.phase.${m.phase}`)} · vx ${m.vx.toFixed(0)} · vy ${m.vy.toFixed(0)}\n` +
          `x ${m.x.toFixed(0)} · y ${m.y.toFixed(0)} · ${t('debug.camera')} ${this.cameraX.toFixed(0)} · ${t('debug.deaths')} ${this.deaths}${this.lastDeath ? ' (' + this.lastDeath + ')' : ''}\n` +
          `skin ${this.use.map + 1}/${MAP_ORDER.length} [${this.use.map}] (${gameOfSkin(this.use.map).replace('Game', '')}) · Mario ${this.use.char}\n${t('debug.theme')} ${this.groupIdx + 1}/${this.groupsOfSkin.length} ${this.group.name} (${this.group.theme},${this.group.set})`
        : ''),
    );
  }
}
