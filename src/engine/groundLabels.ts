/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TileData } from '../types';

const NONTHEME_TOKENS = new Set([
  'groundUnbreakableBrick',
  'groundPipeTopLeft',
  'groundPipeTopRight',
  'groundPipeMidLeft',
  'groundPipeMidRight',
  'groundPipeBottomLeft',
  'groundPipeBottomRight',
  'groundPipeEndLeftTop',
  'groundPipeEndLeftBottom',
  'groundPipeEndRightTop',
  'groundPipeEndRightBottom',
  'groundPipeMidLeftSide',
  'groundPipeMidRightSide',
  'groundPipeIntBottom',
  'groundPipeIntTop',
  'groundPipeIntRightBottom',
  'groundPipeIntRightTop',
  'groundBillBlasterMiddle',
  'groundBillBlasterBottom',
]);

const IGNORE_AUTODETECTION = new Set([
  'groundMushroomSinLft',
  'groundMushroomSinMid',
  'groundMushroomSinRht',
  'groundMushroomSinSin',
]);

const HORIZONTAL_ONLY = new Set(['groundMushroom', 'groundRail']);
const VERTICAL_ONLY = new Set(['groundCoral']);

function getBaseName(token: string): string {
  if (!token) return '';
  if (token === 'boxGray') return 'box';
  if (token === 'groundWideNormal') return 'groundWide';
  return token;
}

/**
 * Exact 1:1 port of `com.smbc.ground.SimpleGround` 8-neighbor auto-tiling.
 * Returns the target frame label on `GroundTheme` / `SimpleGround`.
 */
export function resolveSimpleGroundLabel(
  tiles: TileData[][],
  row: number,
  col: number,
  rows: number,
  cols: number
): string {
  const tile = tiles[row]?.[col];
  if (!tile) return 'groundBlock';

  const token = tile.token;
  if (!token || token === '0') return 'groundBlock';

  if (token === 'groundBillBlasterTop') return 'canonTop';
  if (NONTHEME_TOKENS.has(token) || token.startsWith('groundPipe')) return token;
  if (IGNORE_AUTODETECTION.has(token)) return token;
  if (token === 'boxGray') return 'boxGray';
  if (token === 'groundFlagPoleBlock') return 'groundFlagPoleBlock';
  if (token === 'groundSinglePiece') return 'groundSinglePiece';
  if (token.startsWith('fireBar')) return 'groundBlock';

  const baseName = getBaseName(token);

  const hasNeighbor = (r: number, c: number): TileData | 'EDGE' | null => {
    // Left, right, and bottom stage borders act as solid virtual Ground instances in SimpleGround.as;
    // top border (r < 0) does NOT.
    if (r < 0) return null;
    if (r >= rows || c < 0 || c >= cols) return 'EDGE';
    const n = tiles[r]?.[c];
    if (!n || n.kind === 'empty' || n.broken || n.hidden) return null;
    if (n.kind === 'brick' || n.kind === 'qblock' || n.kind === 'lava' || n.kind === 'bridge') {
      return null;
    }
    return n;
  };

  const isConnected = (r: number, c: number): boolean => {
    const n = hasNeighbor(r, c);
    if (!n) return false;
    if (n === 'EDGE') return true;
    const nBase = getBaseName(n.token);
    if (nBase === baseName) return true;
    // BN_EXCEPTION_DCT_NORMAL / BN_EXCEPTION_DCT_BLOCK from SimpleGround.as
    if (baseName === 'groundNormal' && n.token === 'boxGray') return true;
    if (baseName === 'groundBlock' && nBase === 'groundNormal') return true;
    return false;
  };

  // groundWideNormal checkerboard parity logic (`getWideGround`)
  if (baseName === 'groundWide') {
    const left = isConnected(row, col - 1);
    const right = isConnected(row, col + 1);
    const xIsEven = col % 2 === 0;
    const yIsEven = row % 2 === 0;
    let suffix = xIsEven ? (yIsEven ? 'Rht' : 'Lft') : yIsEven ? 'Lft' : 'Rht';
    if ((suffix === 'Lft' && !right) || (suffix === 'Rht' && !left)) {
      suffix = 'Sin';
    }
    return `groundWide${suffix}`;
  }

  const horizOnly = HORIZONTAL_ONLY.has(baseName);
  const vertOnly = VERTICAL_ONLY.has(baseName);

  const above = horizOnly ? false : isConnected(row - 1, col);
  const below = horizOnly ? false : isConnected(row + 1, col);
  const left = vertOnly ? false : isConnected(row, col - 1);
  const right = vertOnly ? false : isConnected(row, col + 1);

  const aboveLeft = horizOnly || vertOnly ? false : isConnected(row - 1, col - 1);
  const aboveRight = horizOnly || vertOnly ? false : isConnected(row - 1, col + 1);
  const belowLeft = horizOnly || vertOnly ? false : isConnected(row + 1, col - 1);
  const belowRight = horizOnly || vertOnly ? false : isConnected(row + 1, col + 1);

  if (
    baseName !== 'groundNormal' &&
    baseName !== 'groundBlock' &&
    !vertOnly &&
    !horizOnly
  ) {
    return token;
  }

  let label = baseName;

  if (above) {
    if (below) {
      label += 'Mid';
      if (left) {
        if (right) {
          label += 'Mid';
          if (!aboveLeft && !aboveRight && !belowLeft && !belowRight) {
            label += 'Cor';
          } else if (!aboveLeft && !aboveRight && belowLeft && belowRight) {
            label += 'CorDualTop';
          } else if (!aboveLeft && aboveRight && !belowLeft && belowRight) {
            label += 'CorDualLft';
          } else if (aboveLeft && !aboveRight && belowLeft && !belowRight) {
            label += 'CorDualRht';
          } else if (aboveLeft && aboveRight && !belowLeft && !belowRight) {
            label += 'CorDualBot';
          } else if (!aboveLeft && aboveRight && belowLeft && belowRight) {
            label += 'CorTopLft';
          } else if (aboveLeft && !aboveRight && belowLeft && belowRight) {
            label += 'CorTopRht';
          } else if (aboveLeft && aboveRight && !belowLeft && belowRight) {
            label += 'CorBotLft';
          } else if (aboveLeft && aboveRight && belowLeft && !belowRight) {
            label += 'CorBotRht';
          }
        } else {
          label += 'Rht';
          if (!aboveLeft && !belowLeft) label += 'CorDual';
          else if (!aboveLeft && belowLeft) label += 'CorTop';
          else if (aboveLeft && !belowLeft) label += 'CorBot';
        }
      } else if (right) {
        label += 'Lft';
        if (!aboveRight && !belowRight) label += 'CorDual';
        else if (!aboveRight && belowRight) label += 'CorTop';
        else if (aboveRight && !belowRight) label += 'CorBot';
      } else {
        label += 'Sin';
      }
    } else {
      label += 'Bot';
      if (left) {
        if (right) {
          label += 'Mid';
          if (!aboveLeft && !aboveRight) label += 'CorDual';
          else if (aboveLeft && !aboveRight) label += 'CorRht';
          else if (!aboveLeft && aboveRight) label += 'CorLft';
        } else {
          label += 'Rht';
          if (!aboveLeft) label += 'Cor';
        }
      } else if (right) {
        label += 'Lft';
        if (!aboveRight) label += 'Cor';
      } else {
        label += 'Sin';
      }
    }
  } else if (below) {
    label += 'Top';
    if (left) {
      if (right) {
        label += 'Mid';
        if (!belowLeft && !belowRight) label += 'CorDual';
        else if (belowLeft && !belowRight) label += 'CorRht';
        else if (!belowLeft && belowRight) label += 'CorLft';
      } else {
        label += 'Rht';
        if (!belowLeft) label += 'Cor';
      }
    } else if (right) {
      label += 'Lft';
      if (!belowRight) label += 'Cor';
    } else {
      label += 'Sin';
    }
  } else {
    label += 'Sin';
    if (left) {
      if (right) label += 'Mid';
      else label += 'Rht';
    } else if (right) {
      label += 'Lft';
    } else {
      label += 'Sin';
    }
  }

  // Bowser level hack preserved from SimpleGround.as L336
  const aboveTile = row > 0 ? tiles[row - 1]?.[col] : null;
  if (label === 'groundNormalMidMidCorDualTop' && aboveTile?.token === 'boxGray') {
    label = 'groundNormalTopMid';
  }

  return label;
}
