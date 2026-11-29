import Phaser from 'phaser';

// Resolución nativa del juego original (NES): 256x224, escalada con píxeles nítidos.
const W = 256, H = 224;

interface Manifest { images: { name: string; w: number; h: number }[] }

class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }
  preload(): void {
    this.load.json('manifest', 'assets/manifest.json');
    this.load.image('theme', 'assets/images/BmdInfo_theme_006.png');
  }
  create(): void {
    const m = this.cache.json.get('manifest') as Manifest;
    this.add.image(0, 0, 'theme').setOrigin(0);
    this.add.text(4, 4, `assets: ${m.images.length} imágenes`, { fontSize: '8px', color: '#fff', backgroundColor: '#000' });
    const cam = this.cameras.main;
    const keys = this.input.keyboard!.createCursorKeys();
    this.events.on('update', () => {
      cam.scrollX += ((keys.right.isDown ? 1 : 0) - (keys.left.isDown ? 1 : 0)) * 4;
      cam.scrollY += ((keys.down.isDown ? 1 : 0) - (keys.up.isDown ? 1 : 0)) * 4;
    });
  }
}

new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: W, height: H,
  pixelArt: true, roundPixels: true, backgroundColor: '#000',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene],
});
