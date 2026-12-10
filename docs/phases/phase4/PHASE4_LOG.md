# Fase 4: registro de problemas

Formato: sintoma, diagnostico, causa, solucion, verificacion, archivos. Se numera L1, L2, ...

## L1. Ciclo de animacion del Goomba y desaparicion de bolas de fuego (2026-12-10)
- **Sintoma (prueba en Brave):** el ciclo de caminar del Goomba no se parecia al original; las bolas de fuego desaparecian antes del borde de la pantalla.
- **Goomba, causa:** se usaba un reloj global (todos los Goombas en fase). En el original (`Level.renderLsr`, `MCAnimator.animate`, `Goomba.checkFrame`) cada objeto lleva **su propio** contador de frame: en cada tick del temporizador `ANIM_SLOW` (100 ms) avanza un frame (`walkStart` -> `walkEnd` -> `die`, que `checkFrame` devuelve a `walkStart` en el mismo tick), y solo mientras esta en pantalla (`AO_STG_DCT`) y el juego no esta congelado. Asi que cada Goomba empieza en `walkStart` al aparecer en pantalla, no van en fase entre si y se detienen al salir de ella.
- **Bolas de fuego, causa:** se quitaban tras recorrer 540 px desde donde se lanzaron (aproximacion de la Fase 3D). El original (`Projectile.checkDosSides`, `destroyOffScreen`) las destruye cuando **todo** su clip (68x48) queda fuera del escenario.
- **Solucion:** `Enemy.tickAnim` con contador propio sobre `World.time` (nuevo; solo avanza cuando el mundo no esta congelado); `Fireball` usa el borde de camara (`World.viewLeft`) y la mitad del ancho del clip; sin camara (pruebas) conserva el limite de 540 px.
- **Verificacion:** `tests/enemies.ts` (casos 10 y 11).
- **Archivos:** `core/enemies.ts`, `core/actors.ts`, `core/world.ts`, `graphics/actorsView.ts`.
