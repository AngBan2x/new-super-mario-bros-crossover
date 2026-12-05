import type { Cell } from './levelParser.ts';

export const TILE = 32; // tamano de tile del original (16 px nativos x escala 2)

/** Bloques solidos. Aproximacion de Fase 1: los objetos "ground*", ladrillos y bloques de item. */
export function isSolid(cell: Cell): boolean {
  for (const o of cell) {
    const n = o.name;
    if (n === 'brick' || n === 'itemBlock') return true;
    if (n.startsWith('ground') || n === 'boxGray' || n === 'bowserBridge') return true;
  }
  return false;
}
