export const FPS_OPTIONS = [15, 20, 30, 45, 60] as const; // maximo 60
export interface Settings { fps: number; frameskip: boolean; leftWall: boolean }
const KEY = 'smbc.settings';
const DEFAULTS: Settings = { fps: 60, frameskip: true, leftWall: true };

export function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const fps = (FPS_OPTIONS as readonly number[]).includes(s.fps ?? -1) ? s.fps! : DEFAULTS.fps;
    return { fps, frameskip: typeof s.frameskip === 'boolean' ? s.frameskip : DEFAULTS.frameskip,
      leftWall: typeof s.leftWall === 'boolean' ? s.leftWall : DEFAULTS.leftWall };
  } catch { return { ...DEFAULTS }; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* sin almacenamiento: se ignora */ }
}
