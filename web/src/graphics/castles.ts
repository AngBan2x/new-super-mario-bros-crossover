/** BmdInfo.HIDE_TOP_CASTLES: map skins (Demon Returns, Blaster Master, Zelda 2, SMW, SMB2 NES/SNES, SMB3 NES, Castlevania) whose elevated `castleSmall` is hidden. */
export const HIDE_TOP_CASTLE_SKINS: ReadonlySet<number> = new Set([12, 13, 3, 10, 6, 15, 9, 5]);

/** Row of the ground-level `castleSmall` (Scenery.updateOnSkinChange: y == 480 - TILE_SIZE * 3). */
export const GROUND_CASTLE_ROW = 12;

/** Scenery.updateOnSkinChange: a `castleSmall` above ground level (the top of a stacked castle) is invisible in the skins above. */
export function castleHidden(name: string, row: number, skin: number): boolean {
  return name === 'castleSmall' && row !== GROUND_CASTLE_ROW && HIDE_TOP_CASTLE_SKINS.has(skin);
}
