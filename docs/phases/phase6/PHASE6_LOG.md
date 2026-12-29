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

## L3. Segunda ronda de 6A: acentos y color del texto por skin (2026-12-29)
- **Acentos del color del borde y virgulilla descentrada:** la composicion tomaba como color de la letra el primer pixel opaco, que en las fuentes con contorno (skins 1, 3, 4, 10) es el borde. Ahora el estilo se lee de la hoja: color de letra (el mas claro; en la de menu de SML2 el mas oscuro), borde oscuro si lo hay y si rodea la letra o solo la sombrea. Las marcas usan el color de la letra, llevan su propio borde y se centran sobre ella.
- **Color del texto en SML2:** el original dibuja los menus en una caja del color del skin (`MessageBox.changeBackgroundColor`, pixel 219,84 de la hoja); sus letras negras son para esa caja celeste. La pausa usa ahora la caja y el cursor de hongo. En la pantalla negra de game over, SML2 usa la coloracion clara (creditos). El marco de la caja llega con 6E.
- **Skin 7 (invisible):** sin HUD ni caja, como en el original.
- Revisadas las 16 skins con un render de todas sus letras compuestas.
