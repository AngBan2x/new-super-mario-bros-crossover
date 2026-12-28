/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { assets } from '../engine/assets';
import { CharacterId } from '../types';

interface PixelSpritePreviewProps {
  character: CharacterId;
  skinNum?: number;
  mapSkin?: number;
  gameBoyFilter?: boolean;
  size?: number;
  animate?: boolean;
}

export default function PixelSpritePreview({
  character,
  skinNum = 0,
  mapSkin = 0,
  gameBoyFilter = false,
  size = 48,
  animate = false,
}: PixelSpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    void assets.ensureLoaded();
    let frame = 0;
    let rafId = 0;
    let lastTick = performance.now();

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (animate && now - lastTick > 160) {
        frame = (frame + 1) % 4;
        lastTick = now;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      if (!assets.isReady()) {
        ctx.fillStyle = '#1E2330';
        ctx.fillRect(4, 4, canvas.width - 8, canvas.height - 8);
        ctx.fillStyle = '#F5C451';
        ctx.font = `bold ${Math.max(12, Math.round(size * 0.42))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(character[0].toUpperCase(), canvas.width / 2, canvas.height / 2 + 1);
        if (animate) rafId = requestAnimationFrame(draw);
        return;
      }

      const env = {
        charId: character,
        charSkin: skinNum,
        mapSkin,
        enemySkin: -1,
        interfaceSkin: -1,
        themeNum: 1,
        setNum: 1,
        gameBoyFilter,
        facing: 1 as const,
      };

      let clipName = 'Mario';
      let label: string | number = 'stand_1';
      let overrideSubClipFrames: Record<string, string | number> | undefined;

      switch (character) {
        case 'mario':
        case 'luigi':
          clipName = 'Mario';
          label = animate ? `walk-${(frame % 3) + 1}_1` : 'stand_1';
          break;
        case 'link':
          clipName = 'Link';
          label = animate ? ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][frame] : 'stand';
          overrideSubClipFrames = { LinkShield: 'side_1' };
          break;
        case 'megaman':
        case 'bass':
          clipName = 'MegaMan';
          label = animate ? `walk-${frame + 1}` : 'stand';
          overrideSubClipFrames = {
            MegaManArm: animate ? `walk-${(frame % 3) + 1}` : 'normal',
            MegaManHead: 'openClosed_1',
          };
          break;
        case 'samus':
          clipName = 'Samus';
          label = animate ? `walk-${(frame % 3) + 1}` : 'stand';
          break;
        case 'simon':
          clipName = 'Simon';
          label = animate ? ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][frame] : 'stand';
          break;
        case 'bill':
          clipName = 'Bill';
          label = 'main';
          overrideSubClipFrames = {
            BillLegs: animate ? ['walk-1', 'walk-2', 'walk-3'][frame % 3] : 'stand',
            BillTorso: 'normal',
          };
          break;
        case 'ryu':
          clipName = 'Ryu';
          label = animate ? ['walkStart', 'walk-2', 'walk-3', 'walkEnd'][frame] : 'standStart';
          break;
        case 'sophia':
          clipName = 'Sophia';
          label = 'main';
          overrideSubClipFrames = {
            SophiaBase: 'horz',
            SophiaFrontWheel: animate ? ['start', 'roll-1', 'roll-3', 'roll-4'][frame % 4] : 'start',
            SophiaBackWheel: animate ? ['start', 'roll-1', 'roll-3', 'roll-4'][frame % 4] : 'start',
          };
          break;
      }

      // Draw centered near bottom inside preview canvas (extracted clips use bottom-center anchor at 2x)
      const scaleFit = size / 64;
      ctx.save();
      ctx.scale(scaleFit, scaleFit);
      assets.drawClipFrame(ctx, clipName, label, 32, 62, {
        ...env,
        hasFeather: false,
        swordExtension: false,
        isAttacking: false,
        isWhipping: false,
        overrideSubClipFrames,
      });
      ctx.restore();

      if (animate) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const unsub = assets.subscribe(() => draw(performance.now()));
    draw(performance.now());
    if (animate) rafId = requestAnimationFrame(draw);

    return () => {
      unsub();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [character, skinNum, mapSkin, gameBoyFilter, size, animate]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="block shrink-0"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}
