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

## L4. Musica de Blaster Master por zona (2026-12-27)
- **Observacion:** con la skin de Blaster Master sonaba una cancion por mundo; en el original la musica cambia segun la zona.
- **Causa:** `GameBlasterMaster` tiene dos listas: por tipo de area (`addToTypePlayList`) y por tema/nivel (`addToThemePlayList`, una cancion por mundo). `changeMusic` solo usa la segunda si el juego de la musica y el del mapa coinciden (mapa y personaje de Blaster Master). Con Sophia en otro mapa suena la de tipo de area. Comprobado tambien en el bytecode del SWF publicado.
- **Decision:** la skin de Blaster Master usa la lista por tipo de area (`BY_ZONE_ONLY` en `core/music.ts`). Los demas juegos siguen igual.

## L5. Sin sonido de muerte en Blaster Master y Zelda II (2026-12-27)
- **Observacion:** con esas skins Mario moria en silencio.
- **Causa:** sus juegos no tienen cancion de muerte (`MusicType.DIE` es `null`): Sophia y Link mueren con un efecto propio (`SFX_SOPHIA_DIE`, `SFX_LINK_DIE`). En el original la muerte sale del juego del **personaje**, y el port elegia por el escenario.
- **Solucion:** si el juego de la skin no tiene muerte, suena la de la hoja de Mario de esa skin (`MARIO_DIE`: Mario 006 -> Super Mario World, Mario 009 -> SMB3 SNES).

## L6. Balance de efectos y volumen maestro (2026-12-27)
- **Causa:** `sfxGain` reducia los efectos por una escala calculada sobre un volumen de musica que ya no se usa; y faltaba `MASTER_VOLUME`.
- **Solucion:** efectos a `(nivel - 45) / 100`, todo pasa por un nodo de ganancia a 0.75. El conjunto suena algo mas bajo y los efectos algo mas presentes que antes.

## L7. La cancion de game over se cortaba (2026-12-27)
- **Observacion:** la pantalla duraba 4,5 s y varias canciones son mas largas (Atari, SMB SNES, Super Mario World; en Zelda II y Mario Land 2 se repiten).
- **Solucion (la del original, `InformativeBlackScreen`):** "GAME OVER" 4,5 s y despues "CONTINUE? YES / NO" sin tocar la musica (`core/continueScreen.ts`). Arriba/abajo cambia, salto, Enter o pausa confirma. **YES** vuelve al primer nivel del mundo (`changeToFirstWorldLevel`); **NO** va al titulo en el original y aqui al 1-1 hasta la fase 6. El marcador conserva puntos y monedas mientras se elige.
- **Cursor:** `MushroomSelectorMc` de la hoja de interfaz de la skin (`BmdInfo_Interface0NN`), 4 cuadros al ritmo lento.

## L8. Popups de puntaje: fuente y posicion (2026-12-27)
- **Observacion:** en la bandera el puntaje no tenia la forma ni la posicion del original.
- **Causa:** los digitos estan en la hoja de interfaz (`FontCharScoreMc`), que el port no cargaba (los popups eran invisibles hasta que L7 la cargo). Al verse: digitos separados 12 px y texto centrado sobre el asta.
- **Solucion:** como `FontChar.calcPos`, cada digito empieza tras el color principal del anterior, asi los contornos se solapan (`core/scoreFont.ts`); colores segun la paleta de interfaz de la skin. El texto de la bandera se ancla arriba a la izquierda, a la derecha del asta (`FlagPole`), y sube de la base a la altura inicial de la bandera. Los demas popups quedan fijos en pantalla, como `ScorePop` (vive en el HUD).

## L9. El caparazon pateado se quedaba enganchado a las plataformas (2026-12-27)
- **Observacion:** en 1-2 el caparazon salia de una plataforma que sube, seguia a su altura y subia con ella hasta que desaparecia.
- **Causa:** enemigos y pickups recordaban la plataforma (`standingOn`) y seguian pegados a su superficie sin comprobar que aun estuvieran encima.
- **Solucion:** como el original (`AnimatedObject` borra `onPlatform` cada frame), la referencia se descarta en cada paso y solo la prueba de aterrizaje, que exige solape horizontal, la recupera. Tampoco se arrastra un objeto dentro de un tile.
- **Revision del resto:** Mario ya lo hacia bien. Las bolas de fuego atravesaban las plataformas; ahora, como `MarioFireBall.hitGround`, rebotan encima y explotan contra un lado o por debajo. Pruebas: `tests/platformObjects.ts`.

## L10. Las plataformas no tenian paredes laterales (2026-12-27)
- **Observacion:** en el original las plataformas tienen pequenas paredes verticales a sus lados; en el port se atravesaban.
- **Causa:** el port las trataba como superficies de un solo sentido. En el original `Platform` es un `Ground` y `HitTester.groundHitTest` las resuelve como cualquier bloque.
- **Solucion:** los costados frenan a Mario y hacen girar a enemigos y pickups (una plataforma horizontal tambien empuja), y por debajo son techo, con el redondeo de esquinas del original (9 px). Bowser las ignora, como `Bowser.as`. Nunca se empuja un cuerpo dentro de un tile.
- **Bloques normales (despues):** el original aplica ese mismo redondeo a todos los bloques; ahora el port tambien (`Mario.roundCorner`): si la cabeza roza menos de 9 px el extremo de una fila, Mario se desplaza y sigue subiendo sin golpear. Pruebas: `tests/cornerRounding.ts`.
