/**
 * Player-facing strings (decision 2026-12-01, docs/architecture/I18N.md).
 * Rule: no player-visible text outside this module. English is the default (as in the original);
 * Spanish is the second language. The language selector arrives in Phase 6; until then `setLanguage` is the hook.
 */
export type Lang = 'en' | 'es';

const en = {
  'hud.mario': 'MARIO',
  'hud.world': 'WORLD',
  'hud.time': 'TIME',
  'hud.coins': 'COINS',
  'hud.lives': 'LIVES',
  'hud.difficulty': 'DIFFICULTY',
  'diff.easy': 'EASY',
  'diff.normal': 'NORMAL',
  'diff.hard': 'HARD',
  'game.timeUp': 'TIME UP',
  'game.gameOver': 'GAME OVER',
  'game.levelClear': 'COURSE CLEAR',
  'continue.title': 'CONTINUE?',
  'continue.yes': 'YES',
  'continue.no': 'NO',
  'castle.thanks': 'THANK YOU MARIO!',
  'castle.princess': 'BUT OUR PRINCESS IS IN ANOTHER CASTLE!',
  'castle.questOver': 'YOUR QUEST IS OVER.',
  'pause.title': 'PAUSED',
  'pause.resume': 'RESUME',
  'pause.restart': 'RESTART LEVEL',
  'pause.levels': 'LEVEL SELECT',
  'pause.music': 'MUSIC',
  'pause.sfx': 'SOUND EFFECTS',
  'on': 'ON',
  'off': 'OFF',
  'pause.hint': 'UP/DOWN + ENTER  ·  ESC to resume',
  'pause.levelHint': 'ARROWS + ENTER  ·  ESC to go back',
} as const;

export type StringKey = keyof typeof en;

const es: Record<StringKey, string> = {
  'hud.mario': 'MARIO',
  'hud.world': 'MUNDO',
  'hud.time': 'TIEMPO',
  'hud.coins': 'MONEDAS',
  'hud.lives': 'VIDAS',
  'hud.difficulty': 'DIFICULTAD',
  'diff.easy': 'FACIL',
  'diff.normal': 'NORMAL',
  'diff.hard': 'DIFICIL',
  'game.timeUp': 'SE ACABO EL TIEMPO',
  'game.gameOver': 'FIN DEL JUEGO',
  'game.levelClear': 'NIVEL COMPLETADO',
  'continue.title': '¿CONTINUAR?',
  'continue.yes': 'SÍ',
  'continue.no': 'NO',
  'castle.thanks': '¡GRACIAS MARIO!',
  'castle.princess': '¡PERO NUESTRA PRINCESA ESTÁ EN OTRO CASTILLO!',
  'castle.questOver': 'TU MISIÓN HA TERMINADO.',
  'pause.title': 'PAUSA',
  'pause.resume': 'CONTINUAR',
  'pause.restart': 'REINICIAR NIVEL',
  'pause.levels': 'SELECTOR DE NIVELES',
  'pause.music': 'MÚSICA',
  'pause.sfx': 'EFECTOS',
  'on': 'SÍ',
  'off': 'NO',
  'pause.hint': 'ARRIBA/ABAJO + ENTER  ·  ESC para continuar',
  'pause.levelHint': 'FLECHAS + ENTER  ·  ESC para volver',
};

const tables: Record<Lang, Record<StringKey, string>> = { en, es };
let current: Lang = 'en';

export function setLanguage(l: Lang): void { current = l; }
export function getLanguage(): Lang { return current; }
export function t(key: StringKey): string { return tables[current][key] ?? tables.en[key]; }
