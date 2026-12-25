/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Play, Save, Trash2, Upload, Download, Plus, Minus } from 'lucide-react';
import {
  createBlankCustomLevelXml,
  getStoredCellColumn,
  parseLevelDataXml,
  sanitizeSmbcXml,
  serializeAreaToXml,
} from '../engine/levelData';
import { AreaType, ParsedLevel } from '../types';

interface BrushDef {
  token: string;
  label: string;
  color: string;
  short: string;
  category: 'Terrain' | 'Blocks & Items' | 'Pipes & Warps' | 'Enemies' | 'Hazards & Goals' | 'Scenery';
  defaultMod?: string;
}

const BRUSHES: BrushDef[] = [
  { token: '0', label: 'Eraser', color: '#1E293B', short: '.', category: 'Terrain' },
  { token: 'groundNormal', label: 'Ground', color: '#B45309', short: 'GRD', category: 'Terrain' },
  { token: 'groundBlock', label: 'Hard Block', color: '#78350F', short: 'BLK', category: 'Terrain' },
  { token: 'brick', label: 'Brick', color: '#C2410C', short: 'BRK', category: 'Blocks & Items' },
  { token: 'itemBlock', label: '? Block', color: '#F59E0B', short: '?', category: 'Blocks & Items', defaultMod: 'ContainedItem=Mushroom' },
  { token: 'itemBlockInvisible', label: 'Hidden Block', color: '#64748B', short: 'INV', category: 'Blocks & Items', defaultMod: 'ContainedItem=OneUpMushroom&&Invisible' },
  { token: 'coin', label: 'Coin', color: '#FACC15', short: 'C', category: 'Blocks & Items' },
  { token: 'groundPipeTopLeft', label: 'Pipe Top L', color: '#16A34A', short: 'PTL', category: 'Pipes & Warps' },
  { token: 'groundPipeTopRight', label: 'Pipe Top R', color: '#16A34A', short: 'PTR', category: 'Pipes & Warps' },
  { token: 'groundPipeMidLeft', label: 'Pipe Mid L', color: '#15803D', short: 'PML', category: 'Pipes & Warps' },
  { token: 'groundPipeMidRight', label: 'Pipe Mid R', color: '#15803D', short: 'PMR', category: 'Pipes & Warps' },
  { token: 'pipeTransporterGlobalVert', label: 'Pipe Warp Down', color: '#22C55E', short: 'WRP', category: 'Pipes & Warps', defaultMod: 'pTransDest=b&&number=1' },
  { token: 'pipeTransporterGlobalVertEnd', label: 'Pipe Exit', color: '#4ADE80', short: 'EXT', category: 'Pipes & Warps', defaultMod: 'number=1' },
  { token: 'enemyGoomba', label: 'Goomba', color: '#92400E', short: 'GMB', category: 'Enemies' },
  { token: 'enemyKoopaGreen', label: 'Green Koopa', color: '#22C55E', short: 'KPG', category: 'Enemies' },
  { token: 'enemyKoopaRed', label: 'Red Koopa', color: '#EF4444', short: 'KPR', category: 'Enemies' },
  { token: 'enemyWingedKoopaGreen', label: 'Parakoopa G', color: '#10B981', short: 'PKG', category: 'Enemies' },
  { token: 'enemyBeetle', label: 'Buzzy Beetle', color: '#1D4ED8', short: 'BTL', category: 'Enemies' },
  { token: 'enemyHamBro', label: 'Hammer Bro', color: '#15803D', short: 'HMB', category: 'Enemies' },
  { token: 'enemyBowser', label: 'Bowser', color: '#DC2626', short: 'BWS', category: 'Enemies', defaultMod: 'BowserType=Fireball' },
  { token: 'playerStart', label: 'Player Start', color: '#38BDF8', short: 'P1', category: 'Hazards & Goals' },
  { token: 'halfwayPoint', label: 'Checkpoint', color: '#4ADE80', short: 'CP', category: 'Hazards & Goals' },
  { token: 'flagPole', label: 'Flagpole', color: '#22C55E', short: 'FLG', category: 'Hazards & Goals' },
  { token: 'bowserBridge', label: 'Bowser Bridge', color: '#D97706', short: 'BRG', category: 'Hazards & Goals' },
  { token: 'bowserAxe', label: 'Bowser Axe', color: '#FACC15', short: 'AXE', category: 'Hazards & Goals' },
  { token: 'springGreen', label: 'Green Spring', color: '#10B981', short: 'SPR', category: 'Hazards & Goals' },
  { token: 'movingPlatform', label: 'Moving Platform', color: '#F97316', short: 'PLT', category: 'Hazards & Goals', defaultMod: 'type=WaveVertical&&width=3' },
  { token: 'fireBarLeft', label: 'Fire Bar', color: '#EA580C', short: 'FIR', category: 'Hazards & Goals' },
  { token: 'wavesLava', label: 'Lava', color: '#DC2626', short: 'LAV', category: 'Hazards & Goals' },
  { token: 'castleSmall', label: 'Small Castle', color: '#A16207', short: 'CST', category: 'Scenery' },
  { token: 'hillSmall', label: 'Small Hill', color: '#166534', short: 'HIL', category: 'Scenery' },
  { token: 'cloudSingle', label: 'Cloud', color: '#E2E8F0', short: 'CLD', category: 'Scenery' },
];

const CONTAINED_ITEMS = [
  '',
  'Coin',
  'MultiCoin',
  'Mushroom',
  'FireFlower',
  'Star',
  'OneUpMushroom',
  'PoisonMushroom',
  'Vine',
  'Hammer',
  'Clock',
  'Wing',
  'HudsonBee',
];

interface EditableArea {
  id: string;
  type: AreaType;
  tokens: string[][];
}

function parsedLevelToEditable(lv: ParsedLevel): EditableArea[] {
  return lv.areas.map((area) => {
    const h = Math.max(15, area.height || 15);
    const w = Math.max(20, area.width || 60);
    const matrix: string[][] = Array.from({ length: h }, () => Array(w).fill('0'));
    for (let r = 0; r < Math.min(h, area.grid.length); r++) {
      for (const item of area.grid[r]) {
        const c = getStoredCellColumn(item);
        if (c < 0 || c >= w) continue;
        const modParts: string[] = [];
        for (const [k, v] of Object.entries(item.mods)) {
          if (k === '_col' || v === undefined || v === false) continue;
          if (v === true) modParts.push(k);
          else modParts.push(`${k}=${v}`);
        }
        const entry = modParts.length > 0 ? `${item.token}&&${modParts.join('&&')}` : item.token;
        matrix[r][c] = matrix[r][c] !== '0' ? `${matrix[r][c]}()${entry}` : entry;
      }
    }
    return { id: area.id, type: area.type, tokens: matrix };
  });
}

interface LevelEditorProps {
  initialLevel?: ParsedLevel | null;
  customLevels: Map<string, ParsedLevel>;
  onSaveCustomLevel: (levelId: string, xml: string) => void;
  onDeleteCustomLevel: (levelId: string) => void;
  onPlaytestLevel: (parsed: ParsedLevel) => void;
  onClose: () => void;
}

export default function LevelEditor({
  initialLevel,
  customLevels,
  onSaveCustomLevel,
  onDeleteCustomLevel,
  onPlaytestLevel,
  onClose,
}: LevelEditorProps) {
  const starter = useMemo(() => {
    if (initialLevel) return initialLevel;
    const first = customLevels.values().next().value as ParsedLevel | undefined;
    if (first) return first;
    return parseLevelDataXml(createBlankCustomLevelXml('C-1', 60, 15)).get('C-1')!;
  }, [initialLevel, customLevels]);

  const [levelId, setLevelId] = useState(starter.id);
  const [timeLimit, setTimeLimit] = useState(starter.time || 400);
  const [areas, setAreas] = useState<EditableArea[]>(() => parsedLevelToEditable(starter));
  const [activeAreaIdx, setActiveAreaIdx] = useState(0);
  const [selectedBrush, setSelectedBrush] = useState<BrushDef>(BRUSHES[1]);
  const [containedItemMod, setContainedItemMod] = useState<string>('Mushroom');
  const [pipeDestMod, setPipeDestMod] = useState<string>('b');
  const [pipeNumMod, setPipeNumMod] = useState<number>(1);
  const [isPainting, setIsPainting] = useState(false);
  const [xmlModalMode, setXmlModalMode] = useState<'import' | 'export' | null>(null);
  const [xmlDraft, setXmlDraft] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const activeArea = areas[activeAreaIdx] || areas[0];

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage((prev) => (prev === msg ? null : prev)), 2500);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (xmlModalMode) {
        e.preventDefault();
        setXmlModalMode(null);
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')
      ) {
        return;
      }
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, xmlModalMode]);

  const buildComposedToken = (brush: BrushDef): string => {
    if (brush.token === '0') return '0';
    if (brush.token === 'itemBlock' || brush.token === 'brick') {
      if (containedItemMod) return `${brush.token}&&ContainedItem=${containedItemMod}`;
      return brush.token;
    }
    if (brush.token === 'itemBlockInvisible') {
      const ci = containedItemMod || 'Coin';
      return `${brush.token}&&ContainedItem=${ci}&&Invisible`;
    }
    if (brush.token === 'pipeTransporterGlobalVert') {
      return `${brush.token}&&pTransDest=${pipeDestMod}&&number=${pipeNumMod}`;
    }
    if (brush.token === 'pipeTransporterGlobalVertEnd') {
      return `${brush.token}&&number=${pipeNumMod}`;
    }
    return brush.defaultMod ? `${brush.token}&&${brush.defaultMod}` : brush.token;
  };

  const paintCell = (r: number, c: number, erase = false) => {
    setAreas((prev) =>
      prev.map((ar, idx) => {
        if (idx !== activeAreaIdx) return ar;
        const nextTokens = ar.tokens.map((row) => [...row]);
        nextTokens[r][c] = erase ? '0' : buildComposedToken(selectedBrush);
        return { ...ar, tokens: nextTokens };
      })
    );
  };

  const resizeColumns = (delta: number) => {
    setAreas((prev) =>
      prev.map((ar, idx) => {
        if (idx !== activeAreaIdx) return ar;
        const curW = ar.tokens[0]?.length || 60;
        const nextW = Math.max(20, Math.min(220, curW + delta));
        const nextTokens = ar.tokens.map((row) => {
          if (nextW > row.length) return [...row, ...Array(nextW - row.length).fill('0')];
          return row.slice(0, nextW);
        });
        return { ...ar, tokens: nextTokens };
      })
    );
  };

  const addNewArea = () => {
    const nextChar = String.fromCharCode(97 + areas.length);
    const w = 40;
    const h = 15;
    const blank: string[][] = Array.from({ length: h }, (_, r) =>
      Array.from({ length: w }, (_, c) => (r >= h - 2 ? 'groundNormal' : r === h - 3 && c === 4 ? 'pipeTransporterGlobalVert&&pTransDest=a&&number=1' : '0'))
    );
    setAreas((prev) => [...prev, { id: nextChar, type: 'underGround', tokens: blank }]);
    setActiveAreaIdx(areas.length);
  };

  const handleSave = () => {
    const xml = serializeAreaToXml(levelId.trim() || 'C-1', timeLimit, areas, areas[0]?.id || 'a');
    onSaveCustomLevel(levelId.trim() || 'C-1', xml);
    notify(`Saved stage "${levelId.trim() || 'C-1'}"`);
  };

  const handlePlaytest = () => {
    const xml = serializeAreaToXml(levelId.trim() || 'C-1', timeLimit, areas, areas[0]?.id || 'a');
    const parsedMap = parseLevelDataXml(xml);
    const parsed = parsedMap.values().next().value;
    if (parsed) {
      onSaveCustomLevel(parsed.id, xml);
      onPlaytestLevel(parsed);
    }
  };

  const handleExportModal = () => {
    const xml = serializeAreaToXml(levelId.trim() || 'C-1', timeLimit, areas, areas[0]?.id || 'a');
    setXmlDraft(xml);
    setXmlModalMode('export');
  };

  const handleImportConfirm = () => {
    const parsedMap = parseLevelDataXml(sanitizeSmbcXml(xmlDraft));
    const parsed = parsedMap.values().next().value;
    if (!parsed || parsed.areas.length === 0) {
      notify('Could not find valid <LEVEL> / <AREA> XML');
      return;
    }
    setLevelId(parsed.id);
    setTimeLimit(parsed.time || 400);
    setAreas(parsedLevelToEditable(parsed));
    setActiveAreaIdx(0);
    setXmlModalMode(null);
    notify(`Imported XML level "${parsed.id}"`);
  };

  return (
    <div className="bg-[#141720] border border-[#272C3A] rounded-md p-4 space-y-4 select-none">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#272C3A]">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="text-[11px] text-[#9BA3B4] block">Stage ID</label>
            <input
              type="text"
              value={levelId}
              onChange={(e) => setLevelId(e.target.value)}
              className="w-24 bg-[#0B0D12] border border-[#272C3A] rounded px-2 py-1 text-xs font-mono text-[#F5C451]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#9BA3B4] block">Time</label>
            <input
              type="number"
              min={100}
              max={999}
              value={timeLimit}
              onChange={(e) => setTimeLimit(parseInt(e.target.value, 10) || 400)}
              className="w-20 bg-[#0B0D12] border border-[#272C3A] rounded px-2 py-1 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="text-[11px] text-[#9BA3B4] block">Area Type</label>
            <select
              value={activeArea.type}
              onChange={(e) => {
                const nextType = e.target.value as AreaType;
                setAreas((prev) => prev.map((a, idx) => (idx === activeAreaIdx ? { ...a, type: nextType } : a)));
              }}
              className="bg-[#0B0D12] border border-[#272C3A] rounded px-2 py-1 text-xs text-white"
            >
              <option value="normal">Overworld</option>
              <option value="underGround">Underground</option>
              <option value="water">Underwater</option>
              <option value="castle">Castle</option>
              <option value="platform">Sky / Athletic</option>
              <option value="pipeBonus">Pipe Bonus</option>
              <option value="coinHeaven">Coin Heaven</option>
            </select>
          </div>
          <div className="flex items-end gap-1">
            <button
              onClick={() => resizeColumns(-10)}
              title="Shrink Width (-10 cols)"
              className="p-1.5 bg-[#0B0D12] border border-[#272C3A] hover:border-[#9BA3B4] rounded text-xs text-[#CBD2E0]"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono px-2 py-1 text-[#9BA3B4]">
              {activeArea.tokens[0]?.length || 0} cols
            </span>
            <button
              onClick={() => resizeColumns(10)}
              title="Extend Width (+10 cols)"
              className="p-1.5 bg-[#0B0D12] border border-[#272C3A] hover:border-[#9BA3B4] rounded text-xs text-[#CBD2E0]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setXmlDraft('');
              setXmlModalMode('import');
            }}
            className="px-3 py-1.5 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs rounded flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Import XML
          </button>
          <button
            onClick={handleExportModal}
            className="px-3 py-1.5 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs rounded flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export XML
          </button>
          <button
            onClick={handleSave}
            className="px-3 py-1.5 bg-[#1E2330] hover:bg-[#272D3E] border border-[#272C3A] text-xs text-[#4ADE80] rounded flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            onClick={handlePlaytest}
            className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" /> Test Stage
          </button>
          <button
            onClick={onClose}
            className="px-3 py-1.5 bg-[#0B0D12] border border-[#272C3A] text-xs text-[#CBD2E0] hover:text-white rounded"
          >
            ← Back
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="px-3 py-1.5 bg-[#1E2330] border border-[#F5C451] text-xs text-[#F5C451] rounded">
          {statusMessage}
        </div>
      )}

      {/* Area Tabs & Custom Level Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-[#9BA3B4] mr-1">Areas:</span>
          {areas.map((ar, idx) => (
            <button
              key={ar.id}
              onClick={() => setActiveAreaIdx(idx)}
              className={`px-2.5 py-1 text-xs font-mono rounded border ${
                idx === activeAreaIdx
                  ? 'bg-[#1E2330] border-[#F5C451] text-[#F5C451]'
                  : 'bg-[#0B0D12] border-[#272C3A] text-[#9BA3B4] hover:text-white'
              }`}
            >
              Area {ar.id.toUpperCase()}
            </button>
          ))}
          <button
            onClick={addNewArea}
            className="px-2 py-1 text-xs bg-[#0B0D12] border border-[#272C3A] hover:border-[#9BA3B4] text-[#CBD2E0] rounded"
          >
            + Area
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[#9BA3B4]">Saved Drafts:</span>
          {Array.from(customLevels.keys()).map((cid) => (
            <div key={cid} className="inline-flex items-center border border-[#272C3A] rounded bg-[#0B0D12]">
              <button
                onClick={() => {
                  const found = customLevels.get(cid);
                  if (found) {
                    setLevelId(found.id);
                    setTimeLimit(found.time || 400);
                    setAreas(parsedLevelToEditable(found));
                    setActiveAreaIdx(0);
                  }
                }}
                className="px-2 py-1 text-xs font-mono text-[#CBD2E0] hover:text-white"
              >
                {cid}
              </button>
              {customLevels.size > 1 && (
                <button
                  onClick={() => onDeleteCustomLevel(cid)}
                  title={`Delete ${cid}`}
                  className="px-1.5 py-1 text-[#9BA3B4] hover:text-[#E5484D]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Brush Palette & Modifier Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-3 space-y-3 bg-[#0B0D12] border border-[#272C3A] p-3 rounded max-h-[420px] overflow-y-auto">
          <div className="text-xs font-semibold text-[#F5C451]">Tile &amp; Entity Palette</div>
          <div className="grid grid-cols-2 gap-1.5">
            {BRUSHES.map((br) => (
              <button
                key={br.token}
                onClick={() => setSelectedBrush(br)}
                className={`px-2 py-1.5 rounded border text-left text-[11px] flex items-center gap-2 transition-colors ${
                  selectedBrush.token === br.token
                    ? 'border-[#F5C451] bg-[#1E2330] text-white'
                    : 'border-[#272C3A] bg-[#141720] text-[#CBD2E0] hover:border-[#4A536B]'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-sm shrink-0 border border-black/50"
                  style={{ backgroundColor: br.color }}
                />
                <span className="truncate">{br.label}</span>
              </button>
            ))}
          </div>

          {(selectedBrush.token === 'itemBlock' ||
            selectedBrush.token === 'itemBlockInvisible' ||
            selectedBrush.token === 'brick') && (
            <div className="pt-2 border-t border-[#272C3A]">
              <label className="text-[11px] text-[#9BA3B4] block mb-1">Contained Item (&&)</label>
              <select
                value={containedItemMod}
                onChange={(e) => setContainedItemMod(e.target.value)}
                className="w-full bg-[#141720] border border-[#272C3A] text-xs p-1.5 rounded text-white"
              >
                {CONTAINED_ITEMS.map((ci) => (
                  <option key={ci} value={ci}>
                    {ci || 'Empty Brick'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedBrush.token.startsWith('pipeTransporter') && (
            <div className="pt-2 border-t border-[#272C3A] grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-[#9BA3B4] block mb-1">Dest Area</label>
                <input
                  type="text"
                  value={pipeDestMod}
                  onChange={(e) => setPipeDestMod(e.target.value)}
                  className="w-full bg-[#141720] border border-[#272C3A] text-xs p-1 rounded font-mono text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#9BA3B4] block mb-1">Pipe #</label>
                <input
                  type="number"
                  value={pipeNumMod}
                  onChange={(e) => setPipeNumMod(parseInt(e.target.value, 10) || 1)}
                  className="w-full bg-[#141720] border border-[#272C3A] text-xs p-1 rounded font-mono text-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Scrollable 2D Tile Canvas Grid */}
        <div
          className="lg:col-span-9 bg-[#0B0D12] border border-[#272C3A] rounded p-2 overflow-x-auto"
          onMouseUp={() => setIsPainting(false)}
          onMouseLeave={() => setIsPainting(false)}
        >
          <div className="inline-block">
            {activeArea.tokens.map((row, r) => (
              <div key={r} className="flex">
                {row.map((cell, c) => {
                  const baseTok = cell.split('()')[0].split('&&')[0];
                  const matched = BRUSHES.find((b) => b.token === baseTok);
                  return (
                    <div
                      key={`${r}-${c}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsPainting(true);
                        paintCell(r, c, e.button === 2);
                      }}
                      onMouseEnter={(e) => {
                        if (isPainting) paintCell(r, c, e.buttons === 2);
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      title={`(${c},${r}): ${cell}`}
                      className="w-6 h-6 border border-[#1E293B]/60 flex items-center justify-center text-[8px] font-mono cursor-crosshair shrink-0"
                      style={{
                        backgroundColor:
                          baseTok === '0'
                            ? activeArea.type === 'underGround' || activeArea.type === 'castle'
                              ? '#090D16'
                              : '#1D4ED8'
                            : matched?.color || '#475569',
                        color: '#FFFFFF',
                      }}
                    >
                      {baseTok === '0' ? '' : matched?.short || baseTok.slice(0, 3).toUpperCase()}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#9BA3B4] mt-2">
            Left-click drag to paint tiles, pipes, items, and enemies. Right-click to erase.
          </p>
        </div>
      </div>

      {/* XML Import / Export Modal */}
      {xmlModalMode && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
          <div className="bg-[#141720] border border-[#272C3A] rounded-md p-5 max-w-2xl w-full space-y-3">
            <h3 className="text-sm font-arcade text-[#F5C451]">
              {xmlModalMode === 'import' ? 'Import SMBC Level XML' : 'Export SMBC Level XML'}
            </h3>
            <textarea
              value={xmlDraft}
              onChange={(e) => setXmlDraft(e.target.value)}
              readOnly={xmlModalMode === 'export'}
              rows={14}
              placeholder="<LEVELDATA><LEVEL ID='1-1' ...>"
              className="w-full bg-[#0B0D12] border border-[#272C3A] rounded p-3 text-[11px] font-mono text-[#E2E8F0] outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setXmlModalMode(null)}
                className="px-4 py-1.5 bg-[#1E2330] border border-[#272C3A] text-xs rounded text-[#CBD2E0]"
              >
                Close
              </button>
              {xmlModalMode === 'import' ? (
                <button
                  onClick={handleImportConfirm}
                  className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                >
                  Load into Editor
                </button>
              ) : (
                <button
                  onClick={() => {
                    void navigator.clipboard?.writeText(xmlDraft);
                    notify('XML copied to clipboard');
                  }}
                  className="px-4 py-1.5 bg-[#D94814] hover:bg-[#B83B0E] text-white text-xs font-semibold rounded"
                >
                  Copy XML
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
