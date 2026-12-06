# Detalles por revisar tras el port 1:1

Lista de diferencias menores, aproximaciones y dudas conocidas que **no** se corrigen ahora. Se revisan cuando todo el juego original este portado (Fases 4-8). Cada entrada: que se observa, por que se dejo, como comprobarlo.

| # | Tema | Estado actual | Por que se deja / como revisarlo |
|---|---|---|---|
| 1 | Pluma de Mario en las skins de Super Mario Land 2 (skin 2 "Mario" y 14 "Space Mario") durante el flash grande -> fuego | La pluma (`featherStg`, capa 2 del frame) no alterna de paleta; el resto de Mario si | Compatible con el original: el recoloreado usa los rectangulos de `MarioBase.IND_CI_Mario` (`[36,1,454,230]`, `[36,232,104,49]`, `[456,232,34,49]`) y la pluma esta en la hoja en (176,257) 34x24, fuera de ellos. Comprobar con el original corriendo (el usuario no ha comparado el flash exhaustivamente por skin); si difiere, ampliar `MARIO_RECTS`. |
| 2 | Paletas del flash en todas las skins | Corregido el caso SNES (reemplazo simultaneo, L15); resto de skins sin comparacion exhaustiva | Comparar frame a frame cada skin (16) con el original. |
| 3 | Constantes "por frame" del original | Se asume 30 fps (`FRAME_RATE_LOCKED`, por defecto) para `STUCK_IN_WALL_SHIFT` (90 px/s) | Buscar otras constantes que el original aplica por frame sin `dt` y pasarlas a tiempo con 30 fps. |
| 4 | Frenado de Mario al final de castillo | Aproximacion empirica (suelta botones cuando la inercia lo deja en `exit.x`) | Mecanismo exacto del original (contacto ~45 px antes) sin localizar; revisar 4-4 y 8-4 (Peach). |
| 5 | Velocidad de entrada/salida de tuberias (50 px/s) y conversion tiempo -> puntos | Aproximaciones | Medir contra el original. |
