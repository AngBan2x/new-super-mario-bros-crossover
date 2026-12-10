# Fase 4: registro de problemas

Formato: sintoma, diagnostico, causa, solucion, verificacion, archivos. Se numera L1, L2, ...

## L1. Ciclo de animacion del Goomba y desaparicion de bolas de fuego (2026-12-10)
- **Sintoma (prueba en Brave):** el ciclo de caminar del Goomba no se parecia al original; las bolas de fuego desaparecian antes del borde de la pantalla.
- **Goomba, causa:** se usaba un reloj global (todos los Goombas en fase). En el original (`Level.renderLsr`, `MCAnimator.animate`, `Goomba.checkFrame`) cada objeto lleva **su propio** contador de frame: en cada tick del temporizador `ANIM_SLOW` (100 ms) avanza un frame (`walkStart` -> `walkEnd` -> `die`, que `checkFrame` devuelve a `walkStart` en el mismo tick), y solo mientras esta en pantalla (`AO_STG_DCT`) y el juego no esta congelado. Asi que cada Goomba empieza en `walkStart` al aparecer en pantalla, no van en fase entre si y se detienen al salir de ella.
- **Bolas de fuego, causa:** se quitaban tras recorrer 540 px desde donde se lanzaron (aproximacion de la Fase 3D). El original (`Projectile.checkDosSides`, `destroyOffScreen`) las destruye cuando **todo** su clip (68x48) queda fuera del escenario.
- **Solucion:** `Enemy.tickAnim` con contador propio sobre `World.time` (nuevo; solo avanza cuando el mundo no esta congelado); `Fireball` usa el borde de camara (`World.viewLeft`) y la mitad del ancho del clip; sin camara (pruebas) conserva el limite de 540 px.
- **Verificacion:** `tests/enemies.ts` (casos 10 y 11).
- **Archivos:** `core/enemies.ts`, `core/actors.ts`, `core/world.ts`, `graphics/actorsView.ts`.

## L2. Posicion del Goomba al morir volteado (2026-12-10)
- **Sintoma (video `goomba_dsede_abajo.mp4`):** el Goomba golpeado desde abajo se volteaba en su sitio; no se comportaba como el original.
- **Verificacion:** midiendo el video, el ciclo de caminar si coincide (cambio de frame cada ~6 frames a 60 fps = 100 ms).
- **Causa:** `Enemy.die` hace `scaleY = -1; ny -= height; y = ny`. Con `scaleY = -1` el sprite se refleja respecto a su origen (los pies) y luego se sube su altura (`height` = bitmap de 48 px), asi que el cuerpo volteado queda ~16 px **mas arriba** de donde estaba. Yo lo habia aproximado reflejando sobre el centro de la caja (en su sitio).
- **Solucion:** `Enemy.die` resta `BODY_HEIGHT` (48) a `y` y la vista refleja el sprite respecto al origen (`y - offY - h`). Las posiciones de puntos y `StarBurst` se calculan antes del desplazamiento, como en el original.
- **Verificacion:** `tests/enemies.ts` caso 9 (el Goomba muerto sube 48 px de golpe).
- **Archivos:** `core/enemies.ts`, `graphics/actorsView.ts`.
