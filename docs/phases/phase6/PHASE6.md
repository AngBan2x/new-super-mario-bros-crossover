# Fase 6. Interfaz y flujo del juego

**Estado: en curso** (plan aprobado el 2026-12-28). Objetivo: el recorrido del original (titulo, menus, seleccion, pantallas entre niveles, pausa) 1:1.

## Subfases
- [x] **6A. Texto y HUD** (2026-12-28, probada el 2026-12-29): fuentes del original (`core/bitmapFont.ts`, `graphics/bitmapText.ts`), HUD de `TopScreenText` (`graphics/hud.ts`) e idioma es/en en el menu de pausa. Detalle en [`PHASE6_LOG.md`](PHASE6_LOG.md).
- [x] **6B. Pantallas entre niveles** (2026-12-29, probada el 2026-12-29): "WORLD x-y" con las vidas y "TIME UP" (`InformativeBlackScreen`; `core/blackScreen.ts`).
- [x] **6C. Titulo y menu de inicio** (2026-12-30, probada el 2026-12-30): `TitleLevel` y `StartMenu`; el NO del game over vuelve aqui. El menu del original es "new game, load game, options, links" (partida rapida y seleccion de nivel estan comentadas en el AS3; este plan las citaba por error). "load game" (6G) y "options" (6E) salen en gris; "links" no se porta.
- [x] **6D. Opciones de partida** (2026-12-30, pendiente de prueba): `NewGameOptionsMenu` y `DifficultySettingsMenu` (`core/newGameMenu.ts`, `core/rules.ts`). `DifficultyMenu` (5 dificultades) es codigo muerto en el original (el plan lo citaba por error). Lo que depende de otros personajes sale en gris: Game Mode, Powerup Mode (fijo en Classic), armas y frecuencia de objetos (Fase 7).
- [x] **6E. Pausa, opciones y trucos:** `PauseMenu`, `OptionsMenu`, sonido, graficos, skins de personaje y escenario, `CheatMenu`. Se entrega en tres partes:
  - [x] 6E.1 Menu de pausa, opciones generales y de sonido (2026-12-31, probada el 2027-01-02): `core/pauseMenu.ts`, `graphics/menuBox.ts`. Retira las teclas temporales W, F, `[` y `]`.
  - [x] 6E.2 Skins (`GraphicsOptions`, 2026-12-31, probada el 2027-01-02): skins de Mario y de mapa con vista previa, ocultar/mostrar, mapa al azar, skin de enemigos e interfaz. `core/skins.ts`, `core/gridMenu.ts`, `graphics/skinGrid.ts`. Las "options" del titulo quedan activas.
  - [x] 6E.3 Trucos (`CheatMenu`), en dos tandas: (a) menu, bloqueos, codigo, desbloqueos, seleccion de nivel y trucos simples (2027-01-01, probada el 2027-01-02; `core/cheats.ts`); (b) suelo de ladrillos, todos Hammer Bros y modo agua (2027-01-02, probada el 2027-01-02; `core/cheatLevel.ts`).
- [ ] **6F. Seleccion de personaje:** `CharacterSelect` con Mario (los demas llegan en la Fase 7); musica segun personaje y skin.
- [ ] **6G. Guardar y cargar:** progreso y ajustes; retirar las teclas temporales.

## Fuera de la fase
Gamepad y reasignacion de teclas (Fase 8). Tutoriales, wiki, enlaces y estadisticas en linea no se portan por ahora.
