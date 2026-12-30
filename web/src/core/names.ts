// Names the skins give the hero and the princess (BmdSkinCont.namesArr), for the HUD and the castle messages.
const NAMES: Record<number, string> = { 4: 'Demon', 5: 'Demon', 10: 'Toad', 12: 'Toad' };
const SUBCON = new Set([7, 8, 10, 12]);

export function playerName(skin: number): string { return NAMES[skin] ?? 'Mario'; }
/** Undefined for the default "our princess", which is translated. */
export function princessName(skin: number): string | undefined { return SUBCON.has(skin) ? 'the Subcon' : undefined; }

/** LevelID.ToDisplay: from world 10 on the number is shown as a letter (A to D in the Lost Levels). */
export function levelLabel(id: string): string {
  const [world, stage] = id.split('-');
  const n = Number(world);
  return `${n >= 10 ? String.fromCharCode(65 + n - 10) : world}-${stage}`;
}

/** Levels of a collection the player can reach: SMB 9-1 is only the map of the character select and its cutscene. */
export function selectableLevels(pack: string, ids: string[]): string[] {
  return pack === 'Smb' ? ids.filter((id) => id !== '9-1') : ids;
}
