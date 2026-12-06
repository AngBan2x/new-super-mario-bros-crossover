# Detalles por revisar tras el port 1:1

Lista de diferencias menores, aproximaciones y dudas conocidas que **no** se corrigen ahora. Se revisan cuando todo el juego original este portado (Fases 4-8). Cada entrada: que se observa, por que se dejo, como comprobarlo.

| # | Tema | Estado actual | Por que se deja / como revisarlo |
|---|---|---|---|
| 1 | Paletas del flash en todas las skins | Verificadas las 16 skins contra un modelo literal del original (L17); falta comparar visualmente con el original corriendo | Comparar en pantalla cada skin (sobre todo 5, 7, 8, 10, 12 cuyo primer paso de flash es "colores normales"). |
| 2 | Constantes "por frame" del original | Se asume 30 fps (`FRAME_RATE_LOCKED`, por defecto) para `STUCK_IN_WALL_SHIFT` (90 px/s) | Buscar otras constantes que el original aplica por frame sin `dt` y pasarlas a tiempo con 30 fps. |
| 3 | Frenado de Mario al final de castillo | Aproximacion empirica (suelta botones cuando la inercia lo deja en `exit.x`) | Mecanismo exacto del original (contacto ~45 px antes) sin localizar; revisar 4-4 y 8-4 (Peach). |
| 4 | Velocidad de entrada/salida de tuberias (50 px/s) y conversion tiempo -> puntos | Aproximaciones | Medir contra el original. |
