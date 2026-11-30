/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ActionMappings, GamepadMappings } from '../types';
import { getConnectedGamepads, ConnectedGamepadInfo } from '../utils/gamepad';
import { Gamepad, Keyboard, Check, RefreshCw, X } from 'lucide-react';

interface GamepadMapperProps {
  keyMappings: ActionMappings;
  gamepadMappings: GamepadMappings;
  onUpdateKeys: (keys: ActionMappings) => void;
  onUpdateGamepad: (gamepad: GamepadMappings) => void;
  onClose: () => void;
}

export default function GamepadMapper({
  keyMappings,
  gamepadMappings,
  onUpdateKeys,
  onUpdateGamepad,
  onClose
}: GamepadMapperProps) {
  const [activeTab, setActiveTab] = useState<'keyboard' | 'gamepad'>('keyboard');
  const [gamepads, setGamepads] = useState<ConnectedGamepadInfo[]>([]);
  const [listeningAction, setListeningAction] = useState<string | null>(null);
  const [listeningSource, setListeningSource] = useState<'keyboard' | 'gamepad' | null>(null);

  useEffect(() => {
    const checkGamepads = () => setGamepads(getConnectedGamepads());
    checkGamepads();
    const interval = setInterval(checkGamepads, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !listeningAction) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [listeningAction, onClose]);

  useEffect(() => {
    if (listeningSource !== 'keyboard' || !listeningAction) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.code === 'Escape') {
        setListeningAction(null);
        setListeningSource(null);
        return;
      }
      onUpdateKeys({ ...keyMappings, [listeningAction]: e.code });
      setListeningAction(null);
      setListeningSource(null);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [listeningAction, listeningSource, keyMappings, onUpdateKeys]);

  useEffect(() => {
    if (listeningSource !== 'gamepad' || !listeningAction) return;

    let animFrame: number;
    const pollGamepadButtons = () => {
      const activeGamepads = navigator.getGamepads();
      for (const gp of activeGamepads) {
        if (!gp) continue;
        for (let i = 0; i < gp.buttons.length; i++) {
          if (gp.buttons[i].pressed) {
            onUpdateGamepad({ ...gamepadMappings, [listeningAction]: i });
            setListeningAction(null);
            setListeningSource(null);
            return;
          }
        }
      }
      animFrame = requestAnimationFrame(pollGamepadButtons);
    };

    animFrame = requestAnimationFrame(pollGamepadButtons);
    return () => cancelAnimationFrame(animFrame);
  }, [listeningAction, listeningSource, gamepadMappings, onUpdateGamepad]);

  const resetToDefaultKeyboard = () => {
    onUpdateKeys({
      left: 'ArrowLeft',
      right: 'ArrowRight',
      up: 'ArrowUp',
      down: 'ArrowDown',
      jump: 'KeyX',
      attack: 'KeyZ',
      run: 'ShiftLeft',
      start: 'Enter',
      select: 'Tab'
    });
  };

  const resetToDefaultGamepad = () => {
    onUpdateGamepad({
      left: 14,
      right: 15,
      up: 12,
      down: 13,
      jump: 0,
      attack: 2,
      run: 1,
      start: 9,
      select: 8
    });
  };

  const actionLabels: Record<string, string> = {
    left: 'Move Left',
    right: 'Move Right',
    up: 'Aim Up / Enter Pipe',
    down: 'Crouch / Morph / Warp Pipe',
    jump: 'Jump / Slide',
    attack: 'Attack / Shoot',
    run: 'Sprint / Dash',
    start: 'Pause / Confirm',
    select: 'Hero Select'
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <div className="bg-[#141720] border border-[#272C3A] w-full max-w-lg p-6 rounded-md shadow-2xl relative">
        <div className="flex items-center justify-between pb-4 border-b border-[#272C3A]">
          <h2 className="text-sm font-arcade text-[#F5C451] tracking-wide">
            Controls
          </h2>
          <button
            onClick={onClose}
            aria-label="Close controls"
            className="p-1.5 rounded text-[#9BA3B4] hover:text-white hover:bg-[#1E2330] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2 p-1 bg-[#0B0D12] rounded mt-4 mb-5 border border-[#272C3A]">
          <button
            onClick={() => { setActiveTab('keyboard'); setListeningAction(null); }}
            className={`flex-1 py-2 px-3 rounded text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'keyboard'
                ? 'bg-[#1E2330] text-[#F4F6FA]'
                : 'text-[#9BA3B4] hover:text-white'
            }`}
          >
            <Keyboard className="w-4 h-4" /> Keyboard
          </button>
          <button
            onClick={() => { setActiveTab('gamepad'); setListeningAction(null); }}
            className={`flex-1 py-2 px-3 rounded text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'gamepad'
                ? 'bg-[#1E2330] text-[#F4F6FA]'
                : 'text-[#9BA3B4] hover:text-white'
            }`}
          >
            <Gamepad className="w-4 h-4" /> Gamepad
          </button>
        </div>

        {listeningAction && (
          <div className="bg-[#0B0D12]/95 absolute inset-0 flex flex-col items-center justify-center rounded-md p-6 z-10 text-center border border-[#F5C451]">
            <p className="text-[#F5C451] text-sm font-arcade mb-3">Press New Input</p>
            <p className="text-[#CBD2E0] text-sm mb-4">
              Waiting for {listeningSource === 'keyboard' ? 'keyboard key' : 'gamepad button'} for:
            </p>
            <p className="text-[#F4F6FA] text-base font-semibold py-2 px-5 bg-[#141720] border border-[#272C3A] rounded">
              {actionLabels[listeningAction]}
            </p>
            <button
              onClick={() => { setListeningAction(null); setListeningSource(null); }}
              className="mt-6 text-xs text-[#9BA3B4] hover:text-white underline"
            >
              Cancel
            </button>
          </div>
        )}

        {activeTab === 'keyboard' && (
          <div>
            <div className="max-h-[300px] overflow-y-auto pr-1 space-y-2">
              {Object.keys(keyMappings).map((action) => {
                const act = action as keyof ActionMappings;
                return (
                  <div
                    key={action}
                    className="flex justify-between items-center bg-[#0B0D12] px-3 py-2 rounded border border-[#272C3A]"
                  >
                    <span className="text-xs font-medium text-[#F4F6FA]">
                      {actionLabels[act]}
                    </span>
                    <button
                      onClick={() => {
                        setListeningAction(act);
                        setListeningSource('keyboard');
                      }}
                      className="bg-[#141720] hover:bg-[#1E2330] border border-[#3A4154] text-[#F5C451] text-xs font-mono font-bold px-3 py-1.5 rounded min-w-[120px] transition-colors"
                    >
                      {keyMappings[act]}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <button
                onClick={resetToDefaultKeyboard}
                className="w-full py-2 px-4 text-xs border border-[#272C3A] hover:border-[#9BA3B4] text-[#CBD2E0] rounded font-medium transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reset Keyboard Defaults
              </button>
            </div>
          </div>
        )}

        {activeTab === 'gamepad' && (
          <div>
            <div className="bg-[#0B0D12] p-3 rounded mb-4 border border-[#272C3A]">
              <div className="text-xs font-semibold text-[#F4F6FA]">
                {gamepads.length > 0
                  ? `${gamepads.length} Controller Connected`
                  : 'No Controller Detected'}
              </div>
              <div className="text-xs text-[#9BA3B4] truncate mt-1">
                {gamepads.length > 0
                  ? gamepads[0].id
                  : 'Plug in a controller and press any button to wake it.'}
              </div>
            </div>

            <div className="max-h-[230px] overflow-y-auto pr-1 space-y-2">
              {Object.keys(gamepadMappings).map((action) => {
                const act = action as keyof GamepadMappings;
                return (
                  <div
                    key={action}
                    className="flex justify-between items-center bg-[#0B0D12] px-3 py-2 rounded border border-[#272C3A]"
                  >
                    <span className="text-xs font-medium text-[#F4F6FA]">
                      {actionLabels[act]}
                    </span>
                    <button
                      disabled={gamepads.length === 0}
                      onClick={() => {
                        setListeningAction(act);
                        setListeningSource('gamepad');
                      }}
                      className="bg-[#141720] hover:bg-[#1E2330] disabled:opacity-40 border border-[#3A4154] text-[#F5C451] text-xs font-mono font-bold px-3 py-1.5 rounded min-w-[120px] transition-colors"
                    >
                      Button {gamepadMappings[act]}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-4">
              <button
                onClick={resetToDefaultGamepad}
                className="w-full py-2 px-4 text-xs border border-[#272C3A] hover:border-[#9BA3B4] text-[#CBD2E0] rounded font-medium transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reset Gamepad Defaults
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-[#272C3A] flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-[#D94814] hover:bg-[#B83B0E] text-white font-semibold rounded text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Check className="w-4 h-4" /> Done
          </button>
        </div>
      </div>
    </div>
  );
}
