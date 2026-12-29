/**
 * Player-facing strings (decision 2026-12-01, docs/architecture/I18N.md).
 * Rule: no player-visible text outside this module. English is the default (as in the original);
 * Spanish is the second language, chosen in the pause menu. `{word}` marks a value filled in by `t`.
 */
export type Lang = 'en' | 'es';

const en = {
  'hud.world': 'WORLD',
  'hud.time': 'TIME',
  'input.jump': 'JUMP',
  'input.run': 'RUN',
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
  'castle.thanks': 'Thank you {name}!',
  'castle.princess': 'But {princess} is in another castle!',
  'castle.ourPrincess': 'our princess',
  'castle.questOver': 'Your quest is over.',
  'pause.title': 'PAUSED',
  'pause.resume': 'RESUME',
  'pause.restart': 'RESTART LEVEL',
  'pause.levels': 'LEVEL SELECT',
  'pause.music': 'MUSIC',
  'pause.sfx': 'SOUND EFFECTS',
  'pause.language': 'LANGUAGE',
  'lang.name': 'ENGLISH',
  'on': 'ON',
  'off': 'OFF',
  'pause.hint': 'UP/DOWN + ENTER\nESC OR P TO RESUME',
  'pause.levelHint': 'ARROWS + ENTER\nESC OR P TO GO BACK',
} as const;

export type StringKey = keyof typeof en;

const es: Record<StringKey, string> = {
  'hud.world': 'MUNDO',
  'hud.time': 'TIEMPO',
  'input.jump': 'SALTO',
  'input.run': 'CORRER',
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
  'castle.thanks': '¡Gracias {name}!',
  'castle.princess': '¡Pero {princess} está en otro castillo!',
  'castle.ourPrincess': 'nuestra princesa',
  'castle.questOver': 'Tu misión ha terminado.',
  'pause.title': 'PAUSA',
  'pause.resume': 'CONTINUAR',
  'pause.restart': 'REINICIAR NIVEL',
  'pause.levels': 'SELECTOR DE NIVELES',
  'pause.music': 'MÚSICA',
  'pause.sfx': 'EFECTOS',
  'pause.language': 'IDIOMA',
  'lang.name': 'ESPAÑOL',
  'on': 'SÍ',
  'off': 'NO',
  'pause.hint': 'ARRIBA/ABAJO + ENTER\nESC O P PARA CONTINUAR',
  'pause.levelHint': 'FLECHAS + ENTER\nESC O P PARA VOLVER',
};

const tables: Record<Lang, Record<StringKey, string>> = { en, es };
let current: Lang = 'en';

export function setLanguage(l: Lang): void { current = l; }
export function getLanguage(): Lang { return current; }
export function t(key: StringKey, values: Record<string, string> = {}): string {
  return (tables[current][key] ?? tables.en[key]).replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
}
