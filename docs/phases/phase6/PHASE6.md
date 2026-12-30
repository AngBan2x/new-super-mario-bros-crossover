# Fase 6. Interfaz y flujo del juego

**Estado: en curso** (plan aprobado el 2026-12-28). Objetivo: el recorrido del original (titulo, menus, seleccion, pantallas entre niveles, pausa) 1:1.

## Subfases
- [x] **6A. Texto y HUD** (2026-12-28, probada el 2026-12-29): fuentes del original (`core/bitmapFont.ts`, `graphics/bitmapText.ts`), HUD de `TopScreenText` (`graphics/hud.ts`) e idioma es/en en el menu de pausa. Detalle en [`PHASE6_LOG.md`](PHASE6_LOG.md).
- [x] **6B. Pantallas entre niveles** (2026-12-29, pendiente de prueba del usuario): "WORLD x-y" con las vidas y "TIME UP" (`InformativeBlackScreen`; `core/blackScreen.ts`).
- [ ] **6C. Titulo y menu de inicio:** `TitleLevel`, `StartMenu` (partida rapida, nueva, seleccion de nivel); el NO del game over vuelve aqui.
- [ ] **6D. Opciones de partida:** `NewGameOptionsMenu`, `DifficultyMenu` (5 dificultades; el port tiene 3), `DifficultySettingsMenu`.
- [ ] **6E. Pausa, opciones y trucos:** `PauseMenu`, `OptionsMenu`, sonido, graficos, skins de personaje y escenario, `CheatMenu`.
- [ ] **6F. Seleccion de personaje:** `CharacterSelect` con Mario (los demas llegan en la Fase 7); musica segun personaje y skin.
- [ ] **6G. Guardar y cargar:** progreso y ajustes; retirar las teclas temporales.

## Fuera de la fase
Gamepad y reasignacion de teclas (Fase 8). Tutoriales, wiki, enlaces y estadisticas en linea no se portan por ahora.
