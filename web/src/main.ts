import Phaser from 'phaser';
import { PlayScene, VIEW_W, VIEW_H } from './scenes/PlayScene.ts';

// Resolucion logica del original: 512x480 (tiles de 32 px = 16 px nativos x escala 2).
new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: VIEW_W, height: VIEW_H,
  pixelArt: true, roundPixels: true, backgroundColor: '#000',
  fps: { limit: 60 }, // maximo 60 fps
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [PlayScene],
});
