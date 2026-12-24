/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import smbCampaignUrl from '../../assets/documents/levelDataSmb.xml?url';
import lostLevelsCampaignUrl from '../../assets/documents/levelDataLostLevels.xml?url';
import specialCampaignUrl from '../../assets/documents/levelDataSpecial.xml?url';
import {
  AreaType,
  CampaignId,
  CellTokenItem,
  CharacterId,
  Difficulty,
  ParsedArea,
  ParsedLevel,
  TileData,
  TileKind,
  TokenModifiers,
} from '../types';

const xmlCache = new Map<string, Map<string, ParsedLevel>>();

const CUSTOM_LEVELS_STORAGE_KEY = 'smbc_custom_levels_v1';

/**
 * Sanitize SMBC XML strings where raw `&&` may be unescaped in custom files
 * while preserving already escaped `&amp;&amp;`.
 */
export function sanitizeSmbcXml(rawXml: string): string {
  return rawXml.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#)/g, '&amp;');
}

function parseModifiers(parts: string[]): TokenModifiers {
  const mods: TokenModifiers = {};
  for (const part of parts) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = (eq >= 0 ? part.slice(0, eq) : part).trim();
    const val = eq >= 0 ? part.slice(eq + 1).trim() : '';

    switch (key) {
      case 'ContainedItem':
        mods.ContainedItem = val;
        break;
      case 'HideOnDifficulties':
        mods.HideOnDifficulties = val.toLowerCase();
        break;
      case 'WideCharacter':
        mods.WideCharacter = val as 'Hide' | 'Show';
        break;
      case 'BadSwimmer':
        mods.BadSwimmer = val as 'Hide' | 'Show';
        break;
      case 'charHorz':
        mods.charHorz = val as 'Hide' | 'Show';
        break;
      case 'charVert':
        mods.charVert = val as 'Hide' | 'Show';
        break;
      case 'Invisible':
        mods.Invisible = true;
        break;
      case 'shiftRight':
        mods.shiftRight = true;
        break;
      case 'shiftUp':
        mods.shiftUp = true;
        break;
      case 'pTransDest':
        mods.pTransDest = val;
        break;
      case 'BowserType':
        mods.BowserType = val as 'Fireball' | 'FireballHammer' | 'Hammer';
        break;
      case 'poorBowserFighter':
        mods.poorBowserFighter = true;
        break;
      case 'number':
        mods.number = parseInt(val, 10) || 0;
        break;
      case 'type':
        mods.type = val;
        break;
      case 'width':
        mods.width = parseInt(val, 10) || 3;
        break;
    }
  }
  return mods;
}

function parseCellToken(cellText: string): CellTokenItem[] {
  const trimmed = cellText.trim();
  if (!trimmed || trimmed === '0') return [];

  const subTokens = trimmed.split('()').filter(Boolean);
  const items: CellTokenItem[] = [];
  for (const sub of subTokens) {
    const parts = sub.split('&&');
    const token = parts[0].trim();
    if (!token || token === '0') continue;
    const mods = parseModifiers(parts.slice(1));
    items.push({ token, mods });
  }
  return items;
}

export function parseLevelDataXml(xmlText: string): Map<string, ParsedLevel> {
  const sanitized = sanitizeSmbcXml(xmlText);
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'text/xml');
  const parseError = doc.getElementsByTagName('parsererror')[0];
  if (parseError) {
    throw new Error(`Invalid SMBC level XML: ${parseError.textContent?.trim() || 'XML parser error'}`);
  }
  const map = new Map<string, ParsedLevel>();

  const levelEls = doc.getElementsByTagName('LEVEL');
  for (let i = 0; i < levelEls.length; i++) {
    const lvEl = levelEls[i];
    const id = lvEl.getAttribute('ID') || `1-${i + 1}`;
    const time = parseInt(lvEl.getAttribute('TIME') || '400', 10) || 400;
    const mainArea = lvEl.getAttribute('MAIN_AREA') || 'a';
    const hwArea = lvEl.getAttribute('HW_AREA') || mainArea;
    const lockedCp = (lvEl.getAttribute('LOCKED_CP') || '').toLowerCase() === 'true';

    const areas: ParsedArea[] = [];
    const areaEls = lvEl.getElementsByTagName('AREA');
    for (let j = 0; j < areaEls.length; j++) {
      const arEl = areaEls[j];
      const areaId = arEl.getAttribute('ID') || 'a';
      const areaType = (arEl.getAttribute('TYPE') || 'normal') as AreaType;
      const music = arEl.getAttribute('MUSIC') || '';
      const mapEl = arEl.getElementsByTagName('MAP')[0];
      const mapStr = mapEl?.textContent || '';

      const rawRows = mapStr
        .split('],')
        .map((r) => r.trim().replace(/\]$/, '').trim())
        .filter((r) => r.length > 0);

      const grid: CellTokenItem[][][] = [];
      // NOTE: grid is [row][col] -> CellTokenItem[]
      // Wait: ParsedArea['grid'] is CellTokenItem[][] (one array per row? No, grid[row][col] = CellTokenItem[] -> let's store first or serialize cleanly).
      // Let's keep ParsedArea.grid as CellTokenItem[][] where each cell holds a comma/paren joined stack? No, let's adjust or store CellTokenItem[] per cell cleanly!
      const parsedGrid: CellTokenItem[][] = [];
      let maxWidth = 0;

      for (let r = 0; r < rawRows.length; r++) {
        const cells = rawRows[r].split(',');
        if (cells.length > maxWidth) maxWidth = cells.length;
        const rowCells: CellTokenItem[] = [];
        for (let c = 0; c < cells.length; c++) {
          const stack = parseCellToken(cells[c]);
          // Flatten stacked tokens into same row? Better: encode stack index or keep multi-items!
          // Wait: let's look at ParsedArea type: if grid is CellTokenItem[][] (row -> col -> first item? No, many cells have 2-3 stacked items like hillMedium()castleSmall!).
          // Let's store all items in CellTokenItem with col/row, OR make ParsedArea include `cells: CellTokenItem[][][]` via helper!
          if (stack.length > 0) {
            for (const st of stack) {
              rowCells.push({ ...st, mods: { ...st.mods, _col: c } as TokenModifiers & { _col?: number } });
            }
          }
        }
        parsedGrid.push(rowCells);
      }
      void grid;

      areas.push({
        id: areaId,
        type: areaType,
        music,
        width: maxWidth,
        height: rawRows.length || 15,
        grid: parsedGrid,
      });
    }

    map.set(id, { id, time, mainArea, hwArea, lockedCp, areas });
  }

  return map;
}

export async function loadCampaignLevels(campaignId: CampaignId): Promise<Map<string, ParsedLevel>> {
  if (campaignId === 'custom') {
    return loadCustomLevels();
  }
  const existing = xmlCache.get(campaignId);
  if (existing) return existing;

  const urlMap: Record<Exclude<CampaignId, 'custom'>, string> = {
    smb: smbCampaignUrl,
    lostLevels: lostLevelsCampaignUrl,
    special: specialCampaignUrl,
  };

  const res = await fetch(urlMap[campaignId]);
  if (!res.ok) {
    throw new Error(`Failed loading campaign XML (${res.status}): ${urlMap[campaignId]}`);
  }
  const text = await res.text();
  if (text.trimStart().startsWith('<!doctype') || text.trimStart().startsWith('<html')) {
    throw new Error(`Campaign XML missing (received HTML fallback): ${urlMap[campaignId]}`);
  }
  const parsed = parseLevelDataXml(text);
  if (parsed.size === 0) {
    throw new Error(`Campaign XML contains no levels: ${urlMap[campaignId]}`);
  }
  xmlCache.set(campaignId, parsed);
  return parsed;
}

export function loadCustomLevels(): Map<string, ParsedLevel> {
  const map = new Map<string, ParsedLevel>();
  try {
    const raw = localStorage.getItem(CUSTOM_LEVELS_STORAGE_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Array<{ id: string; xml: string }>;
      for (const entry of list) {
        const parsed = parseLevelDataXml(entry.xml);
        parsed.forEach((lv, key) => {
          lv.rawXml = entry.xml;
          map.set(key || entry.id, lv);
        });
      }
    }
  } catch {
    // ignore storage errors
  }

  if (map.size === 0) {
    const starterXml = createBlankCustomLevelXml('C-1');
    const parsed = parseLevelDataXml(starterXml);
    parsed.forEach((lv, k) => {
      lv.rawXml = starterXml;
      map.set(k, lv);
    });
  }
  return map;
}

export function saveCustomLevelXml(levelId: string, xml: string): void {
  try {
    const raw = localStorage.getItem(CUSTOM_LEVELS_STORAGE_KEY);
    const list: Array<{ id: string; xml: string }> = raw ? JSON.parse(raw) : [];
    const idx = list.findIndex((item) => item.id === levelId);
    if (idx >= 0) list[idx] = { id: levelId, xml };
    else list.push({ id: levelId, xml });
    localStorage.setItem(CUSTOM_LEVELS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function deleteCustomLevel(levelId: string): void {
  try {
    const raw = localStorage.getItem(CUSTOM_LEVELS_STORAGE_KEY);
    if (!raw) return;
    const list: Array<{ id: string; xml: string }> = JSON.parse(raw);
    const next = list.filter((item) => item.id !== levelId);
    localStorage.setItem(CUSTOM_LEVELS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function createBlankCustomLevelXml(levelId = 'C-1', width = 60, height = 15): string {
  const rows: string[] = [];
  for (let r = 0; r < height; r++) {
    const cols: string[] = [];
    for (let c = 0; c < width; c++) {
      if (r === height - 3 && c === 3) {
        cols.push('playerStart');
      } else if (r === height - 3 && c === width - 8) {
        cols.push('flagPole');
      } else if (r === height - 3 && c === width - 4) {
        cols.push('castleSmall');
      } else if (r >= height - 2) {
        cols.push('groundNormal');
      } else if (r === height - 6 && (c === 12 || c === 16)) {
        cols.push('itemBlock&amp;&amp;ContainedItem=Mushroom');
      } else if (r === height - 6 && (c === 13 || c === 14 || c === 15)) {
        cols.push('brick');
      } else if (r === height - 3 && (c === 18 || c === 28)) {
        cols.push('enemyGoomba');
      } else {
        cols.push('0');
      }
    }
    rows.push(cols.join(','));
  }
  return `<LEVELDATA>\n  <LEVEL ID="${levelId}" TIME="400" MAIN_AREA="a" HW_AREA="a" LOCKED_CP="False">\n    <AREA ID="a" TYPE="normal">\n      <MAP>${rows.join('],\n')}</MAP>\n    </AREA>\n  </LEVEL>\n</LEVELDATA>`;
}

/** Determine whether a token should spawn given difficulty + character traits (AS3 Level.as). */
export function shouldSpawnWithModifiers(
  mods: TokenModifiers,
  difficulty: Difficulty,
  charId: CharacterId
): boolean {
  if (mods.HideOnDifficulties && mods.HideOnDifficulties.includes(difficulty)) {
    return false;
  }

  const isWide = charId === 'sophia';
  const isBadSwimmer = charId === 'sophia' || charId === 'bill';
  const usesHorz = charId === 'mario' || charId === 'luigi' || charId === 'megaman' || charId === 'samus' || charId === 'bill' || charId === 'ryu' || charId === 'sophia';
  const usesVert = charId === 'bill' || charId === 'samus' || charId === 'sophia' || charId === 'bass';

  if (mods.WideCharacter === 'Hide' && isWide) return false;
  if (mods.WideCharacter === 'Show' && !isWide) return false;
  if (mods.BadSwimmer === 'Hide' && isBadSwimmer) return false;
  if (mods.BadSwimmer === 'Show' && !isBadSwimmer) return false;
  if (mods.charHorz === 'Hide' && usesHorz) return false;
  if (mods.charHorz === 'Show' && !usesHorz) return false;
  if (mods.charVert === 'Hide' && usesVert) return false;
  if (mods.charVert === 'Show' && !usesVert) return false;

  return true;
}

/** Convert an XML token to its base TileKind if it is solid/fluid tile geometry. */
export function tokenToTileKind(token: string): TileKind | null {
  switch (token) {
    case 'groundNormal':
    case 'groundWideNormal':
    case 'groundSinglePiece':
    case 'groundRail':
    case 'groundMushroom':
    case 'groundMushroomSinLft':
    case 'groundMushroomSinRht':
    case 'groundCoral':
      return 'ground';
    case 'groundBlock':
    case 'boxGray':
    case 'groundFlagPoleBlock':
    case 'fireBarLeft':
    case 'fireBarRight':
    case 'fireBarLongLeft':
    case 'fireBarLongRight':
      return 'hard';
    case 'brick':
      return 'brick';
    case 'itemBlock':
    case 'itemBlockInvisible':
      return 'qblock';
    case 'bowserBridge':
      return 'bridge';
    case 'groundBillBlasterTop':
    case 'groundBillBlasterMiddle':
    case 'groundBillBlasterBottom':
      return 'blaster';
    case 'groundPipeTopLeft':
      return 'pipe_tl';
    case 'groundPipeTopRight':
      return 'pipe_tr';
    case 'groundPipeMidLeft':
    case 'groundPipeBottomLeft':
    case 'groundPipeIntBottom':
    case 'groundPipeIntTop':
    case 'groundPipeIntRightBottom':
    case 'groundPipeIntRightTop':
      return 'pipe_bl';
    case 'groundPipeMidRight':
    case 'groundPipeBottomRight':
      return 'pipe_br';
    case 'groundPipeEndLeftTop':
    case 'groundPipeEndLeftBottom':
    case 'groundPipeMidLeftSide':
      return 'pipe_hl';
    case 'groundPipeEndRightTop':
    case 'groundPipeEndRightBottom':
    case 'groundPipeMidRightSide':
      return 'pipe_hr';
    case 'wavesLava':
      return 'lava';
    default:
      return null;
  }
}

/** 8-neighbor auto-tiling variant resolver matching AS3 SimpleGround.as / GroundTheme. */
export function resolveGroundAutoTile(
  tiles: TileData[][],
  row: number,
  col: number,
  rows: number,
  cols: number
): string {
  const tile = tiles[row]?.[col];
  if (!tile) return 'groundBlock';

  const t = tile.token;
  if (t === 'boxGray') return 'boxGray';
  if (t === 'groundFlagPoleBlock') return 'groundFlagPoleBlock';
  if (t === 'groundSinglePiece') return 'groundSinglePiece';
  if (t === 'groundBlock') return 'groundBlock';
  if (t === 'groundBillBlasterTop') return 'canonTop';
  if (t === 'groundBillBlasterMiddle') return 'groundBillBlasterMiddle';
  if (t === 'groundBillBlasterBottom') return 'groundBillBlasterBottom';
  if (t.startsWith('fireBar')) return 'groundBlock';

  if (t.startsWith('groundPipe')) {
    return t;
  }

  const isSameFamily = (r: number, c: number, matchFn: (tok: string) => boolean) => {
    if (r < 0) return false;
    if (r >= rows) return true;
    if (c < 0 || c >= cols) return true;
    return matchFn(tiles[r][c].token);
  };

  if (t === 'groundMushroom' || t === 'groundMushroomSinLft' || t === 'groundMushroomSinRht') {
    const left = isSameFamily(row, col - 1, (tok) => tok.startsWith('groundMushroom'));
    const right = isSameFamily(row, col + 1, (tok) => tok.startsWith('groundMushroom'));
    if (!left && !right) return 'groundMushroomSinSin';
    if (!left) return 'groundMushroomSinLft';
    if (!right) return 'groundMushroomSinRht';
    return 'groundMushroomSinMid';
  }

  if (t === 'groundWideNormal') {
    const left = isSameFamily(row, col - 1, (tok) => tok === 'groundWideNormal');
    const right = isSameFamily(row, col + 1, (tok) => tok === 'groundWideNormal');
    if (!left && !right) return 'groundWideSin';
    if (!left) return 'groundWideLft';
    if (!right) return 'groundWideRht';
    return 'groundWideNormal';
  }

  if (t === 'groundRail') {
    const left = isSameFamily(row, col - 1, (tok) => tok === 'groundRail');
    const right = isSameFamily(row, col + 1, (tok) => tok === 'groundRail');
    if (!left && !right) return 'groundRailSinSin';
    if (!left) return 'groundRailSinLft';
    if (!right) return 'groundRailSinRht';
    return 'groundRailSinMid';
  }

  if (t === 'groundCoral') {
    const up = isSameFamily(row - 1, col, (tok) => tok === 'groundCoral');
    const down = isSameFamily(row + 1, col, (tok) => tok === 'groundCoral');
    if (!up && !down) return 'groundCoralSinSin';
    if (!up) return 'groundCoralTopSin';
    if (!down) return 'groundCoralBotSin';
    return 'groundCoralMidSin';
  }

  const isGround = (r: number, c: number) => {
    if (r < 0) return false;
    if (r >= rows) return true; // bottom floor continues downward
    if (c < 0 || c >= cols) return true;
    const n = tiles[r][c];
    return n.kind === 'ground';
  };

  const up = isGround(row - 1, col);
  const down = isGround(row + 1, col);
  const left = isGround(row, col - 1);
  const right = isGround(row, col + 1);

  if (!up && !down && !left && !right) return 'groundNormalSinSin';
  if (!up && !down) {
    if (!left) return 'groundNormalSinLft';
    if (!right) return 'groundNormalSinRht';
    return 'groundNormalSinMid';
  }
  if (!left && !right) {
    if (!up) return 'groundNormalTopSin';
    if (!down) return 'groundNormalBotSin';
    return 'groundNormalMidSin';
  }
  if (!up && !left) return 'groundNormalTopLft';
  if (!up && !right) return 'groundNormalTopRht';
  if (!up) return 'groundNormalTopMid';
  if (!down && !left) return 'groundNormalBotLft';
  if (!down && !right) return 'groundNormalBotRht';
  if (!down) return 'groundNormalBotMid';
  if (!left) return 'groundNormalMidLft';
  if (!right) return 'groundNormalMidRht';
  return 'groundNormalMidMid';
}

export function getStoredCellColumn(item: CellTokenItem): number {
  return (item.mods as TokenModifiers & { _col?: number })._col ?? 0;
}

/** Serialize an editable 2D token string matrix back to valid SMBC XML. */
export function serializeAreaToXml(
  levelId: string,
  time: number,
  areas: Array<{ id: string; type: AreaType; tokens: string[][] }>,
  mainArea = 'a'
): string {
  const areaXmls = areas
    .map((area) => {
      const mapRows = area.tokens.map((row) => row.map((cell) => sanitizeSmbcXml(cell || '0')).join(',')).join('],\n');
      return `    <AREA ID="${area.id}" TYPE="${area.type}">\n      <MAP>${mapRows}</MAP>\n    </AREA>`;
    })
    .join('\n');
  return `<LEVELDATA>\n  <LEVEL ID="${levelId}" TIME="${time}" MAIN_AREA="${mainArea}" HW_AREA="${mainArea}" LOCKED_CP="False">\n${areaXmls}\n  </LEVEL>\n</LEVELDATA>`;
}
