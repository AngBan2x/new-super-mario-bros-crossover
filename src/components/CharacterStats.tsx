/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { CHAR_META } from '../data/catalog';
import { CharacterId } from '../types';
import PixelSpritePreview from './PixelSpritePreview';

interface CharacterStatsProps {
  type: CharacterId;
  skinNum: number;
  mapSkin: number;
  gameBoyFilter?: boolean;
  onChangeSkin?: (skinNum: number) => void;
}

export default function CharacterStats({
  type,
  skinNum,
  mapSkin,
  gameBoyFilter = false,
  onChangeSkin,
}: CharacterStatsProps) {
  const meta = CHAR_META[type];
  const activeSkin = meta.defaultSkins.find((s) => s.skinNum === skinNum) || meta.defaultSkins[0];

  const speedRating = Math.min(5, Math.max(2, Math.round(meta.runSpeed / 60)));
  const jumpRating = Math.min(5, Math.max(2, Math.round((meta.jumpPower / meta.gravity) * 11)));
  const powerRating = type === 'bill' || type === 'simon' || type === 'sophia' ? 5 : type === 'link' || type === 'samus' || type === 'ryu' ? 4 : 3;

  const renderMeter = (val: number) => (
    <div className="flex gap-1" aria-label={`${val} out of 5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className={`w-3.5 h-2.5 border border-[#0B0D12] ${
            i < val ? 'bg-[#F5C451]' : 'bg-[#252A38]'
          }`}
        />
      ))}
    </div>
  );

  return (
    <div className="bg-[#141720] border border-[#272C3A] p-4 rounded-md text-left select-none space-y-4">
      <div className="flex items-center gap-3.5 pb-3.5 border-b border-[#272C3A]">
        <div className="w-14 h-14 bg-[#0B0D12] border border-[#272C3A] rounded flex items-center justify-center shrink-0">
          <PixelSpritePreview
            character={type}
            skinNum={skinNum}
            mapSkin={mapSkin}
            gameBoyFilter={gameBoyFilter}
            size={48}
            animate
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[#9BA3B4] font-medium truncate">{meta.originGame}</p>
            <span className="text-[10px] font-mono text-[#F5C451]">{meta.consoleTag}</span>
          </div>
          <h2
            className="text-sm font-arcade tracking-wide truncate mt-1"
            style={{ color: meta.accentColor }}
          >
            {meta.name}
          </h2>
          <p className="text-[11px] text-[#CBD2E0] truncate mt-0.5">{meta.title}</p>
        </div>
      </div>

      {/* Skin Selector */}
      {onChangeSkin && (
        <div className="pb-3.5 border-b border-[#272C3A]">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="hero-skin-select" className="text-xs font-medium text-[#9BA3B4]">
              Character Skin
            </label>
            <span className="text-[10px] font-mono text-[#CBD2E0]">
              {activeSkin?.consoleTag}
            </span>
          </div>
          <select
            id="hero-skin-select"
            value={skinNum}
            onChange={(e) => onChangeSkin(parseInt(e.target.value, 10))}
            className="w-full text-xs bg-[#0B0D12] border border-[#272C3A] text-[#F4F6FA] p-2 rounded outline-none cursor-pointer"
          >
            {meta.defaultSkins.map((sk) => (
              <option key={sk.skinNum} value={sk.skinNum}>
                {sk.name} ({sk.sourceGame})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Meters */}
      <div className="grid grid-cols-1 gap-2 pb-3.5 border-b border-[#272C3A]">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#9BA3B4]">Speed</span>
          {renderMeter(speedRating)}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#9BA3B4]">Jump</span>
          {renderMeter(jumpRating)}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#9BA3B4]">Firepower</span>
          {renderMeter(powerRating)}
        </div>
      </div>

      {/* Abilities */}
      <div className="pb-3.5 border-b border-[#272C3A]">
        <h3 className="text-xs font-semibold text-[#F5C451] mb-2">Abilities</h3>
        <ul className="space-y-1">
          {meta.abilities.map((ab) => (
            <li key={ab} className="text-xs text-[#CBD2E0]">
              {ab}
            </li>
          ))}
        </ul>
      </div>

      {/* Controls */}
      <div>
        <h3 className="text-xs font-semibold text-[#9BA3B4] mb-1.5">Controls</h3>
        <p className="text-xs text-[#E2E8F0] leading-relaxed">{meta.controlsHint}</p>
      </div>
    </div>
  );
}
