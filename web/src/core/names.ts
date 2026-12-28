// Names the skins give the hero and the princess (BmdSkinCont.namesArr), for the HUD and the castle messages.
const NAMES: Record<number, string> = { 4: 'Demon', 5: 'Demon', 10: 'Toad', 12: 'Toad' };
const SUBCON = new Set([7, 8, 10, 12]);

export function playerName(skin: number): string { return NAMES[skin] ?? 'Mario'; }
/** Undefined for the default "our princess", which is translated. */
export function princessName(skin: number): string | undefined { return SUBCON.has(skin) ? 'the Subcon' : undefined; }
