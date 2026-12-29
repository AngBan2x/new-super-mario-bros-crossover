# Fase 6: registro de problemas

## L1. Fuentes, HUD e idioma (6A, 2026-12-28)
- **Fuentes:** como el original, son celdas de la hoja de interfaz del skin, recoloreadas con su paleta. El avance de cada letra lo marca el color que mide `FontChar.calcPos` (en la de menu es la sombra).
- **Acentos:** el original no trae acentos, ene ni apertura de interrogacion/exclamacion. Se componen: marcas dibujadas sobre la letra base y `?`/`!` invertidos (la sombra se redibuja).
- **Sin coma:** la fuente del HUD no la tiene; los mensajes que la usan la omiten. `tests/bitmapFont.ts` comprueba que cubre los dos idiomas.
- **Vidas:** el HUD del original no las muestra; salen antes de cada nivel (6B). Hasta entonces no se ven en pantalla.
- **Nombres:** algunos skins cambian el nombre del heroe y de la princesa (`core/names.ts`).
- **Idioma:** ingles por defecto; se cambia en el menu de pausa y se guarda en los ajustes.

## L2. Observaciones de la prueba de 6A (2026-12-28)
- **Todos los Bill Blasters del nivel disparaban a la vez** (error de la fase 4): `Canon` es un `Ground` y el original pausa su temporizador fuera de pantalla (`Ground.checkStgPos`: 3 tiles a la izquierda, 2 a la derecha). El port no lo hacia. Prueba en `tests/hammerbro.ts`.
- **Retrato del HUD:** se recolorea con la misma columna de paleta que Mario (normal o flor de fuego), como `MarioBase.setPowerState`; no parpadea con la estrella.
- **Fuentes:** `¿` y `¡` son `?` y `!` girados 180 grados y empiezan en la columna 1; la virgulilla de la ene se centra sobre la letra.
- **HUD de depuracion:** pasa debajo del HUD del juego.
- **Controles:** `↑` ya no salta. Se usan los botones del original (Z salta, X corre y dispara; `ButtonManager`), y se mantienen Espacio y Shift. Quieto con `↑`, Mario usa `standUp` (solo algunos skins lo dibujan distinto: 6 y, en grande, 11).
- **Pausa:** el texto de ayuda menciona tambien la tecla P.
