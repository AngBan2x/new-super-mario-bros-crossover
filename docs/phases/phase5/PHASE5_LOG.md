# Fase 5: registro de problemas

## L1. El motor no cargaba en el navegador (2026-12-25)
- **Sintoma:** silencio total, aunque las pruebas en Node pasaban.
- **Causa:** la politica CSP de `web/index.html` (`script-src 'self'`) bloquea compilar WebAssembly.
- **Solucion:** se anadio `'wasm-unsafe-eval'`, que permite WebAssembly pero no `eval` de JavaScript.
- **Verificacion:** en Chromium (dev y build) la salida tiene senal al jugar, calla al morir y vuelve al reaparecer.

## L2. Observaciones de la prueba de 5B (2026-12-26)
- **Golpe de bloque al matar con fuego:** la bola sonaba siempre al explotar. El original solo lo hace en paredes, techos y enemigos blindados (`MarioFireBall.attackObjNonPiercing`): `Fireball.hitEnemy(armored)`. Con la estrella el original y el port solo dan la patada (comprobado por prueba).
- **Planta pirana muerta por el martillo sin sonido:** su `die` propio no anotaba `kickShell`.
- **Cabeza contra suelo sin sonido:** `Character.groundAbove` suena con cualquier suelo (`MarioBase` calla si va agachado).
- **Tecla de depuracion G:** ahora suena como recoger un hongo.
- **Musica al tocar el hacha:** sonaba silencio desde que caia el puente. Ahora sigue la del nivel hasta que Mario toma el hacha y entonces suena `SngBeatWorld` (`Character.getAxe`).
- **Musica durante el game over:** `musicFor` la calla (`gameOver`).

## L3. Skins de escenario y de personaje (2026-12-26)
- **Hallazgo:** el original tiene listas separadas de skins de escenario y de personaje, con numeracion distinta, y por defecto la musica sigue al personaje. La tecla N del port junta escenario `n` con la hoja de Mario `n` (por eso SMW sale con Toad).
- **Decision:** la musica sigue al escenario, que es lo que el selector muestra. Revisar cuando haya seleccion de personaje.
