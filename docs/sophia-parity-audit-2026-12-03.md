# Sophia parity audit — 2026-12-03

## Scope

This pass revisits the original ActionScript implementation in:

- `src/com/smbc/characters/Sophia.as`
- `src/com/smbc/projectiles/SophiaBullet.as`
- `src/com/smbc/graphics/SophiaBase.as`
- `src/com/smbc/displayInterface/SophiaHoverBar.as`
- `src/com/smbc/ground/ItemBlock.as`
- `src/com/smbc/projectiles/Projectile.as`

The goal is behavioral parity, not a visual approximation. The original source remains authoritative when the current port differs.

## Findings and changes

### Direction-change animation

- Original `Sophia.pressLftBtn()` / `pressRhtBtn()` only start `BASE_TURN_TMR` when the base is in a horizontal/turn frame and up-aim is not active.
- Original `sophiaPressUpBtn()` stops `BASE_TURN_TMR` and holds the base at `diag` while `MOVE_PARTS_TMR` moves it toward `up`.
- The port previously started a turn as soon as facing changed, even while the up-aim pose was still transitioning back to horizontal.
- The turn timer is now gated on the horizontal pose and local Sophia facing, preventing a stale turn animation from appearing over the intermediate aim pose.
- The SWF subclip's own frame registration remains authoritative; this change deliberately does not add a synthetic position offset to turn frames.

### Jump and hover

- Original `pressJmpBtn()` starts hover on a subsequent jump-button press, then explicitly calls `setJumpRise(false)`.
- The port previously allowed the fixed jump-rise apex clamp to remain active after hover engaged. Hover now clears that jump segment and its target.
- Original hover applies a per-update upward impulse of 40 and clamps vertical speed to -100; while hover is active, gravity must not counteract that impulse. The port now suspends gravity during Sophia hover.
- Original hover fuel is eight units, consumed on the 300ms timer; recharge is one unit per 2000ms. Existing discrete timers are retained.
- The button remains a hold-to-hover action after the second press: releasing it ends active hover, matching `relJmpBtn()`.

### Hover meter

- Original `SophiaHoverBar` is a foreground clip at (30, 100).
- `updateDisplay(hoverRemaining)` selects Flash frame `hoverRemaining + 1`.
- The renderer now draws the extracted `SophiaHoverBar` clip in screen space only when `UPG_hover` is active. The web asset renderer accepts one-based Flash frame numbers, so it uses `hoverRemaining + 1` after clamping the remaining fuel to 0–8.

### Cannon projectile orientation

- Original `SophiaBullet.setDir()` does not derive sprite rotation from `atan2(vy, vx)`.
- Floor-horizontal shots retain the clip's native orientation; up shots use the original 270/90 facing angles plus surface rotation; wall-tangent shots use `-sophia.rotation * dirNumHorz`.
- A shared `getSophiaBulletRotation()` now applies those rules to ordinary cannon shots and Triple Missiles. Homing Missiles continue to rotate toward their target as in the original.

### Interactive blocks and pickups

- Original `Projectile` registers `HT_BRICK`; Sophia shots therefore participate in block collision rather than passing through ItemBlocks.
- The original `Brick.confirmedHitProj()` calls `bounce()` for a block with a contained item; it does not call `addObj()` for ordinary Mushroom/upgrade blocks. The port now reproduces that: a Sophia shot bumps and disables the ItemBlock without releasing its contained pickup. Coin blocks are handled separately.
- Empty bricks use the original 125 health threshold (`HealthValue.BRICK`). Sophia normal / Hyper / Crusher / Triple Missile shots deal 100 / 200 / 300 / 400 damage respectively. Normal shots are consumed on impact; Triple Missiles deal 400 damage and are consumed when that damage disables the Brick. Homing Missiles explicitly remove `HT_BRICK` and ignore blocks. Homing Missiles explicitly remove `HT_BRICK` and ignore blocks.
- Pickup resolution remains tied to player head-hits / ordinary ItemBlock activation, not cannon impacts. The block pickup resolver and Sophia collection paths cover coins, stars, mushrooms, Fire Flowers, one-ups, vines, and Sophia `UPG_*` / `REG_*` pickups.
- Classic-upgrades mode converts a duplicate Sophia Mushroom to Fire Flower and grants the classic Crusher / Wall Climb / Ceiling Climb / configured-weapon bundle. Modern mode follows the ordinary ItemBlock path: `Brick.addObj(IT_MUSHROOM_RED)` calls `Pickup.generateNextUpgrade()`, which uses `StatManager.getRandomUpgrade()` to select hover, crusher, wall climb, ceiling climb, then missile ammunition. Generated upgrades are tracked immediately in `sophiaViewedUpgrades`, so consecutive blocks do not repeat a pickup before it is collected.
- The full SMB, Lost Levels, and Special XML datasets contain several distinct regular pickups (e.g. Star, OneUpMushroom, PoisonMushroom, Clock, Vine, Wing, Hammer, Atom, HudsonBee, ExplodingRabbit), and the resolver has corresponding handling. The default first stage does not contain every pickup, so manual testing should use the relevant later stages rather than treating 1-1's contents as the complete catalog.
- Enemy drops for Sophia intentionally remain the original 25% missile-ammunition drops selected by `Sophia.updDrops()`; arbitrary upgrade drops from enemies would not be faithful to the source.

## Automated regression coverage added

- Floor horizontal / up-aim / left-wall / right-wall cannon rotations.
- Second-press hover ends the fixed jump-rise segment.
- Gravity is suspended while hover is active; vertical speed remains clamped to -100.
- Direction changes during the up-aim transition do not start the horizontal turn clip.
- Sophia cannon shots now bump/disable ordinary ItemBlocks without releasing the contained item, matching `Brick.bounce()`; a dedicated regression verifies this.

## Remaining verification

- Run the automated test, TypeScript, and production-build workflows for the latest code commit.
- Manually compare turn frames, wheel/base registration, hover meter art, and all pickup variants against the supplied original SWF in a browser.
- Exercise jump/hover with keyboard and gamepad, including press/release sequences, landing, wall detachment, water entry, and damage.
- Confirm pickup availability in every campaign/area. The current automated checks verify item resolution paths, not that every original pickup appears in a particular level's layout.
- Do not mark Sophia 1:1 until the manual comparison is complete and any discrepancies are corrected.

## Resultados de la revisión del 3 de diciembre (última pasada)

- Se corrigió la composición de transformaciones de los MovieClips: Canvas ahora reproduce translate * rotate * scale de Flash. Añadidas pruebas de ángulos de disparo en orientación horizontal y sobre paredes.
- La transición de dirección ahora respeta el estado diag/up: el facing se actualiza al soltar el apuntado, sin forzar un frame turnStart sobre el clip intermedio.
- El botón de salto/hover se libera de forma robusta, incluyendo cambios de foco/pestaña; el primer consumo de hover espera 300 ms.
- SophiaHoverBar ya se dibuja con su clip/frame original y el fotograma AS3 de base 1 (`hoverRemaining + 1`).
- Los disparos normales de Sophia se consumen al tocar ladrillos/ItemBlocks. Los ItemBlocks hacen bounce y quedan deshabilitados, pero no liberan el objeto contenido al recibir un proyectil (el original `Brick.confirmedHitProj()` llama `bounce()`, no `addObj()`). Los ladrillos vacíos acumulan el daño original: 100 normal, 200 Hyper, 300 Crusher y 400 Triple Missile frente a 125 de salud. Homing Missiles ignoran ladrillos.
- Se añadió el modo de QA #debug-pickups para probar Mushroom, Fire Flower, Star, OneUp, Poison Mushroom, upgrades Sophia y munición sin modificar los niveles originales.
- La paridad visual completa sigue sin certificarse: falta que el usuario valide en navegador y comparar los frames reales de cada clip con el SWF en movimiento.

- El salto de Sophia respeta el retardo original de 60 ms de BASE_VERT_TMR, el rebote previo de 4 px y los impulsos/segmentos por orientación; no se hereda el doble salto o swim-jump genérico.
- SophiaHoverBar permanece oculta hasta desbloquear UPG_hover; el índice cero-based del renderer corresponde al frame AS3 hoverRemaining + 1.

- Se reproduce engagedHover: frame estático hover tras soltar, transición inicial hoverTrans de 60 ms, ruedas sin desplazamiento horizontal durante aim-up y reactivación limitada por orientación (suelo sí; pared/techo requiere desactivar/aterrizar).

- Tests de regresión distinguen el daño acumulado de la bala normal, el impacto de Triple Missile y el bounce/desactivación de ItemBlock sin liberar su contenido.


### Jump, hover engagement and pickup QA (revisión adicional)

- Sophia's grounded jump now waits for the original 60ms `BASE_VERT_TMR` startup and uses the matching 4px chassis bounce pose. Releasing jump during that startup does not cancel the jump; it only sets the released-button state used after the fixed jump-rise segment.
- Airborne jump input no longer falls through to the generic character double-jump or swim-jump path. Surface-supported jumps retain the original horizontal/vertical jump segments.
- `sophiaHovering` (button currently held) and `sophiaHoverEngaged` (hover mode entered this airborne phase) are modeled separately. The first engagement plays the original 60ms `hoverTrans` wheel clip; releasing the button stops the flames but keeps the hover wheel pose and engagement state until landing/deactivation.
- Releasing and pressing again on floor orientation can re-engage hover without replaying `hoverTrans`; wall-supported states cannot incorrectly re-engage after engagement. Entering water, landing, goal slide, and detaching/jump transitions clear the corresponding support/engagement state.
- The 300ms hover drain timer pauses on release and resumes its remaining interval; it is not reset to a fresh 300ms on every press. Gravity is suspended while active hover applies its -100px/s upward cap.
- The opt-in QA overlay is available at `#debug-pickups` while playing Sophia. Keyboard keys spawn test pickups in front of the character; this does not alter level data or normal gameplay:

| Key | Pickup |
|---|---|
| 1 / 2 / 3 / 4 / 5 | Mushroom / Fire Flower / Star / 1-Up / Poison Mushroom |
| 6 / 7 / 8 / 9 / 0 | Hover / Wall Climb / Ceiling Climb / Crusher / Hyper |
| - / = | Missile upgrade / Homing Missile upgrade |
| [ / ] | Missile ammo / Homing Missile ammo |
| F1–F7 | Coin / Hammer / Wing / Clock / Atom / Hudson Bee / Exploding Rabbit |

- Use this overlay to validate pickup appearance, collection, sounds, upgrade effects, and ammo HUD without adding non-original items to campaign maps.


### Deactivación por daño y restricciones de contexto

- Daño recibido por Sophia ahora ejecuta la misma desactivación de hover que `landOnGround()`: apaga hover activo, limpia `engagedHover`, reproduce `hoverTrans` durante los 60 ms originales y marca el botón de salto como liberado. También cancela el tramo de salto fijo y limpia su objetivo. El temporizador de drenaje conserva su tiempo restante.
- Al entrar en una enredadera, Sophia desactiva hover y no puede saltar ni activar hover desde el estado de vine; el original ignora `pressJmpBtn()` en `ST_VINE`.
- El inicio de salto y hover se ignora durante `ST_WALL_TRANS`, igual que el retorno temprano de `Sophia.pressJmpBtn()`.

### CI

- CI del commit `716b44a` (run `47245095661`) pasó: 261 pruebas unitarias, `tsc --noEmit` y `vite build`.
- CI del commit `e22efd1` también pasó tras añadir validación de clips y etiquetas Sophia al extractor de assets. La paridad visual completa sigue pendiente de la prueba manual en navegador contra el SWF.

- Keyboard blur/visibility loss now clears both the pressed-key snapshot and previous-input edge state. Sophia also treats an unheld jump button as released even when the corresponding keyup edge was lost; a regression test confirms hover can be engaged again after focus recovery.
- Additional regression coverage now includes Sophia damage deactivation, vine restrictions, the moving-platform jump windup, and focus-loss recovery.
- El head actual ya cuenta con una ejecución completa de CI satisfactoria: 261 pruebas, TypeScript y build de producción.


- The QA injector now covers every distinct regular pickup family present in the supplied campaign XML, in addition to Sophia's own upgrades and ammunition. A table-driven regression test verifies all original `ContainedItem` identifiers normalize to the runtime kinds used by rendering and collection.


### Direction input edge parity

- `Sophia.pressLftBtn()` / `pressRhtBtn()` are event-driven: they do not update `sophiaScaleX` while `sophiaUpBtn` is held or while the base label is fully `up`. A held horizontal direction does not replay a missed turn after the base has started returning to `diag`.
- When a new horizontal press arrives during the return-to-horizontal `diag` pose, the original starts `BASE_TURN_TMR` but holds the base clip until `MOVE_PARTS_TMR` restores the horizontal registration. The port now tracks directional press edges, advances the 120ms turn timer behind the pose transition, and only renders the turn frame after the pose is horizontal.
- Regression coverage verifies the frozen `diag` pose, deferred turn frame, full-`up` no-turn case, and the absence of a synthetic position offset.


### Modern Sophia Mushroom ItemBlock progression

- `Brick.addObj(IT_MUSHROOM_RED)` calls `Pickup.generateNextUpgrade()`, which delegates to `StatManager.getRandomUpgrade()`. This is the ordinary red Mushroom ItemBlock path, not only a stored/full-powerup path.
- Modern Sophia's available pool is offered without repeats: hover, crusher, wall climb, then the replaceable ceiling-climb upgrade. Once those upgrades are owned, the original max-tier pool returns missile or homing-missile ammunition.
- Classic-upgrades mode converts a duplicate Mushroom into Fire Flower and grants the classic Crusher / Wall Climb / Ceiling Climb / configured-weapon bundle.
- The port's resolver accepts an injected random function for deterministic tests while defaulting to `Math.random` in play.


### Hover meter frame indexing correction

- The asset renderer accepts one-based Flash frame numbers (`getFrame()` indexes `frames[frameNum - 1]`). `SophiaHoverBar.updateDisplay()` selects `hoverRemaining + 1`; the renderer now applies the same conversion and clamps to the nine original states (empty through full). Regression coverage checks all endpoints and an intermediate value.


- The global `powerupMode: classic` now also activates Sophia's classic Mushroom/Fire Flower progression and pickup bundles, even when the optional `classicUpgrades` override is disabled. This matches the original `StatManager.addCharUpgrade()` powerup-mode gate; the override can still enable the classic Sophia bundle independently.


### Original non-Sophia-specific pickups restored

- `Clock` adds `Clock.TIME_TO_ADD = 100` seconds; it does not activate the stopwatch freeze.
- `Wing` forces water stats for the original 10-second timer; it is not a high-jump upgrade. The port tracks the temporary effect on the hero and includes it in the water-state calculation.
- `Atom` kills enemies in the current viewport, matching `Level.killAllEnemiesOnScreen()`; it is not a short-radius four-damage explosion.
- `ExplodingRabbit` invokes the full-powerup path, distinct from Atom. The port now grants the corresponding character upgrade/weapon bundle and restores Sophia's hover and missile resources.
- Regression tests cover Clock, Wing, Atom, Exploding Rabbit, and ordinary modern duplicate Mushroom behavior.


### Ordinary ItemBlock Mushroom generation — source correction

- `Brick.addObj(IT_MUSHROOM_RED)` directly calls `Pickup.generateNextUpgrade()`; this is the ordinary red Mushroom ItemBlock path, not only a stored/full-powerup path. In modern-upgrades mode that factory delegates to `StatManager.getRandomUpgrade()`, selecting Sophia's available upgrade pool and eventually missile ammunition. The port restores this sequence; classic-upgrades mode still converts a duplicate Mushroom to Fire Flower.


### Damage transition and held-jump reset

- Original `Sophia.takeDamageStart()` calls `landOnGround()` even when the hit occurs during a jump. The Sophia override deactivates hover, stops `jumpRise`, clears the fixed jump target, and starts the same 60ms chassis bounce. The port now performs that state reset on damage instead of leaving the previous jump apex active behind the damage animation.
- Regression coverage verifies damage while jump-rise and hover states are active, including the released-jump state needed for the next fresh press.


### Hover engagement across wall and ceiling attachments

- Sophia's generic `onGround` flag is also used during wall/ceiling attachment; only the floor landing path invokes the original `landOnGround()` reset for `engagedHover`. Support detection now treats only floor/platform contact as landing. This prevents a first hover engagement from being cleared on a wall and then re-engaged before returning to the floor.


### Jump-button press edge

- The original `Sophia.pressJmpBtn()` marks the jump button unreleased immediately when the first press arms `BASE_VERT_TMR`, before the 60ms takeoff delay. The port now clears `sophiaJumpReleased` at that same edge; releasing during the delay restores it, and hover still requires a distinct second press after takeoff.

- `HammerPickup` creates an attached `HammerWeapon` for 10 seconds; it alternates `above` / `side` poses every 75ms, follows the player, and kills enemies touching its hitbox. The port now models the persistent weapon state, pose, hitbox, and render clip instead of treating the pickup as a permanent hammer subweapon or a thrown projectile.


### Hover deactivation transition

- Original `deactivateHoverMode()` sets both wheel clips to `hoverTrans` and runs `WHEEL_TMR` for exactly 60ms before normal rolling resumes. The port now preserves this exit transition on floor landing, damage, water entry, vine attachment, and flagpole completion. Releasing the jump button is intentionally different: original `relJmpBtn()` leaves `engagedHover` true and holds the wheels on the static `hover` frame until deactivation.


### Latest verified CI — hover exit transition

- Current implementation commit: `f3c9cab89f`.
- Workflow: [47244669730](https://github.com/AngBan2x/new-super-mario-bros-crossover/actions/runs/47244669730) — success.
- Automated suite: 8 files, 261 tests passed; TypeScript and production build passed (1,693 modules transformed).
- The latest change restores the original 60ms `hoverTrans` wheel exit sequence on landing, damage, water entry, vine attachment, and flagpole completion. Releasing jump remains distinct: it holds the static `hover` wheel pose until the original deactivation event.
- Manual visual comparison against the supplied SWF and real browser/gamepad playtesting remain required for 1:1 acceptance.


### SWF clip verification and extraction contract

The supplied SMBC4 SWF was inspected at the timeline level; the extraction check now requires these original clips and labels before treating the Sophia asset set as valid:

- `SophiaHoverBar`: 9 frames (fuel 0–8 maps to Flash frames 1–9).
- `SophiaBase`: 7 frames; labels `horz`, `turnStart`, `turn-2`, `turnEnd`, `diag`, `up`, `open`.
- `SophiaFrontWheel` / `SophiaBackWheel`: 11 frames each; labels `start`, `roll-1`, `roll-3`, `roll-4`, `end`, `water-1`, `water-2`, `hoverTrans`, `hover`, `hoverBigFlame`, `hoverSmallFlame`.
- `SophiaPickup`: 13 labels, including `hyper`, `crusher`, `hover`, `wallClimb`, `ceilingClimb`, `homingMissile`, `missile`, `thunder`, `homingMissileAmmo`, `missileAmmo`, `thunderAmmo`, `hoverAmmo`, `power`.
- `SophiaBullet` and `SophiaExplosion`: their original projectile/explosion labels are now required by the extraction check as well.

The required-clip validation prevents a missing interface or Sophia subclip from silently falling back to placeholder rendering.


### Sophia missile terrain collision correction

- Original `SophiaBullet.hitGround()` creates an explosion and destroys the projectile whenever the collision is not an active Brick. This applies to Triple and Homing Missiles as well as the primary cannon shots.
- Homing Missiles remove `HT_BRICK` only; they still collide with ordinary non-Brick ground and with blocks that have already been disabled.
- Triple Missiles collide with ordinary ground, damage active Bricks for 400, and end when that impact disables the Brick. They do not pass through ordinary ground or disabled blocks.
- Regression tests now distinguish active Brick pass-through for Homing Missiles from non-Brick terrain impacts, and verify Triple Missile terrain/brick termination.


### Turn animation timer synchronization

- Original `BASE_TURN_TMR` has two 60ms cycles. When a direction change occurs while the base is still in `diag`, `movePartsTmrHandler()` restores the horizontal pose and seeks to `turnStart + BASE_TURN_TMR.currentCount`.
- The web port now consumes the current frame's `dt` when starting the 120ms turn timer, so the visible turn sequence is not extended by one simulation frame. A deterministic 50ms-step regression verifies `diag → turnStart → turn-2 → horz` when direction changes during the return from up-aim.
- CI run 47246446383 for `0931ae2cb2`: 8 test files, 263 tests passed; TypeScript and production build passed (1,693 modules).


### Wall/ceiling hover detachment and pickup state persistence

- Original `Sophia.pressJmpBtn()` calls `checkDropFromWall(true)` before hover activation and calls `detachFromWall()` after entering hover. The port now checks the prospective floor HRect against visible solid tiles, refuses detachment if obstructed, and changes to floor orientation with support `none` when clear.
- `detachSophiaFromSurface({ onGround: false })` now preserves airborne support semantics rather than marking the player floor-supported. Regression tests cover both a blocked wall drop and a successful airborne detach.
- Modern Sophia ItemBlock upgrades are marked viewed when generated, not when collected, matching `StatManager.prepareNextUpgrade()`. That viewed list now survives both pipe area changes and same-campaign level transitions.
- Standard Sophia projectiles retain a shared `sophia_bullet` kind; their `damage` field selects Normal/Hyper/Crusher as 100/200/300. The block collision path now uses that damage value rather than assuming every cannon shot is normal.
- CI run 47247471965 for `da4106e8a3`: 8 test files, 268 tests passed; TypeScript and production build passed (1,693 modules).


## Revisión profunda de la implementación original (2026-12-04)

Esta revisión usa los fuentes AS3 versionados junto al port, no inferencias a partir del comportamiento observado. Fuentes primarias consultadas: `src/com/smbc/characters/Sophia.as`, `src/com/smbc/characters/Character.as`, `src/com/smbc/graphics/SophiaBase.as`, `SophiaWheel.as`, `SophiaHoverBar.as`, `SophiaPickup.as`, `SophiaBullet.as`, `FlagPole.as` y `CastleFlag.as`.

### Contrato original verificado

- **Salto desde suelo/techo:** `JUMP_PWR=400`, `JUMP_HEIGHT_VERT=82`; `jump()` selecciona el signo según `ROT_WALL_BOT`/la orientación horizontal. En agua, al no pulsar abajo, la altura cambia a `JUMP_HEIGHT_HORZ=130`.
- **Salto desde pared vertical:** `jump()` aplica el impulso normal horizontal de 400 y fija un recorrido de 130 px; el movimiento tangencial vertical se conserva y sigue sujeto al control/fricción del jugador. No debe sustituirse por una trayectoria fija en ambos ejes.
- **Contacto y adhesión:** el original no adhiere a una superficie solo por AABB. `checkWallsForClimb()` examina puntos de soporte, huecos, dirección tangencial, velocidad, escala/orientación y permiso de transición. `wallTransStart()` exige Wall Climb; el paso por techo exige además Ceiling Climb. Al iniciar transición, detiene ambos ejes, activa `defyGrav`, cambia a `ST_WALL_TRANS` y ejecuta el clip de transición. El final restaura posición, rotación, orientación, escalas y controles.
- **Temporización/animación:** ruedas 45 ms (rápido), base 100 ms (rebote rápido), giro de chasis 60 ms, recolocación de ruedas/base 50 ms por paso, transición de pared 25 ms por frame. El aterrizaje usa rebote único de 60 ms. El movimiento de piezas modifica el chasis y ambas ruedas; no es una animación de rueda aislada.
- **Hover:** drenaje por `LOSE_HOVER_TMR=300 ms`; recarga por `GAIN_HOVER_TMR=2000 ms`. La barra original está en (30,100) y selecciona `hoverRemaining + 1`. La comprobación de la cifra debe comparar el contador entero de ammo, el instante del TimerEvent y el frame seleccionado; no introducir un -1 visual arbitrario.
- **Munición:** los pickups originales entregan 6 Triple Missiles o 2 Homing Missiles (`MISSILE_PICKUP_VALUE` y `HOMING_MISSILE_PICKUP_VALUE`). SophiaPickup reproduce el sonido específico al recoger. Los límites, generación y selección de subarma deben corresponder al modo de juego y a las mejoras desbloqueadas.
- **Fin de nivel:** `Character.slideDownFlagPole()` libera controles y timers, fija escala horizontal positiva, velocidad X cero, velocidad Y del mástil, X del lado izquierdo del mástil, bloquea el estado y desactiva gravedad. Al terminar el deslizamiento, `stopFlagPoleSlide()` programa el delay; `flagDelayTmrLsr()` libera el bloqueo, restaura gravedad, pulsa derecha y programa el cambio de música. Sophia primero desactiva hover, restaura ruedas, reinicia las piezas, se desprende de la superficie y fuerza el chasis horizontal antes de delegar al flujo base.
- **Recursos visuales:** `SophiaBase.checkFrame()` devuelve de `turnEnd` a `horz`; `SophiaWheel.recolorBmps()` excluye explícitamente el bitmap de la llama al recolorear. Esta excepción es relevante para evitar que el efecto del propulsor adopte indebidamente la paleta del chasis.

### Corrección de runtime aplicada

La rama tenía un caso concreto incompleto en el salto desde techo: al colisionar durante el salto descendente con un bloque sólido, se cambiaba a orientación de suelo pero se conservaban `jumpRise` y `jumpTargetY`. El vehículo quedaba con velocidad vertical cero mientras el segmento de salto fijo seguía activo. Ahora el contacto cancela el segmento, limpia ambos objetivos/timers relacionados, marca el botón como liberado y fija `vy=0`, de forma que el siguiente ciclo pueda evaluar los contactos laterales desde la pose de suelo.

- Runtime: commit `5c9ace1` (`fix: end Sophia ceiling jump on solid contact`).
- Regresión: commit `878b63e` (`test: cover Sophia ceiling jump landing collision`).

### Pendientes que no deben darse por cerrados sin contraste

1. Completar la matriz de `checkWallsForClimb()` frente a `evaluateSophiaVerticalWallClimb()` y `evaluateSophiaHorizontalSurfaceClimb()`, incluidos falsos soportes, esquinas, huecos de un tile, plataformas y transición invertida.
2. Contrastar el estado de botones y velocidad al apuntar arriba mientras se cambia dirección; el original mantiene `sophiaScaleX`/el label del chasis separados de la escala de DisplayObject y detiene el timer de giro durante la elevación.
3. Seguir el ciclo exacto de `GAIN_HOVER_TMR`/`LOSE_HOVER_TMR` y `updateDisplay()` frame por frame.
4. Contrastar el código completo de `SophiaBullet` para rotación, selección de sprite, llama, expiración, adquisición de objetivo y animación de cada posición del Triple Missile; no inferir rotación de Triple Missiles a partir de la trayectoria.
5. Aislar la paleta del proyectil de las paletas de SophiaBase, ruedas y HoverBar. La excepción de la llama en `SophiaWheel.recolorBmps()` es una pista de que los elementos compuestos deben recolorearse por separado.
6. Reproducir el final de nivel desde cada altura válida del mástil y con Sophia inicialmente adherida a suelo, pared, techo y en hover. Validar flagpole, CastleFlag, posición de parada y auto-walk con la misma secuencia de timers del original.
7. Verificar el sistema de pickups completo (drops, ItemBlocks, catálogo visto/no visto, munición, límites, muerte y cambio de nivel) en modos moderno y clásico.

La CI automatizada no sustituye estas comprobaciones visuales/funcionales. No se declara paridad 1:1 hasta cerrar cada punto y contrastar los clips y coordenadas con los assets originales.


### Precisión adicional: proyectiles y paletas

La lectura completa de `SophiaBullet.setDir()` y `updateStats()` confirma:

- Los Triple Missiles se instancian en posiciones `top/mid/bot`. Su velocidad lateral inicial es ±120 px/s, se acelera el eje de avance y se aplica fricción `0.6` al eje lateral. El código original no reorienta continuamente el sprite con el vector de velocidad: conserva la orientación de lanzamiento.
- El Homing Missile fuerza `scaleX=1`, selecciona un enemigo visible elegible, actualiza su aceleración y aplica `rotation = atan2(yDist, xDist) * 180 / PI` cada actualización. Si pierde objetivo, intenta adquirir otro; si no encuentra ninguno, se desactiva y dispone de un timer de expiración de 2000 ms. Al reaparecer un objetivo, puede reactivarse antes de expirar.
- Los offsets de boca y orientación se calculan según `vertical`, `rotation`, `sophiaScaleX` y si el chasis está en el frame `up`: horizontal (12,25), apuntado arriba (8,50), con transformaciones distintas en paredes.
- `SophiaBullet.PAL_ORDER_ARR` usa `FLASH_GENERAL`; el flash pertenece al proyectil. `SophiaWheel.recolorBmps()` preserva el bitmap de la llama al recolorear. En el port, el renderizador ya fuerza paleta base para el vehículo Sophia y para `SophiaHoverBar` cuando se tiene Fire Flower; si el usuario observa lo contrario, queda como regresión visual pendiente de reproducir con el SWF y el mismo skin/configuración.
- En el port, el Homing Missile mantiene adquisición/re-adquisición y expiración inactiva de 2 s. Su `maxAge` no se aplica mientras es homing; no debe añadirse un límite fijo de vida activa.

CI de la regresión `ed4cd7b`: 8/8 archivos, 283/283 pruebas, TypeScript y build de producción aprobados (run 47373026716).


### Temporizador de recarga del hover: cobertura de pausa y reanudación

La implementación TS conserva por separado el tiempo restante de drenaje (300 ms) y de recarga (2000 ms). La comparación con `activateLoseHoverTmr()` y `activateGainHoverTmr()` en AS3 confirma que cada temporizador pausa al activar el proceso contrario y reanuda su intervalo parcial, en vez de reiniciarlo.

Se añadió una regresión que:
- avanza parcialmente el temporizador de recarga;
- activa hover y comprueba que el tiempo restante de recarga queda congelado;
- mantiene hover durante otro paso y vuelve a comprobarlo;
- suelta el botón y verifica que la recarga continúa desde el tiempo restante previo.

Commit de prueba: `336bfec` — `test: enable Sophia hover upgrade in recharge regression`.

La primera ejecución de CI detectó que el fixture no había desbloqueado `UPG_hover`, por lo que la entrada de activación no era válida; se corrigió el escenario de prueba sin modificar el runtime. CI `47391314698` pasó después con pruebas, TypeScript y build. La modificación amplía cobertura; no altera el runtime porque la lógica ya conservaba el intervalo parcial.
