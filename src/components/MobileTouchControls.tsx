/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { InputSnapshot } from '../engine/input';
import { soundManager } from '../utils/audio';

interface MobileTouchControlsProps {
  visible: boolean;
  virtualButtonsRef: React.MutableRefObject<Partial<InputSnapshot>>;
}

type DirectionAction = 'left' | 'right' | 'up' | 'down';
type FaceAction = 'attack' | 'jump' | 'run' | 'select' | 'start';

export function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const touchPts = typeof navigator !== 'undefined' ? navigator.maxTouchPoints > 0 : false;
  return coarse || touchPts;
}

export function useAutoTouchControlsEnabled(manualOverride: boolean | null): boolean {
  const [autoDetected, setAutoDetected] = useState<boolean>(() => isCoarsePointerDevice());

  useEffect(() => {
    const mq = window.matchMedia?.('(pointer: coarse)');
    const onMqChange = () => {
      if (mq?.matches) setAutoDetected(true);
    };
    const onFirstTouch = () => {
      setAutoDetected(true);
    };
    mq?.addEventListener?.('change', onMqChange);
    window.addEventListener('touchstart', onFirstTouch, { passive: true, once: true });
    return () => {
      mq?.removeEventListener?.('change', onMqChange);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  return manualOverride !== null ? manualOverride : autoDetected;
}

function computeDPadDirections(
  clientX: number,
  clientY: number,
  rect: DOMRect
): Record<DirectionAction, boolean> {
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const rx = Math.max(1, rect.width / 2);
  const ry = Math.max(1, rect.height / 2);
  const nx = (clientX - cx) / rx;
  const ny = (clientY - cy) / ry;
  const dead = 0.22;
  return {
    left: nx < -dead,
    right: nx > dead,
    up: ny < -dead,
    down: ny > dead,
  };
}

export default function MobileTouchControls({
  visible,
  virtualButtonsRef,
}: MobileTouchControlsProps) {
  const dpadRef = useRef<HTMLDivElement>(null);
  const dpadPointerIdRef = useRef<number | null>(null);
  const facePointersRef = useRef<Map<number, FaceAction>>(new Map());

  const [activeDirs, setActiveDirs] = useState<Record<DirectionAction, boolean>>({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const [activeFace, setActiveFace] = useState<Record<FaceAction, boolean>>({
    attack: false,
    jump: false,
    run: false,
    select: false,
    start: false,
  });

  const syncDirectionState = useCallback(
    (nextDirs: Record<DirectionAction, boolean>) => {
      virtualButtonsRef.current.left = nextDirs.left;
      virtualButtonsRef.current.right = nextDirs.right;
      virtualButtonsRef.current.up = nextDirs.up;
      virtualButtonsRef.current.down = nextDirs.down;
      setActiveDirs(nextDirs);
    },
    [virtualButtonsRef]
  );

  const syncFaceState = useCallback(() => {
    const held = new Set(facePointersRef.current.values());
    const next: Record<FaceAction, boolean> = {
      attack: held.has('attack'),
      jump: held.has('jump'),
      run: held.has('run'),
      select: held.has('select'),
      start: held.has('start'),
    };
    virtualButtonsRef.current.attack = next.attack;
    virtualButtonsRef.current.jump = next.jump;
    virtualButtonsRef.current.run = next.run;
    virtualButtonsRef.current.select = next.select;
    virtualButtonsRef.current.start = next.start;
    setActiveFace(next);
  }, [virtualButtonsRef]);

  useEffect(() => {
    if (visible) return;
    dpadPointerIdRef.current = null;
    facePointersRef.current.clear();
    virtualButtonsRef.current = {};
    setActiveDirs({ left: false, right: false, up: false, down: false });
    setActiveFace({ attack: false, jump: false, run: false, select: false, start: false });
  }, [visible, virtualButtonsRef]);

  if (!visible) return null;

  const handleDpadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    soundManager.unlock();
    dpadPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    syncDirectionState(computeDPadDirections(e.clientX, e.clientY, rect));
  };

  const handleDpadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    syncDirectionState(computeDPadDirections(e.clientX, e.clientY, rect));
  };

  const handleDpadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    dpadPointerIdRef.current = null;
    syncDirectionState({ left: false, right: false, up: false, down: false });
  };

  const bindFaceButton = (action: FaceAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      soundManager.unlock();
      e.currentTarget.setPointerCapture(e.pointerId);
      facePointersRef.current.set(e.pointerId, action);
      syncFaceState();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      facePointersRef.current.delete(e.pointerId);
      syncFaceState();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      facePointersRef.current.delete(e.pointerId);
      syncFaceState();
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (facePointersRef.current.has(e.pointerId)) {
        facePointersRef.current.delete(e.pointerId);
        syncFaceState();
      }
    },
  });

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5 select-none"
      aria-label="Touch Controls"
    >
      {/* Top-Left Utility Buttons (Pause & Select) */}
      <div className="flex items-start justify-start gap-2">
        <button
          type="button"
          {...bindFaceButton('select')}
          className={`pointer-events-auto touch-none min-w-[54px] min-h-[44px] px-3 rounded-md border text-[11px] font-semibold tracking-wider transition-transform active:scale-95 ${
            activeFace.select
              ? 'bg-[#F5C451] text-black border-white'
              : 'bg-black/65 text-white border-white/25'
          }`}
        >
          SELECT
        </button>
        <button
          type="button"
          {...bindFaceButton('start')}
          className={`pointer-events-auto touch-none min-w-[54px] min-h-[44px] px-3 rounded-md border text-[11px] font-semibold tracking-wider transition-transform active:scale-95 ${
            activeFace.start
              ? 'bg-[#F5C451] text-black border-white'
              : 'bg-black/65 text-white border-white/25'
          }`}
        >
          PAUSE
        </button>
      </div>

      {/* Bottom Thumb Zones */}
      <div className="flex items-end justify-between gap-4 pb-1">
        {/* Left D-Pad */}
        <div
          ref={dpadRef}
          onPointerDown={handleDpadDown}
          onPointerMove={handleDpadMove}
          onPointerUp={handleDpadUp}
          onPointerCancel={handleDpadUp}
          onLostPointerCapture={handleDpadUp}
          role="group"
          aria-label="Directional Pad"
          className="pointer-events-auto touch-none relative w-[148px] h-[148px] grid grid-cols-3 grid-rows-3 gap-1"
        >
          <div />
          <div
            className={`min-w-[44px] min-h-[44px] rounded-md border flex items-center justify-center text-xs font-bold ${
              activeDirs.up
                ? 'bg-[#F5C451] text-black border-white'
                : 'bg-black/65 text-white/90 border-white/25'
            }`}
          >
            UP
          </div>
          <div />
          <div
            className={`min-w-[44px] min-h-[44px] rounded-md border flex items-center justify-center text-xs font-bold ${
              activeDirs.left
                ? 'bg-[#F5C451] text-black border-white'
                : 'bg-black/65 text-white/90 border-white/25'
            }`}
          >
            L
          </div>
          <div className="min-w-[44px] min-h-[44px] rounded-md bg-black/50 border border-white/15" />
          <div
            className={`min-w-[44px] min-h-[44px] rounded-md border flex items-center justify-center text-xs font-bold ${
              activeDirs.right
                ? 'bg-[#F5C451] text-black border-white'
                : 'bg-black/65 text-white/90 border-white/25'
            }`}
          >
            R
          </div>
          <div />
          <div
            className={`min-w-[44px] min-h-[44px] rounded-md border flex items-center justify-center text-xs font-bold ${
              activeDirs.down
                ? 'bg-[#F5C451] text-black border-white'
                : 'bg-black/65 text-white/90 border-white/25'
            }`}
          >
            DN
          </div>
          <div />
        </div>

        {/* Right Action Pad */}
        <div className="pointer-events-none flex flex-col items-end gap-2">
          <button
            type="button"
            {...bindFaceButton('run')}
            className={`pointer-events-auto touch-none min-w-[60px] min-h-[46px] px-3 rounded-lg border text-[11px] font-bold tracking-wider transition-transform active:scale-95 ${
              activeFace.run
                ? 'bg-[#F5C451] text-black border-white'
                : 'bg-black/65 text-white border-white/25'
            }`}
          >
            SPC
          </button>
          <div className="flex items-end gap-3">
            <button
              type="button"
              {...bindFaceButton('attack')}
              className={`pointer-events-auto touch-none min-w-[60px] min-h-[60px] rounded-xl border-2 flex flex-col items-center justify-center leading-tight transition-transform active:scale-95 ${
                activeFace.attack
                  ? 'bg-[#D94814] text-white border-[#F5C451]'
                  : 'bg-black/70 text-white border-white/30'
              }`}
            >
              <span className="text-sm font-bold">B</span>
              <span className="text-[10px] text-white/80">ATK</span>
            </button>
            <button
              type="button"
              {...bindFaceButton('jump')}
              className={`pointer-events-auto touch-none min-w-[60px] min-h-[60px] -translate-y-2 rounded-xl border-2 flex flex-col items-center justify-center leading-tight transition-transform active:scale-95 ${
                activeFace.jump
                  ? 'bg-[#D94814] text-white border-[#F5C451]'
                  : 'bg-black/70 text-white border-white/30'
              }`}
            >
              <span className="text-sm font-bold">A</span>
              <span className="text-[10px] text-white/80">JMP</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
