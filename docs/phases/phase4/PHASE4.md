# Fase 4: enemigos, proyectiles y pickups restantes

**Estado: en curso (iniciada 2026-12-09).** Objetivo: port 1:1 de la IA y las interacciones del original (`src/com/smbc/enemies`, `projectiles`, `pickups`, `HitTester`). Los problemas encontrados al probar se registran en [`PHASE4_LOG.md`](PHASE4_LOG.md).

## 1. Punto de partida
- Mario completo (fisica, crecer, encoger, morir); bloques, tuberias, plataformas, banderas y pickups basicos (hongo, 1UP, flor) funcionan (Fase 3). Las bolas de fuego de Mario existen pero no danan a nada.
- Los objetos `enemy*` de los niveles se dibujan como nada: no hay entidades enemigas.
- Hoja de enemigos (`BmdInfo_Enemy000.png`, hoja 93 del atlas) y cajas `hit` por frame ya extraidas.

## 2. Hallazgos del original que condicionan el diseno (fuente AS3)

**Inventario en los niveles SMB (conteo de celdas):** Goomba 143, PiranhaGreen 111, KoopaGreen 70, WingedKoopaGreen 46, FireBar 60 (left/right/long), CheepSlow 28, Blooper 28, Beetle 22, KoopaRed 21, Podoboo 21, HamBro 19, CheepFast 14, Bowser 8 (+ `bowserAxe` 8, `bowserFireBallStart` 7), WingedKoopaRed 6, `vineStart` 5, `flyingCheepStart/End` 4, `lakituStart/End` 3, `bulletBillStart/End` 2.

**Colocacion (`Level.as`, bucle de celdas).** Todo `AnimatedObject` se coloca en `x = col*32 + 16`, `y = (row+1)*32` (pies en el borde inferior del tile); `shiftRight` suma 16 px y `shiftUp` resta 16 px.

**Activacion.** Un objeto solo se actualiza mientras esta en la pantalla: `AnimatedObject.checkStgPos` lo anade al nivel si `locStgLft - 2*TILE < nx < locStgRht + 2*TILE` y lo quita si sale de ese rango (queda congelado, no destruido). Solo se destruye al salir por abajo (`dosBot`) o, ya muerto, al salir de pantalla (`destroyOffScreen`). La camara solo avanza a la derecha, asi que un enemigo que se queda atras se congela.

**Fisica (`AnimatedObject`).** `updateObj`: `updateStats` -> `gravityPull` (`if(!onGround) vy += gravity*dt`) -> `updateLoc` (tope `vyMaxPsv` si existe) -> colisiones. Es la misma que ya replica `core/pickups.ts` (paredes: invierte `vx` salvo `touchedWall`, y coloca contra el muro; suelo: `ny = g.hTop`, `onGround`).

**Colision Mario-enemigo (`HitTester.checkLastHitPoints`).** Se usan las cajas del frame anterior (`lh*`) de ambos. Si Mario estaba por encima (`lhBot <= enemigo.lhTop`) -> golpe "bottom" = pisoton, sin importar la posicion horizontal. Si solo estaba a un lado, hay pisoton unicamente si `!onGround` y `0 <= Mario.hBot - enemigo.hTop <= STOMP_PADDING (15)`. Cualquier otro solape hace dano (`hitEnemy` con lado distinto de "bottom"). Un enemigo `stunned` usa su caja actual.

**Pisoton (`Character.hitEnemy` / `bounce`, `Enemy.stomp`).** Mario: `vy = -300` (`bouncePwr`), `ny = min(ny, enemigo.hTop)`. Enemigo: contador de racha `numContStomps` (se pone a 0 al tocar suelo, salvo resorte); puntos por racha 100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000 y a partir de la 11 una vida (`STOMP_SEQ_MAX = 0` = 1UP); el valor es el mayor entre la racha y `scoreStomp` del enemigo; Goomba/Beetle pisados en el mismo ciclo dan al menos 400 (`DOUBLE_STOMP`). El puntaje sale en `(nx, hTop - 50)`. Bajo el agua Mario no puede pisar (`canStompUnderWater = false`): recibe dano.

**Dano a Mario (`Character.takeDamage`).** Grande -> chico (con invulnerabilidad), chico -> muere. Ya implementado en `Mario.hit()`.

**Muerte de un enemigo (`Enemy.die`).** Por bola de fuego (dano 1000 >= vida, p. ej. Goomba 250), por bloque golpeado debajo (`gBounceHit`: 100 puntos + `StarBurst`), estrella o caparazon: se voltea (`scaleY = -1`, `ny -= height`), `vy = -200`, `vx = +-100` (se aleja de Mario), sin colisiones y se destruye al salir de pantalla. Puntos `scoreAttack` / `scoreBelow` / `scoreStar` en `(nx, hTop - 50)`.

**Choque entre enemigos (`Enemy.hitEnemy` / `shiftHit`).** Al solaparse, el que iba hacia el otro invierte `vx`; si ya estaban solapados, se separan `pen/2 + 0.2` px cada uno.

**Goomba.** Caja 28x30 (atlas), `xSpeed` 65 (`ENEMY_WALK_SPEED_NORMAL`; 90 con velocidad rapida), `gravity` 1400 sin tope de caida, empieza hacia la izquierda, frames `walkStart`/`walkEnd` (animacion al ritmo de los temporizadores del original) y `die`. Pisado: frame `die`, se queda 750 ms sin moverse ni golpear y se destruye. Puntos: pisoton 100 (racha), ataque 100, abajo 100, estrella 100.

## 3. Subfases
Orden acordado el 2026-12-09 (cada una deja el juego jugable, con pruebas y entrada en el log):

- [x] **4A. Base `Enemy` y Goomba (hecho 2026-12-10, pendiente de prueba en Brave).** `core/enemies.ts` (fisica, activacion por camara, choque entre enemigos, muerte voltea), pisoton/dano/racha de puntos en `Game`, bolas de fuego que matan, golpe desde abajo, vista (`ActorsView`) y `StarBurst`. Pruebas `tests/enemies.ts`.
- [x] **4B. Koopa verde y rojo (hecho 2026-12-13, pendiente de prueba en Brave)** (caparazon, patada, cadena de puntos, versiones aladas, el rojo no cae de los bordes). Ver seccion 6.
- [x] **4C. Piranha, Beetle, barras de fuego y podoboo (hecho y confirmado 2026-12-19).** Ver seccion 7. Requiere regenerar `atlas.json` (extractor actualizado).
- [x] **4D. Acuaticos y voladores (hecho y confirmado 2026-12-19; ver seccion 8):** Cheep (lento, rapido, saltarin con su spawner), Blooper, Lakitu + Spiney.
- [x] **4E. Hammer Bro, Bullet Bill y canones (hecho y probado 2026-12-20, ver seccion 9)** (3H.2).
- [x] **4F. Bowser, sus bolas de fuego, puente y hacha (hecho y confirmado 2026-12-21)** (3E.4). 4F.1 Bowser, Bowser falso, fuego y martillos (seccion 10); 4F.2 puente, cadena, hacha con Bowser y camara completa (L12-L15). Diferidos: musica de jefe (fase de sonidos); martillos, bolas de fuego y caida de enemigos al morir sin medir (L11).
- [ ] **4G. Pickups restantes** (3D.3). **4G.1 estrella y poder de estrella: hecho 2026-12-21, pendiente de prueba (L17).** **4G.2 hongo venenoso, reloj, atomo y abeja de Hudson: hecho y confirmado 2026-12-22 (L18).** Martillo, ala (solo temporizador) y Exploding Rabbit hechos despues (L23, pendiente de prueba).
- [ ] **4H. Enredaderas** (3F.3): `Vine`, estado `ST_VINE` de Mario con sus sprites y cambio de area. **Hecho y confirmado 2026-12-22 (L21).**
- [x] **4I. (hecho 2026-12-22, L22; pendiente de prueba) Paletas de enemigos por tema/skin** (si no se resuelve antes con cada enemigo) y limpieza de enemigos cercanos al reaparecer en el punto medio (`HW_ENEMY_REMOVAL_DIST`). **Reabierta 2026-12-23: faltaba la hoja de enemigos propia de cada skin. Hecho (L28), pendiente de prueba.**
- [ ] **4J. Nado** (`core/water.ts`): areas de agua y ala. Brazada, gravedad bajo el agua, superficie, succion de los pozos, sin pisoton, burbujas y olas. **Hecho 2026-12-23 (L27), pendiente de prueba.** Sonido de brazada: fase de sonidos. Velo de agua por encima de los personajes (L29), pendiente de prueba.
- [x] **4K. Enemigos que faltan** (hecho 2026-12-24, L30; pendiente de prueba): `enemyBarrel`, `enemyCrab`, `enemyFly`, `enemyFireEnemy`, `enemyIcicle`, `enemySpikeTop` (`core/specialEnemies.ts`). `barrelSpawner` no aparece en ningun nivel y no se porto; `enemySpiney` colocado en el nivel queda en 9B.

## 4. Preguntas abiertas / supuestos
- Mientras Mario muere, los enemigos se congelan (como en SMB); no verificado en el AS3.
- Pisoton bajo el agua: depende de la fisica de agua de Mario (aun no portada); el gancho `canStomp` queda en `true`.
- Paletas de enemigos por tema (Goomba marron/azul/gris): 4I.

## 5. Notas de implementacion de 4A
- Codigo: `core/enemies.ts` (`Enemy`, `Goomba`, `stepContacts`), `StarBurst` y `Fireball.hitEnemy` en `core/actors.ts`, `Mario.bounce`, `World.viewLeft/playerX`, llamada `stepContacts` en `Game`, vista de enemigos en `graphics/actorsView.ts`. Pruebas: `tests/enemies.ts`.
- Muerte volteada: `scaleY = -1; ny -= height` (ver L2 del log).
- Animacion de caminar: 2 frames, contador propio por enemigo con el temporizador ANIM_SLOW (periodo real 133 ms, ver L3), solo en pantalla (ver L1).
- Los enemigos a menos de 6 tiles del punto medio se eliminan al reaparecer ahi; la misma limpieza al salir de una tuberia (`leavePiranhas`) queda para 4C.

## 7. Notas de implementacion de 4C
- **Atlas:** el Beetle (y Cangrejo, Mosca, Cheeps, Icicle, Barril, Fire Enemy) usaban un sprite sin nombre (forma de 40x82) como mascara de recorte en vez de `SkinMask`; `tools/extract_atlas.py` ahora lo reconoce (tamano = limites de la forma x escala) y limita el recorte a 4 px bajo el origen para no incluir la celda vecina de la hoja. **Hay que regenerar `atlas.json`** con el comando de `docs/guide/RUNNING.md`.
- **Piranha (`core/piranha.ts`):** estados below/rise/above/lower, 75 px/s, 46 px de recorrido, espera de 1 s; solo sube si Mario no esta a menos de 2 tiles (rojo 1.4) ni encima de la tuberia; boca abierta/cerrada con el timer SLOW; se dibuja detras del suelo; inmune a pisotones; invulnerable mientras esta abajo tras bajar (`stopHit`); la bola de fuego lo mata (+200). Versiones `UpsideDown` (techo).
- **Beetle (`Beetle` en `core/koopas.ts`):** Koopa que no se da la vuelta en bordes, inmune a bolas de fuego, caparazon sin fase de patas, puntos 100/100/200.
- **Barras de fuego y podoboo (`core/hazards.ts`):** barra de 6 (12 "Long") bolas separadas 16 px girando 106 grados/s (Left antihorario), hitbox = rectangulo del `HRect` rotado (SAT). Podoboo: espera 750 ms la primera vez y luego 750..2000 ms al azar bajo el escenario, salta a 700 px/s (gravedad 800, tope de caida 400) y se voltea al caer. Ambos solo se actualizan cerca de la pantalla. Suponemos el timer FAST para la animacion de las bolas (no verificado en el original).
- Pendiente: `leavePiranhas`/`destroyNearbyEnemies` al salir de una tuberia (4I).

## 8. Notas de implementacion de 4D (en curso)
- **4D.1 (hecho): Cheeps nadadores y Blooper (`core/swimmers.ts`).** Level.as ignora el nombre Fast/Slow del mapa y tira una moneda: rojo `CheepFast` (100 px/s) o verde `CheepSlow` (50 px/s), siempre hacia la izquierda, "wave" (±1 tile, 20 px/s) o recto al azar, con un desplazamiento aleatorio de -2..+2 tiles dentro de la banda de agua. El Blooper se hunde a 80 px/s, tras 200 ms (233 con la regla del timer) pasa a "ready" y arranca a nadar hacia Mario cuando este esta mas arriba (acelera 700 px/s^2 hasta 50 px de subida, luego friccion). Pisable solo fuera de niveles `water` (+1000). Ninguno colisiona con terreno ni enemigos. Dados inyectables: `rng` en `core/enemies.ts`.
- **Atlas:** `Bloopa`, `Lakitu`, `HammerBro` y `BulletBill` se exportan con el nombre de la clase (no `MovieClipInfo_*`): anadidos a `EXTRA_CLIPS` de `tools/extract_atlas.py` (**regenerar `atlas.json`**).
- **4D.2 (hecho): Cheeps voladores y su generador (`core/spawners.ts`).** `EnemySpawner` (actor invisible por area) con zona `flyingCheepStart..End`; maximo 2/3/4 cheeps vivos (facil/normal/dificil); espera aleatoria de 600..1050 ms (el original suma `MAX_SPWN_DEL` en vez de `MIN`) y solo crea si Mario sigue en la zona. Cada cheep sale de debajo de la pantalla con vy -555 y gravedad 375 (650 al morir), en una columna de pantalla fuera de los 240 px centrales, con velocidad 50..250 hacia donde va Mario (250 si corre); solo puede volar hacia la izquierda si Mario lleva 2 s sin ir a la derecha. Se pisan (+200) y se eliminan al salir de pantalla pasados 250 ms.
- **4D.3 (hecho): Lakitu y Spiney (`core/lakitu.ts`, `LakituSpawner` en `core/spawners.ts`).** El generador crea el primer Lakitu en cuanto Mario entra en `lakituStart..End` y uno nuevo tras 40x397 ms (48 facil, 16 dificil) cuando no queda ninguno. El Lakitu entra por la derecha (y = 3 tiles, o la mitad de la pantalla con `lakituEndMiddle`), se coloca a 2 tiles del borde, acelera 200 px/s^2 hacia Mario (vxMax 200) y, si Mario mantiene una direccion 800 ms, se adelanta en ella (vxMax sube con la velocidad de Mario); ciclo de 1.5 s normal + 250 ms escondido, tras el cual lanza un Spiney si hay menos de 2/4/6; se va hacia la izquierda (100 px/s, timers congelados) cuando Mario pasa del final de la zona. Pisable (+800). El Spiney (hereda del Goomba) sale como bola (vy -300), al aterrizar camina hacia Mario, no es pisable, y al golpear el bloque bajo sus pies da un salto (350) en vez de morir. `fx` (friccion) solo la aplica Sophia en el AS3: el Lakitu no tiene friccion; aceleracion/limites portados tal cual.
- Verificado con el usuario (2026-12-19). Diferencia conocida: ver L7 en `PHASE4_LOG.md` (rebote de 2-7 px al ir pegado al borde derecho).

## 6. Notas de implementacion de 4B (Koopa)
- **Archivos:** `core/koopas.ts` (clase `Koopa`), `core/enemyFactory.ts` (`makeEnemy`; evita el ciclo `enemies` <-> `koopas`), cambios en `core/enemies.ts` (ganchos `preMove`, `onWallHit`, `hitEnemy`, `onMarioContact`, `harmless`, `bodyHeight`, `live`). Pruebas `tests/koopas.ts`.
- **Estados:** `walk`, `fly` (alado), `shell` (quieto), `kicked` (girando). Caja 28x28 (la caja `hit2` de la cabeza no daña ni se pisa para Mario). Salud 600 (900 alado); fuego (1000) siempre mata y muestra el caparazon volteado.
- **Pisoton:** caminando -> caparazon (+100 con racha); alado -> pierde alas, camina hacia Mario si esta en el aire, **`red = false`** (el sprite sigue rojo pero ya no evita bordes) y vale 400 aunque ya camine (los valores no se reinician); pisar un caparazon en movimiento lo detiene.
- **Caparazon quieto:** `SHELL_TMR_1` 3800 ms -> aparecen las patas (parpadeo con el timer VERY_SLOW) -> `SHELL_TMR_2` 900 ms (ventana de bonus) -> `SHELL_TMR_3` 250 ms -> camina. Los temporizadores se pausan fuera de pantalla (`LevObj.removedLsr` -> `stopTimers`), aqui solo corren mientras esta activo. Los retardos pasan por `timerPeriod` (ver L3).
- **Patada:** al tocarlo (cualquier lado, sin dano para Mario); 360 px/s en suelo, 190 en aire, lejos de Mario; 250 ms sin dano ni pisoton despues; puntos 400 (sin racha), 500 (racha de pisotones > 0 o patas fuera) o 1000 (ultimos 250 ms). Rebota en paredes con `StarBurst`, rompe ladrillos (bloques de item rebotan) y mata todo enemigo que toca: 500, 800, 1000, 2000, 4000, 5000, 8000 y luego vida.
- **Rojo:** sondea el suelo 2 px por delante del centro (`HitTester.checkNextTile`) y da la vuelta al borde; el verde cae y, al aterrizar, se vuelve hacia Mario.
- **Alados:** verde salta (vy -400 en cada aterrizaje, ~61 px); "horizontal" oscila +-85 px en x (1.5 rad/s) y barre +-16 px en y; rojo oscila +-85 px en y. Los dos guionados ignoran el terreno (flotan en espacio abierto).
- **Golpe desde abajo:** no muere: sale despedido como caparazon (vy -350, gravedad 1500, vx +-65 alejandose del bloque).
- **Animacion:** todas (caminar, alas, giro) usan el temporizador compartido lento (periodo real 133 ms, ver L3), con contador por objeto como el Goomba.
- **Pendiente:** paletas por tema y azul (4I), sonidos, y colisiones con el terreno de los alados guionados.

## 9. Notas de implementacion de 4E (hecho y probado)
- **Hammer Bro (`core/hammerBro.ts`, AS3 `enemies/HammerBro.as`):** oscila +-16 px a 30 px/s; salta con temporizador aleatorio 600-2000 ms (alto 625 o bajo 200; alto si esta en la fila `rows*32-64`, en castillo/subsuelo o sobre algo que no sea ladrillo; bajo si esta en la fila 5) y atraviesa el suelo mientras salta (alto: hacia arriba; bajo: al caer, hasta 2 tiles); lanza un martillo cada 300-1200 ms (brazo arriba 250 ms antes); mira hacia Mario; tras 27 s (o si se llama `...Chase`) camina hacia el a 65 px/s. Salud 800 (un fireball lo mata), 1000 puntos. Altura de cuerpo 48 (el arte; la celda de 98 px del clip esta casi vacia) para colocar el martillo (1,2 alturas sobre los pies) y voltearlo al morir. Hook nuevo `Enemy.solidCell` para quitar el suelo de sus colisiones.
- **Hammer:** parabola (vx 120, vy -200, gravedad 500, cae como maximo a 500), gira 4 frames, caja alternando plana (30x12) y vertical (12x30), atraviesa todo, hace dano a Mario (es un `Hazard`), se elimina fuera de pantalla o bajo el escenario.
- **Bullet Bill (`BulletBill`, `BulletBillSpawner`, `makeBillSpawner`):** vuela a la izquierda a 170 px/s ignorando terreno y enemigos; blindado (el fireball no lo daña); pisable (200). El generador (zona `bulletBillStart..End`, una por area) crea uno a la vez, 250 ms despues de que no haya ninguno, en el borde derecho, en la fila de Mario +-2 tiles (limitada a 3..rows-1).
- **Canones (Bill Blaster, `Canon` en `core/hammerBro.ts`):** en el mapa son `groundBillBlasterTop/Middle/Bottom` (el primer analisis buscaba `Canon` y concluyo mal que no habia). Uno por tile `Top`; temporizador 1000-3500 ms; dispara un Bullet Bill hacia Mario (maximo 2 vivos de canon) si Mario esta a mas de 2 tiles en horizontal; la bala sale por detras del blaster pero delante del resto de tiles (profundidad propia `behindBlaster`) durante 1 tile, y deja un `CanonSmoke` (CanonSmokeMc, 4 frames).
- **Altura al morir:** el Bullet Bill se levanta ~30 px (medido en el video del original), no 48.
- **Paleta azul del Hammer Bro (subsuelo/castillo):** 4I. Tests: `tests/hammerbro.ts`.

## 10. Notas de implementacion de 4F.1 (Bowser, hecho, pendiente de prueba en Brave)

Codigo en `core/bowser.ts` (fuente AS3: `Bowser.as`, `BowserFake.as`, `BowserFireBall.as`, `BowserFireBallSpark.as`, `Hammer.as`, `Level.as`).
- **Bowser:** camina a la izquierda a 30 px/s dentro de [inicio del puente + 3 tiles, fin del puente + 1 tile] (`setBridge`, calculado de los tiles `bowserBridge`); si Mario queda a su derecha y esta en el suelo corre tras el a 62 px/s mirando a la derecha. Salta (280) cada 0,4 a 3 s. Caja del cuerpo 29x48; la cabeza (`hit2`, 14..44 px delante, 34..61 px sobre los pies) tambien hace dano (`Enemy.extraBoxes`). No es pisable. 5 bolas de fuego de Mario lo matan (5000 puntos); al morir muestra el frame `die_N` (N = mundo).
- **Fuego (tipos `Fireball` y `FireballHammer`):** cada 1,5 a 3,5 s se detiene 450 ms con la boca abierta (frame `prepareFire`), lanza una bola (max 2 vivas) que vuela a 160 px/s a la izquierda derivando 3 px por frame hacia una de tres alturas (0,5 / 1,5 / 2,5 tiles sobre el suelo), y 300 ms despues retoma el paso (40% izquierda, 60% derecha). La bola suelta una chispa cada 2 frames del ciclo (`BowserSpark`, cae a 60 px/s). Si Bowser no esta en pantalla la bola entra por el borde derecho: eso lo activa la zona `bowserFireBallStart` cuando Mario la pasa.
- **Martillos (tipos `Hammer` y `FireballHammer`):** uno cada 40 a 200 ms (max 6 vivos); el `Hammer` de 4E se generalizo (`Hammer(thrower, hWidth, height, first)`) y usa los frames `bowser*` de `HammerMc`.
- **BowserFake (4-2):** igual, pero camina +-5 tiles alrededor de su sitio y usa `BowserFakeMc`, `BowserFakeFireBallMc` y los martillos `bowserFake*`.
- **`poorBowserFighter`:** los objetos con esa propiedad (bloques de hongo cerca de Bowser) son solo para Simon y Ryu; `parseLevel` los oculta para Mario (Level.as).
- **Aproximaciones (ver PHASE4_LOG L9):** temporizadores de Bowser corren siempre (no solo con el activo); "en pantalla" = su sprite toca los 512 px visibles; frame del Bowser falso al morir; altura de caida `sy=400`.
- Pruebas: `tests/bowser.ts`.


Ver L11 de PHASE4_LOG.md: camara de arena (`core/camera.ts`), gravedad de Bowser y fix de crecer bajo techo.
