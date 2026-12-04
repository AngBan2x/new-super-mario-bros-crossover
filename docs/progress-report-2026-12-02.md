# Informe de progreso — 2 de diciembre de 2026

## Alcance
Se contrastó el port con ActionScript 3 original. El SWF y el EXE solo se inspeccionaron estáticamente; no se ejecutaron.

## Cambios implementados

### Cámara
- Se reemplazó el seguimiento interpolado por scroll horizontal bidireccional al umbral central de 256 px, que corresponde al modo original predeterminado (`screenScrollsLeft = !Cheats.classicScreenScroll`; el cheat clásico está desactivado por defecto). Sin easing y con límites del nivel. Auto-scroll, scroll forzado, Bowser/axe, overrides y jugador descentrado siguen pendientes.
- `updateCamera()` se ejecuta una sola vez por paso desde `updateGameState()`, después de física, combate, proyectiles, pickups, enemigos y efectos. La física no debe actualizar la cámara por separado, porque eso duplicaría el auto-scroll y otros desplazamientos.
- Se portó el suavizado AS3 de `Sophia.checkState()` para `screenScrollPosOffset`: resta `scrollDist * 5 * dt`, aplica `Math.pow(0.01, dt)`, actualiza `scrollDist` y limpia el offset por debajo de `0.5`. Se suspende durante `sophiaWallTransitionActive`; todavía faltan los eventos de superficie que generan el offset. También están modeladas y probadas las reglas de cámara de `activateAttachToWall()` (acumular), `detachFromWall()` (reemplazar) y `wallTransStart()` (8/9 frames con compensación del offset previo); falta conectar esos eventos al movimiento y a las colisiones reales.
- Referencia: `Level.scrollScreen()`, `SCROLL_EDGE_DIST`, `DEFAULT_LEFT_SCROLL_POS` y `DEFAULT_RIGHT_SCROLL_POS` en `src/com/smbc/level/Level.as`.
- Pendiente: auto-scroll, scroll forzado, Bowser/axe, keepPlayerOnRight, overrides y jugador descentrado.

### Movimiento de Mario y Luigi
Valores verificados en `Mario.as`, `Luigi.as` y `MarioBase.as`:

| Parámetro | Mario | Luigi |
|---|---:|---:|
| Aceleración normal / correr | 350 / 350 | 200 / 285 |
| Fricción caminar / derrape | 0.075 / 0.03 | 0.2 / 0.33 |
| Fricción correr/agachado | 0.05 | 0.15 |
| Velocidad caminar / correr | 175 / 300 | 175 / 300 |
| Velocidad salto normal / correr | 400 / 420 | 370 / 430 |
| Umbral salto de carrera | 175 | 175 |
| Gravedad / caída máxima | 1500 / 600 | 1400 / 480 |

- El salto alto depende de la velocidad horizontal real, no de que Run esté pulsado.
- Se portaron las alturas de salto variable de `MarioBase`: Mario 38/84/112 px y Luigi 30/128/136 px (mínimo/normal/carrera), manteniendo el impulso vertical al salir del estado `defyGrav` y aplicando la fricción vertical original al cortar el salto.
- Se conserva la desaceleración al soltar Run en lugar de truncar inmediatamente la velocidad.
- Pendiente: agua, resortes, crouch/skid y los otros ocho personajes. Los valores confirmados no implican todavía física 1:1 completa.

### Renderizado y profundidad
- Se corrigió la inversión artificial de dirección de los enemigos.
- Se separaron grupos de decoración de fondo, normales, frontales y superiores.
- Las monedas se dibujan detrás del suelo; los power-ups emergentes se dibujan después del suelo y antes de plataformas/actores, siguiendo `AFTER_GROUND_STG_DCT` en `Level.setIndexOfStgObjs()`.
- La secuencia de mástil usa velocidad de bajada de 220 px/s y parada a 1.25 tiles del fondo, con desplazamiento horizontal de 6 px al terminar, según `FlagPole.as` y `MarioBase.as`.
- El destino de salida (`levelExit`) conserva el anclaje original en el borde izquierdo de la celda; se contrastó con `Level.as`, donde `objectToSpawn.x = currentX`.
- Se agregó la bandera del castillo con coordenadas relativas al `levelExit` y altura final `currentY - 4.85 tiles`, según `Level.as`; se omite en salidas de castillo grande y se dibuja tras completar el nivel.
- Se ocultan castillos decorativos en áreas `castle`; verificar visualmente que coincida con los calabozos y no oculte castillos de salida.
- Pendiente: portar por entidad las propiedades AS3 `behindGround`, `afterGround`, `bottomAo`, `bottomLayer`, `topLayer` e `inFrontOfEverything`.

### Bass
- Se oculta el subclip de cabeza de Mega Man para Bass, según la configuración de `MegaManBase.as`.
- Pendiente: comprobar todas las poses y capas.

### Audio
- Se ampliaron los mappings hacia sonidos extraídos originales para saltos, monedas, power-ups, tuberías, mástil, pisotón, ladrillos, enredaderas y varios personajes.
- Se añadieron ganancias en dB donde están documentadas en `SoundInfo.INFO_DCT`.
- Cues sin recurso/mapping siguen usando síntesis de respaldo.
- Pendiente: cobertura completa de efectos y loops. La inspección de `MusicInfo.as` confirmó que la música original depende de bancos externos NSF/NSFE, GBS, SPC y VGM/VGZ referenciados desde `assets/audio/seq/`; esos archivos no están presentes en el árbol versionado actual. También falta portar las playlists por área/personaje/consola, hurry-up y transiciones.

### Banner TitleBmp
- El extractor recorta el UV `[247, 7, 204, 125]` del bitmap CID 127 y publica el recurso como `titleLogo`.
- App y menús usan la imagen recortada, no la hoja completa.
- Los recursos/manifiestos son locales y no versionados: la extracción completada en Codespaces genera `title_logo.png` y actualiza `assets-manifest.json`.

## Verificación pendiente
No se afirma que estos cambios estén probados en ejecución. En Codespaces:
1. `python3 scripts/extract_smbc_assets.py ./original/smbc-original-extracted.swf`
2. `python3 scripts/extract_smbc_assets.py --check`
3. `npm test`, `npm run lint`, `npm run build`
4. Probar cámara al inicio, al cruzar el centro, borde derecho y áreas especiales.
5. Probar Mario/Luigi: aceleración, caminar, Run, soltar Run, derrape y saltos con velocidad horizontal menor/mayor a 175.
6. Comprobar monedas, power-ups, enemigos, Bass, bandera, castillo y banner.
7. Escuchar efectos a 100 % y 50 % de volumen SFX.

### Resultado recibido de Codespaces
- `npm test`: 5 archivos y 27 tests aprobados.
- `npm run lint`: `tsc --noEmit` terminó sin errores.
- `npm run build`: Vite produjo el bundle de producción correctamente.
- La búsqueda local reportó `./original/smbc-original-extracted.swf`, sin archivos listados en `assets/audio/seq/` ni banco de sonidos separado.
- El primer intento de extracción usó el marcador `/ruta/al/original.swf` y falló; se corrigió usando `./original/smbc-original-extracted.swf` y la extracción terminó correctamente.
- La extracción y la verificación `--check` se completaron en Codespaces según la salida compartida por el usuario: 573 PNG, 267 hojas BmdInfo, 289 fondos, 189 manifiestos de MovieClip, 12 clips SFX y campañas `smb` (33 niveles/62 áreas), `lostLevels` (52/110) y `special` (32/74). El extractor validó el payload SWF auténtico y reportó los recursos extraídos verificados. No se ejecutó desde esta sesión.

## Próxima investigación
- Auditar la cobertura de datos de campaña y que el juego pueda cargar/seleccionar áreas de las tres campañas extraídas; la extracción exitosa no valida todavía la navegación ni el gameplay de cada nivel.
- Completar los estados especiales de scroll; el seguimiento bidireccional por umbral predeterminado ya está portado.
- Portar el orden de dibujo por flags AS3 reales, no solo por tokens.
- Completar la animación temporal de la bandera del castillo y auditar coordenadas de castillo/estado de final de nivel.
- Identificar el banco de música original y completar el mapa de cues.
- Verificar todas las correcciones con build, pruebas y ejecución en navegador.

Para avanzar con música 1:1, hace falta comprobar si el entorno local conserva `assets/audio/seq/` y el banco `SmbcSounds.swf` (referenciado por `SoundInfo.as`); no aparecen en el árbol versionado. Si existen, comparte el listado de nombres/rutas o adjunta esos recursos localmente; no es necesario subirlos al repositorio. Para una discrepancia visual que persista tras regenerar los recursos, bastará una captura y el nivel/área correspondiente.


### Validación estricta de campañas
- `parseLevelDataXml` ahora detecta errores reportados por `DOMParser` y lanza un error descriptivo, en lugar de interpretar XML mal formado como una campaña vacía.
- `loadCampaignLevels` rechaza manifiestos XML que parsean a cero niveles antes de almacenarlos en caché. Esto evita que una respuesta vacía/HTML fallback parezca una carga exitosa.
- Commit: `5b5c082c93034b0abee81d35bac6124973a51c34`.
- Validación pendiente: ejecutar la suite y cargar las tres campañas en navegador con los recursos recién extraídos; no se ha ejecutado código desde esta sesión.

- Se añadió una prueba Vitest que exige el error ante XML mal formado. La prueba está escrita, pero queda pendiente ejecutarla en Codespaces; no reportar el test como aprobado hasta recibir el resultado.

### Revisión estática del flujo de campañas
- `CampaignId` y `CAMPAIGN_LIST` contienen las tres campañas extraídas y sus rutas XML; `loadCampaignLevels` usa rutas coincidentes para SMB, Lost Levels y Special. El flujo de `App` actualiza el mapa de niveles y conserva la selección si existe en la campaña nueva; si no, selecciona el primer nivel disponible.
- Se confirmó por lectura estática que las campañas se cargan desde XML extraído, no reconstruidas desde el índice JSON. El manifiesto `campaigns-index.json` se carga en `AssetRegistry`, pero no participa actualmente en la navegación del juego.
- La validación real de cada campaña sigue pendiente: no hay acceso desde esta sesión a los archivos generados ni a la ejecución del navegador.


### Auditoría de defectos reportados — inicio de remediación

- El usuario confirmó que SMB, Lost Levels y Special cargan y funcionan. También reportó que `npm test` pasó con 28/28 pruebas, `npm run lint` pasó y `npm run build` completó. Esos resultados son reportados por el usuario; no se ejecutaron desde esta sesión.
- Se creó una matriz de trabajo por dominios: renderizado y extracción (banner, Bass, skins, paletas/temas, proyectiles); física y colisiones (Mario/Luigi, Sophia III, Samus, Simon, Ryu, salto desde bordes, destrucción/activación de bloques); armas/power-ups (Link, Mega Man/Rush, armas iniciales y progreso entre niveles); audio (ganancias SFX).
- Primer defecto corregido: al caminar fuera de una plataforma, el motor conservaba una carga de salto y un temporizador de coyote, permitiendo saltar desde el aire. Ahora se consume la carga de salto normal al abandonar el suelo; los personajes con salto aéreo explícito conservan solo sus cargas adicionales. Se añadió una prueba de regresión que simula abandonar el borde y pulsar salto durante la caída.
- Commits: `a11d2a55c1a5c8544d082225b450a7981ab7a09d` (física); `cf161fda7afcb12bddb0b6091d51afd365da753e` (prueba).
- La prueba nueva no está ejecutada aún. La remediación sigue en curso; no se declara paridad 1:1 ni cierre de los demás defectos.


- Segundo defecto corregido: la colisión de proyectiles de jugador ahora activa bloques `?` y puede romper ladrillos; se conserva la excepción original de las bolas de fuego de Mario, que declaran `doesntHitBricks`. Se añadieron regresiones para un ladrillo y un bloque de ítem. Los proyectiles con colisión de paso total siguen respetando su regla de atravesar sólidos.
- Commits: `7237fd348794dbfcc008caa369d0eeff0f48cd73` (interacción de proyectiles); `6766fa6dfba841e8176237a737bcfff31820b7d8` (pruebas).
- Fuente de referencia inspeccionada: `src/com/smbc/projectiles/Projectile.as` registra `HT_BRICK` para proyectiles de jugador; `MarioFireBall.as` configura explícitamente `doesntHitBricks`. Esto sustenta la interacción genérica y la excepción de Mario.

- Tercer defecto corregido: el boomerang normal y mágico de Link ya no resta HP al enemigo; al contactar, inicia el retorno hacia Link. La referencia `LinkBoomerang.as` aplica el estado de detener y su `confirmedHit()` está vacío, mientras `hitEnemy()` invierte el rumbo. Se añadió prueba de regresión para HP intacto y retorno.
- Commits: `6f986d7e339d15835834d43f81d1da0cef1d82d7` (comportamiento); `a45efe5e58ecbbe1de6d8594220b3daae6ccc5d3` (prueba).
- La prueba, junto con las nuevas pruebas de salto y bloques, sigue pendiente de ejecución en Codespaces.

- Cuarto defecto corregido: el parser de power-ups no normalizaba el prefijo original `UPG_` usado por los XML de campaña. Por eso un `UPG_fireFlower` explícito no llegaba al caso `fireFlower` de la aplicación del pickup. Ahora se normaliza ese prefijo antes de resolver nombres compatibles, incluyendo Mushroom, Fire Flower, 1-Up y otros ítems existentes; se añadieron pruebas para las variantes XML y la conversión de Fire Flower a Mushroom para Mario/Luigi pequeños.
- Commits: `7d1c65abfeb121ba52412295c9afa3d2d85c5303` (normalización); `d90aa490c0b528e88111ce1ddd99ee4c4c4278ee` (pruebas).
- Los pickups de armas específicas por personaje siguen en auditoría: no se considera resuelta la adquisición completa de subweapons solo por este ajuste.


### Matriz de defectos pendientes tras la primera ronda

| Área reportada | Estado | Evidencia / siguiente inspección |
|---|---|---|
| Banner de inicio, Bass, skins, paletas/temas y proyectiles desalineados | Abierto | Comparar recortes/transformaciones extraídos, etiquetas de frame y origen de dibujo contra SWF; assets generados no están disponibles en esta sesión para inspección visual. |
| Física Mario/Luigi, Sophia III, Samus y Ryu; agacharse y ataques especiales | Abierto | Contrastar constantes, transiciones y colisiones por personaje con sus clases AS3; los cambios recientes solo corrigen el salto desde bordes. |
| Disparos y bloques | Parcial | Se agregó interacción genérica con ladrillos/bloques `?`; falta verificar cada arma y sus excepciones originales. |
| Audio SFX demasiado alto | Abierto | Medir ganancias de `SoundInfo.INFO_DCT` y la curva de volumen del port; requiere escucha comparativa. |
| Mega Man: Rush, disparos y colisión con paredes | Abierto | El modelo tiene `rush_coil`, pero falta portar los tipos Rush y sus movimientos; revisar colisión por arma con `MegaManProjectile.as`. |
| Armas iniciales y adquisición de subweapons | Parcial | Loadouts iniciales corregidos: Link conserva boomerang; los demás empiezan sin subweapon. Se normaliza `UPG_` para pickups comunes y Fire Flower; falta el mapeo completo de `PickupInfo` a upgrades/armas por personaje. |
| Link: escudo, boomerang, ataques verticales | Parcial | Boomerang ya retorna sin daño. El render tiene un subclip `LinkShield` y etiquetas de ataque vertical; falta comprobar por qué la capa no aparece y validar entradas/animación en runtime. |
| Simon: hitbox superior y animación de subweapon | Abierto | Revisar `HRect`/`HRect2`, offsets de látigo y separación de estado `throw` del estado `whip`. |
| Ryu: HUD y fidelidad de ataque/física | Abierto | Revisar el ancho de texto del HUD, valores de movimiento y cuadros de ataque. |
| Persistencia de power-ups entre niveles | Pendiente de reproducción | La transición `handleContinueNext` y `GameCanvas` pasan `powerTier`, `subWeapon`, `unlockedWeapons` y `upgrades` al construir el siguiente nivel cuando se conserva personaje/campaña. La persistencia de guardado/carga y el comportamiento real aún no están verificados. |

Esta matriz separa cambios respaldados por código fuente de los defectos que requieren comparar ejecución/capturas. No implica cierre de las áreas abiertas.

- Quinto defecto corregido: el constructor daba armas secundarias iniciales a Mega Man, Bass, Samus, Simon, Ryu y Sophia. La referencia de Simon/Ryu solo asigna subweapon cuando hay upgrade activo; Samus oculta la munición de misiles si no tiene el upgrade. Se conserva el boomerang inicial de Link, confirmado por `Link.updSubWeapons()`. Ahora los otros personajes empiezan con su ataque primario nativo y `subWeapon: none`; se añadió una prueba para los loadouts iniciales.
- Commits: `dc394e65a8601235c0851727009a4d6422e735ac` (loadouts); `fee8a2ce4c990b54fb1b884bb3544e72dc11ee2d` (prueba).
- Falta verificar que los pickups específicos desbloqueen correctamente cada arma/upgrade y que el HUD refleje el inventario original.


### Verificación recibida tras la ronda de correcciones

- El usuario ejecutó nuevamente `npm test`: 5 archivos, 31 pruebas aprobadas (incluye regresiones de salto desde borde, interacción de proyectiles con bloques, boomerang de Link, normalización de pickups `UPG_` y loadouts iniciales).
- `npm run lint` (`tsc --noEmit`) terminó sin errores.
- `npm run build` completó con Vite 6.4.6; bundle JS generado: 434.42 kB (129.62 kB gzip).
- Estos resultados fueron ejecutados y compartidos por el usuario en Codespaces; no se ejecutaron desde esta sesión.
- El usuario reporta que el enlace de Codespaces devuelve HTTP 404, por lo que no pudo hacer validación visual/jugable. `package.json` define `npm run dev` como `vite --port=3000 --host=0.0.0.0`; la guía de recuperación es iniciar ese servidor y revisar el forward del puerto 3000 en Codespaces. El 404 del enlace no es un fallo del build.

### Diagnóstico del preview de Codespaces y auditoría de skins (2 de diciembre)

#### Preview / HTTP 404
- Se revisó package.json: dev inicia Vite en 0.0.0.0:3000.
- Se revisó vite.config.ts: no configura un base distinto de / ni un proxy de desarrollo que pueda convertir la raíz en 404.
- Se revisaron index.html y src/main.tsx: existe el documento de entrada y el montaje React se realiza en #root. La aplicación no usa un router de rutas profundas.
- Con estos datos, si la URL reenviada del puerto 3000 devuelve 404 incluso en /, no hay evidencia de que el 404 lo genere el enrutamiento de React/Vite. La hipótesis prioritaria es URL/forward del puerto o respuesta del proxy de Codespaces; no puede confirmarse sin inspeccionar el dominio y el cuerpo/encabezados de esa respuesta.
- Se añadió .devcontainer/devcontainer.json con forwardPorts: [3000], etiqueta del puerto, apertura automática al reenviar y visibilidad privada. Commit: 414e5f223b947a8baf6999a28d3734acd73eae48.
- Para aplicar la configuración en un Codespace ya creado, hay que ejecutar Codespaces: Rebuild Container (o reconstruir el Codespace). Después iniciar npm run dev y abrir el enlace nuevo desde Ports → 3000 → Open in Browser; no reutilizar una URL anterior. La configuración no demuestra por sí sola que el 404 quede resuelto.
- Diagnóstico mínimo si persiste: comparar la respuesta de la URL raíz del puerto reenviado con la salida local de curl -I http://localhost:3000/. Si local devuelve 200 y el enlace reenviado 404, el fallo está entre el forward/proxy y el navegador, no en el render de la aplicación. Registrar el dominio *.app.github.dev (sin tokens ni datos privados), el path exacto y el texto de la página 404 para aislarlo.

#### Skins / renderizado
- Se inspeccionaron getSheetUrlForCategory, getStyledSheet, buildCharColorMap, buildMainColorMap, drawClipFrame, el selector y preview de skins, el extractor y las clases AS3 SkinMask, SkinObj, BmdSkinCont y PaletteSheet.
- La resolución de hojas de personaje usa CHAR_META[charId].bmdPrefix y el número de skin con fallback a skin 000. El extractor indexa imágenes de BmdInfo_* en assets-manifest.json.bmd; los nombres son coherentes en forma, pero los manifiestos/PNGs se generan localmente y están excluidos por .gitignore, así que no es posible comprobar sus claves y dimensiones desde el árbol versionado.
- La recoloración de personaje depende de que exista una hoja de paleta en assetsManifest.bmd bajo megaMan_palette o ${charId}_palette; la de mapa/enemigo/interfaz depende de palette_NNN. La ausencia de esa clave provoca fallback a la imagen original, no un error visible. Es un punto de verificación concreto para la siguiente ejecución, no una causa confirmada.
- El extractor empareja una capa de bitmap con el siguiente objeto display-list que tenga bounds para derivar el recorte enmascarado. La referencia AS3 confirma que los skins originales usan máscaras y contenedores; sin los manifiestos generados no se puede validar si ese emparejamiento está identificando el objeto máscara correcto en todos los símbolos.
- No se hizo un cambio especulativo al algoritmo de skins. Falta contrastar claves reales de assets-manifest.json, dimensiones/UV de las hojas y una captura del preview con una skin distinta de 000. No se declara corregida la carga de skins.
- Contraste adicional con BmdInfo.as: los nombres de paletas AS3 son exactamente palette_000…palette_016 y, para personajes, bass_palette, bill_palette, link_palette, luigi_palette, mario_palette, megaMan_palette, ryu_palette, samus_palette, simon_palette y sophia_palette. Las claves que busca el renderer coinciden con estos nombres (incluida la excepción megaMan_palette). Esto descarta un error de nomenclatura en el código fuente; queda comprobar que el extractor las haya incluido realmente en el manifiesto generado.
- La vista previa PixelSpritePreview sí pasa skinNum a drawClipFrame y al entorno de render; el jugador también entrega p.skinNum al renderer. La selección de skin no se pierde en esos dos puntos de integración revisados.

### Investigación adicional: contrato real de cámara y movimiento (durante Full Rebuild)

#### Cámara — contraste ampliado con `Level.scrollScreen()`
La implementación actual de `updatePlayerPhysics` reproduce el caso normal más común, pero no toda la máquina de estados original. La lectura completa de `src/com/smbc/level/Level.as` confirma:

- La posición de referencia es la coordenada global del jugador (`player.localToGlobal(ZERO_PT).x`), más `screenScrollPosOffset` si está definido; no simplemente la coordenada local del jugador.
- El umbral predeterminado es el centro (256 px) en ambos lados. Si el scroll clásico está activo, el umbral derecho cambia a 240 px y se desactiva el scroll hacia la izquierda. `changeScreenScrollsLeftSetting()` aplica `screenScrollsLeft = !Cheats.classicScreenScroll`.
- `leftScrollPosOvRd` y `rightScrollPosOvRd` permiten overrides; `disableScreenScroll` congela el movimiento de cámara.
- `playerUncentered` introduce una recuperación gradual del margen izquierdo; no equivale a recentrar inmediatamente.
- Durante Bowser en pantalla, los márgenes cambian y el juego puede desplazar la cámara a velocidad constante. `keepPlayerOnRight` usa otro margen, ligado al ancho del jugador y al estado de salida.
- El auto-scroll no es seguimiento del jugador: cada tick resta `SCROLL_SPEED_AUTO * dt` al desplazamiento del nivel y suma el mismo avance a la coordenada del jugador; redondea nivel y jugador en sentidos opuestos. Al llegar al límite derecho se detiene y deshabilita el scroll normal.
- `forceShiftScreenToFollowPlayer` puede activar scroll hacia la izquierda temporalmente y luego restaurar el modo original.

**Brecha confirmada:** el port actual fija siempre `cameraY = 0` y modela solo el margen central bidireccional con límites. No contiene estado equivalente para el modo clásico, overrides, bloqueo, auto-scroll, Bowser/axe, `keepPlayerOnRight`, `playerUncentered` ni `screenScrollPosOffset`. No se debe declarar la cámara 1:1 hasta portar estos estados y sus transiciones. La próxima implementación debe modelar esos estados explícitamente en `GameState`, en vez de añadir más condiciones ad hoc al final de `updatePlayerPhysics`.

#### Mario / Luigi — contraste de la integración horizontal
La función original `MarioBase.movePlayer()` confirma el orden de integración que debe conservar el port:

1. Aplicar aceleración `ax * dt` mientras se mantiene una dirección válida.
2. Si el jugador está en suelo y la velocidad va contra la dirección pulsada, aplicar `fxSkid ^ dt`.
3. Si está en estado skid, aplicar `fxSkid ^ dt`; agachado (o atacando en reposo) usa `FX_RUN_CROUCH ^ dt`; sin dirección en suelo usa `fxWalk ^ dt`.
4. Limitar velocidad a `vxMax`; sin botón de ataque, si supera `vxMaxDef` y se sigue pulsando dirección, aplicar `FX_RUN_TO_WALK ^ dt` (0.02).

Los valores estáticos de Mario y Luigi ya coinciden con el port: Mario `AX_DEFAULT/AX_RUN=350`, `FX_WALK=.075`, `FX_SKID=.03`, `FX_RUN_CROUCH=.05`, gravedad 1500, salto 400/420 y alturas 38/84/112; Luigi `AX_DEFAULT/AX_RUN=200/285`, `FX_WALK=.2`, `FX_SKID=.33`, `FX_RUN_CROUCH=.15`, gravedad 1400, salto 370/430 y alturas 30/128/136. La lógica actual reproduce varios de estos coeficientes mediante potencias de `dt`, pero todavía no modela el estado original `ST_SKID` ni su transición/animación; la igualdad de constantes no basta para afirmar movimiento 1:1.

**Siguiente paso técnico:** antes de cambiar aceleración o fricción, separar la simulación horizontal de la resolución de colisiones y portar las transiciones de estado originales (`ST_STAND`, `ST_WALK`, `ST_CROUCH`, `ST_SKID`) con pruebas de velocidad y estado. Evitar “corregir lo resbaladizo” aumentando fricción sin verificar el orden de `movePlayer()` y `checkState()`.

#### Verificación
- Investigación estática de fuentes AS3 y TypeScript; no se ejecutó el juego original ni el port en navegador desde esta sesión.
- No se modificó la física ni la cámara durante esta auditoría: faltan estados originales en el modelo y una corrección parcial podría empeorar la fidelidad.

### Investigación adicional: orden de capas original vs Canvas

La inspección de `Level.sortStgObjIntoDcts()` y `Level.setIndexOfStgObjs()` permite fijar el orden de profundidad real. El original no decide todas las capas por nombre de token: cada objeto usa flags de instancia y se clasifica en colecciones:

- Scenery: `bottomLayer` (fondo), normal, `topLayer` (frontal) o `inFrontOfEverything` (encima de todo).
- AnimatedObject: `behindGround` (con una colección específica para monedas), `afterGround`, `bottomAo` o actor normal.
- Ground: suelo normal o `afterGround`; plataformas en una colección independiente.

El orden final AS3 es: scenery de fondo → scenery normal → bandera de nivel → scenery frontal → monedas → objetos detrás del suelo → suelo → objetos después del suelo → plataformas → texto de tiempo → actores inferiores → actores normales → gráfico del jugador → scenery `inFrontOfEverything`.

El Canvas actual ya separa cuatro grupos de scenery y distingue monedas, suelo, pickups emergentes, plataformas, enemigos, jugador y scenery superior. Sin embargo, varias decisiones siguen siendo heurísticas por token (`bush`, `cloud`, `railing`, etc.), y las entidades no transportan los flags AS3 por instancia. Esto explica por qué una clasificación global puede fallar en un nivel donde un token concreto fue configurado con una capa excepcional.

**Siguiente corrección estructural:** preservar en los datos extraídos/parseados los flags de profundidad de cada instancia y crear una única función de clasificación que reproduzca las colecciones AS3. No inferir `topLayer` o `bottomLayer` únicamente a partir del token. Mantener la secuencia de render explícita y cubierta por pruebas que verifiquen el orden de cada clase.

**Estado:** auditoría estática completada; no se alteró el renderizador en esta pasada porque el modelo de datos aún no representa todos los flags originales. La implementación debe comenzar en el parser/transcoder de niveles y terminar en el renderer, no como otro parche local de orden de dibujo.

#### Corrección de la auditoría de capas tras inspeccionar `Scenery.as`
La inspección posterior del constructor de `Scenery` precisa el hallazgo anterior: las capas de scenery no son arbitrarias por instancia. AS3 deriva `topLayer` y `bottomLayer` a partir de dos diccionarios estáticos (`FRONT_LAYER_DCT` y `BACK_LAYER_DCT`) usando el token ya separado de sus modificadores. El renderer Canvas actual reproduce las listas estáticas observadas:
- Front: `railing`, `castleSmall`, `castleBig`.
- Back: waves, colores de agua/lava, clouds, hills, bushes, fence y las variantes `tree*`.
- El comportamiento dinámico de `inFrontOfEverything` se aplica a objetos `layerable` (wavesDay, wavesLava, colorRed) con map skins 1 y 13; la condición del Canvas coincide con esos índices.

Por tanto, **no hace falta añadir flags de Scenery al XML** para resolver esta parte: la clasificación actual por token sí está respaldada por el código original. La brecha real de profundidad está en las entidades de Ground/AnimatedObject: el port todavía no representa de forma general `Ground.afterGround`, `AnimatedObject.behindGround`, `afterGround` y `bottomAo`. La corrección debe concentrarse en esas clases y no reescribir la clasificación de scenery que ya coincide. Esta precisión sustituye la recomendación anterior de preservar flags por instancia para Scenery.

#### Corrección aplicada: bloques que rebotan pasan a la capa AFTER_GROUND
- La clase AS3 `Brick.startBounce()` establece `afterGround = true` y `Brick.updateGround()` lo devuelve a `false` cuando termina el rebote. `ItemBlock` hereda este comportamiento.
- El renderer Canvas dibujaba el bloque desplazado dentro del mismo recorrido de suelo, por lo que su profundidad dependía del orden de iteración de la cuadrícula y no del grupo original `AFTER_GROUND_STG_DCT`.
- Ahora los tiles con `bumpOffset < 0` se omiten del pase normal y se dibujan en un segundo pase después de todo el suelo, antes de pickups emergentes y plataformas. Se conserva el mismo `drawTile` y su desplazamiento vertical.
- Commit: `5fea9b2fa7064105646cf68ab35214210fbced06`.
- Validación pendiente en Codespaces: `npm test`, `npm run lint`, `npm run build`; comprobar visualmente un ladrillo y un bloque `?` al golpearlos, especialmente cuando hay suelo/tiles contiguos que antes podían tapar el bloque en movimiento.


### Corrección: restaurar gravedad tras golpear bloques desde abajo con salto sostenido

- **Causa reproducible por inspección:** la colisión superior reposicionaba al jugador debajo del bloque y fijaba `vy = 20`, pero dejaba activo `jumpRise`. La integración de gravedad omite la gravedad mientras `jumpRise` es verdadero; al quedar el jugador debajo de la altura objetivo, esa condición podía permanecer activa indefinidamente.
- **Referencia original:** `MarioBase.groundAbove()` llama a `setJumpRise(false)`. Esta transición desactiva `defyGrav` y permite que `gravityPull()` vuelva a actuar. El port ahora limpia `jumpRise`, `jumpTargetY` y `jumpMinY` al resolver un choque de cabeza, conservando el pequeño impulso de separación de la colisión.
- **Regresión añadida:** mantiene Jump pulsado durante el impacto de Mario y Luigi contra un bloque `?`; comprueba que el bloque se activa, que termina `jumpRise` y que la velocidad vertical aumenta por gravedad en el siguiente frame.
- Commits: `5b2d56fba792f73c7b74cfe6d9ee1025ad6731e2` (corrección), `2f9d89e9a40bfb2f72c9b7e0f3ea60c30d1cf6ca` (prueba).
- **Validación pendiente:** el resultado 31/31 compartido por el usuario corresponde a la suite anterior a esta nueva regresión. Ejecutar `npm test`, `npm run lint` y `npm run build` después de sincronizar; esperar 32 tests si no hay otras pruebas añadidas.


### Priorización técnica de los pendientes (revisión del árbol actual)

La nueva revisión confirma que los siguientes trabajos requieren cambios de modelo/estado, no parches visuales aislados:

1. **Cámara 1:1 (siguiente bloque de implementación):** `GameState` solo conserva `cameraX/cameraY`; no representa `disableScreenScroll`, modo clásico, overrides de márgenes, `playerUncentered`, `keepPlayerOnRight`, Bowser/axe, auto-scroll ni `screenScrollPosOffset`. La fuente AS3 concentra las reglas en `Level.scrollScreen()` (incluye límites especiales y el avance del jugador durante auto-scroll). Portar primero el estado explícito y después la transición por frame; añadir pruebas para modo normal, clásico, bloqueo, override, auto-scroll y Bowser/axe antes de ajustar el renderer.
2. **Movimiento de personajes:** terminar la máquina de estados de Mario/Luigi (`ST_SKID`, crouch y agua/resortes) y después separar implementaciones específicas de Sophia III, Samus y Ryu. No compartir coeficientes de MarioBase con personajes que sobrescriben la gravedad o el control.
3. **Interacción/armas:** cerrar la matriz de colisión por proyectil (incluyendo excepciones `doesntHitBricks` y passthrough), luego completar el mapeo de pickups/armas por personaje. Link shield/ataques verticales, Rush de Mega Man, Simon whip/subweapon y disparos de Bass/Samus requieren revisar estado de animación, hitbox y origen del subclip juntos.
4. **Renderizado:** verificar banner, Bass, skins y paletas usando los manifiestos generados en Codespaces. No es correcto inventar recortes/offsets sin comparar UV, bounds y captura real. La clasificación estática de Scenery ya coincide; la brecha de profundidad que queda es generalizar flags de Ground/AnimatedObject.
5. **Audio y progreso entre niveles:** auditar curva de ganancia SFX contra `SoundInfo.INFO_DCT`; comprobar en runtime continuidad de inventario y guardado/carga. La música original sigue bloqueada por la ausencia de bancos NSF/NSFE/GBS/SPC/VGM versionados.

**Orden recomendado:** cámara y movimiento base primero (afectan todos los niveles/personajes), luego colisiones y armas por personaje, después render/skins y audio, y finalmente persistencia/flujo completo. Cada corrección debe tener una prueba de regresión cuando sea determinista y una comprobación visual/sonora documentada cuando dependa de runtime.

### Segunda revisión: rebote de techo, altura variable y defectos adicionales

#### Correcciones de física
- Se contrastó `Character.groundAbove()`: el original usa `CIELING_DISPLACE = 100` cuando el personaje está en estado de salto. El port usaba `vy = 20`, dejando un impulso inicial de caída artificialmente pequeño después de golpear un bloque. Se cambió a 100 px/s, conservando la desactivación de `jumpRise` y la limpieza de sus objetivos al chocar con el techo.
- Se encontró otro defecto en el salto variable: el port comprobaba el cruce de `jumpTargetY` / `jumpMinY` antes de integrar el movimiento vertical. Si el personaje cruzaba el umbral durante el siguiente paso, se pasaba del objetivo y en el frame posterior se corregía hacia abajo. Ahora el cruce del ápice se comprueba después de integrar Y y se limita la posición en ese mismo frame, sin un paso extra de movimiento ascendente.
- Se añadieron dos regresiones: rebote de techo con salto sostenido y liberado (Mario/Luigi), y cruce del ápice mínimo sin corrección descendente de un frame (Mario/Luigi).
- Commits: `02245f482c0849fa9ec31167e75f7141382346de` (física), `4c962b8a7fece9c5d150d98fd1544fd36e5b0c92` y `b89603cb9b1e088e731b25db01ec8845e80827b8` (pruebas).
- Validación pendiente en Codespaces: los resultados 31/31 compartidos anteriormente corresponden al estado previo a estas dos regresiones; la suite debe volver a ejecutarse. Se esperan 33 tests si no hay otros cambios concurrentes.

#### Auditoría de nuevos defectos reportados
| Área | Estado actual | Trabajo necesario |
|---|---|---|
| Paletas de sprites y tiles por todos los skins, temas y power-ups | Abierto | Auditar máscaras, índices de paleta, variantes de personaje, tintes de mapa y orden de aplicación de power-ups. No basta validar el skin por defecto; matriz cruzada de personajes × skins × temas × estados. |
| Profundidad de power-ups y objetos emergentes | Parcial | El renderer ya dibuja monedas detrás del suelo y power-ups emergentes después de tiles, pero antes de plataformas/actores. Comparar cada clase AS3 y flags de profundidad; evitar una regla global que rompa objetos que deban quedar detrás o delante. |
| Bandera, mástil y salida | Parcial | El deslizamiento del mástil y la bandera de castillo tienen una primera implementación. Falta comparar alturas, frames, temporizadores, puntuación, transición al castillo y diferencias entre salidas por bandera/hacha. |
| Música y SFX originales | Abierto | La música actual usa melodías sintetizadas de respaldo; no es el audio original. El árbol versionado no contiene los bancos NSF/NSFE, GBS, SPC y VGM/VGZ referenciados por `MusicInfo.as`. Se requiere localizar los bancos originales y completar el mapa de cues/loops/transiciones. |
| Banner de inicio centrado | Abierto | Revisar el rectángulo visible del bitmap recortado, origen del MovieClip y posición del contenedor; centrar por bounds visibles, no por dimensiones de la hoja fuente. |
| Knockback al recibir daño | Abierto | `damagePlayer()` aplica impulso horizontal cuando recibe `sourceX`; contrastar clase por personaje y cada fuente de daño. El knockback debe existir solo donde el original lo aplica. |
| Plataformas flotantes que caen | Abierto | La implementación activa caída mediante coincidencia textual `platformType.includes('fall')`. El original distingue `StepFall`, `Pully` y el estado `PullyFalling`; se debe portar la transición exacta por tipo y contacto, no hacer caer todas las plataformas que contengan esa palabra. |
| Animaciones | Abierto | Completar etiquetas, frames, temporizadores, prioridades y transiciones por personaje/entidad desde MovieClipInfo; no sustituir animaciones originales por ciclos genéricos cuando haya clip disponible. |
| Secuencia de fin de nivel | Parcial | Hay secuencia inicial de mástil/castillo y puente/hacha, pero faltan comparación temporal completa, bonus, control del jugador, cámara, audio y transiciones por tipo de salida. |

#### Orden de ejecución actualizado
1. Validar las dos correcciones de salto y el rebote de techo en Codespaces.
2. Cerrar física de plataformas y knockback con pruebas por tipo/personaje.
3. Completar la secuencia de final de nivel (bandera y hacha) y su cámara.
4. Auditar la profundidad por entidad y corregir los power-ups/objetos que no respeten su capa original.
5. Completar paletas de sprites/tiles en la matriz de skins, temas y power-ups.
6. Corregir centrado del banner y completar las animaciones.
7. Integrar los bancos originales de música/SFX cuando estén disponibles; sin los archivos fuente no es posible reconstruir fielmente el audio desde las melodías de respaldo.

No se declara paridad 1:1 de ninguno de estos subsistemas hasta comparar los casos de prueba con el SWF original.

#### Seguimiento: corrección del salto intermedio (liberación tardía)
- El defecto persistente estaba en el caso distinto al salto corto: el jugador soltaba el botón **después de haber superado ya la altura mínima**. El port marcaba `jumpReleased`, pero en el mismo frame entraba en `reachedCutApex` y forzaba `p.y = jumpMinY`. Como esa altura quedaba por debajo de la posición actual (coordenada Y positiva hacia abajo), Mario/Luigi recibían un pequeño desplazamiento descendente y conservaban una velocidad vertical ascendente.
- El original separa ambos casos en `MarioBase.relJmpBtn()`: si `ny <= jumpEndMin` al soltar, activa `frictionY` y desactiva `jumpRise` inmediatamente; no vuelve a asignar la posición a `jumpEndMin`. Solo el caso de liberar antes de alcanzar la altura mínima se limita al cruzar ese umbral.
- Se corrigió esa distinción: al liberar después del umbral se desactiva el ascenso variable sin modificar Y; al liberar antes, se conserva el límite al cruzar la altura mínima. También se aplica la fricción vertical de liberación continuamente mientras la velocidad siga siendo ascendente, como el estado `frictionY` del original.
- Se añadió una regresión para Mario y Luigi que suelta el salto después de cruzar la altura mínima y comprueba que Y continúa ascendiendo sin snap a la altura mínima.
- Commits: `dcac094a70cca8ee7f90ba3efa92c9c2ee8091fd` (física) y `68bbbd024f385597ec25d3a6e2796f2fb37325a7` (prueba).
- Validación pendiente en Codespaces. La suite debería sumar un test respecto al total anterior.


### Tercera revisión: port de movimiento de plataformas

- Se contrastó `Platform.as` con los tipos realmente presentes en los tres XML de campañas. Los datos contienen `StepFall`, `ConstantRise`, `ConstantFall`, `WaveHorizontal`, `WaveVertical`, `StepConstantRight` y `Pully`; no son variantes intercambiables de una misma oscilación.
- Se sustituyó el movimiento genérico por reglas explícitas: `ConstantRise/Fall` a 110 px/s con reinicio en los límites del nivel; `StepFall` solo cae tras contacto y lo hace a 225 px/s; `StepConstantRight` se activa al pisarla y avanza a 120 px/s; las ondas usan amplitudes y velocidades originales (horizontal 60 px / 1.5 rad/s, vertical 150 px / 1 rad/s).
- `PullyFalling` usa aceleración de 500 px/s² y límite de 350 px/s, según `Platform.as`. La fase inicial de las ondas ahora comienza en cero, igual que `waveAngle` en AS3.
- La activación por contacto ya no usa una búsqueda parcial de la palabra `fall`: solo `StepFall` y `StepConstantRight` responden al aterrizaje.
- Se añadieron regresiones para constantes, activación y ondas.
- Commits: `e7648a6666567c5f82802d1f2d8f0b81d46c8577` (movimientos), `abd70c0fba693110d35f76a8e448c29eefaf1a99` (fase inicial), `fc50bc9a2a278261b90142d8080cc9d1c48039a6` (caída de polea), `ccf259b442f1903c6025dcb2be2dbb8f38b70c8c` y `d6cf1058624ba92170d70218eb34acc4cd932688` (pruebas).
- **Pendiente explícito:** `Pully` necesita emparejar las dos plataformas mediante `pullyCornerLeft/Right`, crear/actualizar la cuerda y transferir movimiento entre ambas; `FlagJump` requiere confirmar los niveles que lo usan y su semántica. No se simulan con una onda falsa.
- **Validación pendiente en Codespaces:** ejecutar `npm test`, `npm run lint` y `npm run build`; después comprobar al menos un ejemplo de cada tipo en los niveles originales que lo contienen.


### Cuarta revisión: respuesta física al recibir daño

- Se revisaron `Character.takeDamage()` y los overrides de `MarioBase`, Link, Samus, MegaManBase, Simon y Ryu. El port anterior aplicaba a todos `vy=-220` y un impulso horizontal de 140 px/s, lo que no coincide con el original.
- Mario/Luigi (`MarioBase.takeDamageStart`) no reciben ese impulso físico genérico; su respuesta original es de estado/animación y congelación breve. Se eliminaron los dos impulsos para ambos.
- Se portaron los impulsos explícitos encontrados en el código fuente: Link 500 px/s horizontal; Samus 185 px/s y salto de daño de 250 px/s solo si estaba en el suelo; Simon 565 px/s horizontal y 300 px/s vertical; Ryu 150 px/s horizontal y 385 px/s vertical; MegaMan/Bass 80 px/s horizontal y velocidad vertical cero (las variantes Proto Man/Fire Man con impulso extendido siguen pendientes de identificar por skin).
- Se añadieron pruebas de regresión por personaje y dirección de origen.
- Commits: `d241dd5dd837388e1f63c789a55bff7227b192c3` (implementación) y `744e188ddec8221fac2c793e2e267d3b01ccdf7e` (pruebas).
- **Pendiente:** portar los temporizadores, control bloqueado, orientación, animación, invulnerabilidad y recuperación de cada personaje. La implementación actual solo cubre el impulso físico medible; no declara terminada la secuencia de daño completa.
- **Validación pendiente en Codespaces:** ejecutar suite, lint y build después de sincronizar.


#### Ajuste de orden temporal y cobertura adicional

- `Platform.updateGround()` evalúa primero la posición de la onda con el ángulo actual y después incrementa el ángulo. Se corrigió el orden del port para que el primer frame permanezca en el centro y no se adelante un frame.
- La auditoría de daño se extendió a Bill y Sophia: Bill no recibe impulso físico en `takeDamageStart`; Sophia aplica 1000 px/s si estaba quieta sobre el suelo y 50 px/s si ya se movía, siempre que no esté en una transición de pared.
- Commits: `4ea2f273fa98c31a26db71469e97bfc4ecb3e70c` (orden de ondas), `a4a3ce96cdb4e7db2f402701c239354e00df938d` (regresión de fase), `752ef9394ab4256835965765b75fda9d1cc3cfc0` (Sophia/Bill) y `e6a7edb0a7276323ef7660595ef3dfa9d3beb513` (pruebas).
- Aún faltan los estados temporizados y animaciones de daño; el port actual corrige los impulsos físicos conocidos, no el ciclo visual completo.


### Quinta revisión: temporización de la salida por mástil

- `FlagPole.as` confirma una velocidad de bajada de 220 px/s, que ya coincidía con el port. `MarioBase.stopFlagPoleSlide()` añade un temporizador de 300 ms antes de liberar el control y caminar hacia la salida; el port omitía esa pausa.
- Se añadió el estado explícito `flag_delay`, se conserva el desplazamiento horizontal original de 6 px y la caminata utiliza la velocidad base del personaje en lugar de una velocidad fija compartida.
- Se añadió una regresión que comprueba el cambio de fase, el desplazamiento y la espera completa de 300 ms.
- Commits: `440fddf86cdbde53fb64868ea7eb0fde5e6992c1` (estado), `06499af957386c826285c3c0853ea9675a0fdfd9` (física) y `aa7bdb67a318494730c29f7255ac624bdf19b60b` (prueba).
- **Pendiente:** la secuencia completa de victoria todavía requiere portar el retraso de 250 ms antes de la música de victoria, duración por personaje, bonus de tiempo, espera de fin de canción, desplazamiento especial de cámara y entrada al castillo. La secuencia de hacha/puente también necesita la sincronización y cámara originales.


### Sexta revisión: plataformas de polea emparejadas

- Se replicó el emparejamiento de `Platform.getPartnerStep1/2()`: cada plataforma `Pully` busca su esquina `pullyCornerLeft/Right`, selecciona la esquina adyacente en el orden original y enlaza la plataforma compañera.
- El modelo conserva los límites verticales, el punto medio, el lado actual y la ocupación del jugador. Al pisar una de las plataformas, se aplica aceleración de 200 px/s² con límite de 275 px/s; la otra se mueve en sentido contrario. Al dejar de pisarlas, se aplica la fricción original `0.0006` y la velocidad se detiene por debajo de 20 px/s.
- Al cargar el extremo inferior, ambas plataformas pasan a `PullyFalling` y usan la aceleración/límite de caída ya portados.
- Se añadieron pruebas para el movimiento opuesto y la liberación de ambas plataformas.
- Commits: `c65f35123a96585c608a4ef8f296bb944471e927` (modelo), `6089e6f42418eaf7e1e61a974f33ed2b99e00c56` (emparejamiento), `2c60cfa624e48167b48092e657cdde76fe8e78f6` (física) y `ceb65a0b4e61eaac51a04dad2c1161469bb04ea1` (prueba).
- **Pendiente de validación visual:** la cuerda dinámica debe compararse con los clips `PullyRope` y `PullyRopeEnd` del SWF; el movimiento y el emparejamiento ya están representados, pero no se declara paridad visual completa.


#### Duración de invulnerabilidad al recibir daño

- `Character.noDamageTmrDur` usa 1250 ms por defecto y `MarioBase` lo amplía a 2500 ms. Se eliminó el valor genérico de 2000 ms del port y se aplican esos dos valores por familia.
- La regresión de daño ahora verifica también la duración por personaje.
- Commits: `54408e908029404d46c96eea4f05df1373200557` (código) y `e8952cdb60b9f4bb343199cf2879ca79fae084a2` (prueba).


#### Sincronización inicial de plataformas activadas

- `Platform.setCharOnPlat()` mueve `StepConstantRight` en el mismo frame en que se activa. El port ahora desplaza también al jugador en ese primer frame, sin esperar al siguiente ciclo de colisión.
- Se añadió una regresión que comprueba que plataforma y jugador avanzan juntos desde la activación.
- Commits: `522e3d9a7b209f76c196961fe877acac7fdd5f2a` (física) y `406847e982ef02d8ccd208c77b6b03aa3282bc62` (prueba).


#### Límites de reinicio de plataformas constantes

- Se ajustó el reinicio de `ConstantRise/Fall` al ancla de medio alto del clip (`GLOB_STG_TOP - hHeight`), no a la altura completa de la plataforma.
- Se añadieron pruebas para ambos extremos del recorrido.
- Commits: `760e7bbac17a8d43685bbf03ec111a480ed8c58c` (física) y `51c218375e97558736a01fd25944f3d65b1dcb13` (prueba).


### Verificación automatizada

- El repositorio no tenía un workflow de CI. Se añadió `.github/workflows/ci.yml` para ejecutar `npm ci`, `npm test`, `npm run lint` y `npm run build` en cada push a `gpt/web-port` y en pull requests.
- Commit: `248e74273e84014b4e49cdb8e97aeab940e5925a`.
- El workflow acaba de incorporarse; todavía no hay resultados de ejecución que permitan declarar los cambios validados.


#### Corrección de CI para el lockfile real

- La primera ejecución falló en `Set up Node.js` antes de instalar dependencias porque el repositorio no tiene `package-lock.json`: usa `bun.lock`.
- Se sustituyó la configuración npm por `oven-sh/setup-bun`, `bun install --frozen-lockfile` y los scripts `bun run test/lint/build`.
- Commits: `248e74273e84014b4e49cdb8e97aeab940e5925a` (workflow inicial) y `2e32320ce9997f8f2f08d5201bbbd968055b2a1f` (corrección Bun).


#### Prueba de integración del emparejamiento de poleas

- Se añadió una prueba de integración que parsea un fragmento de XML con dos plataformas y sus esquinas originales, construye el estado de nivel y comprueba los enlaces recíprocos y el punto medio calculado.
- Commit: `e9d843ad6f6a81d4fbdcac23a67fd2d6fd1ae577`.


#### Dependencias Bun desincronizadas

- La siguiente ejecución de CI confirmó que `bun.lock` no refleja `jsdom`, que sí aparece en `package.json`; además, Bun advierte que `vite` está duplicado entre dependencias y dependencias de desarrollo.
- Para no bloquear las verificaciones, CI ejecuta ahora `bun install` sin modo frozen y después corre tests, type-check y build. **Deuda de mantenimiento:** sincronizar y commitear `bun.lock` con la configuración declarada, y eliminar la entrada duplicada de Vite en `package.json`.
- Commit: `bcd463659388ea3543b71cdc41c9e3a6ddd09233`.


#### Puntuación exacta al tocar el mástil

- `FlagPole.touchPlayer()` compara el centro vertical del jugador con cinco umbrales calculados desde el alto completo de la hitbox del mástil: 10%, 35%, 60%, 80% y 100% de altura medida desde abajo. Se corrigió el port para usar el centro del jugador y los límites exactos 0.9 / 0.65 / 0.4 / 0.2.
- Se exportó el cálculo puro `findGoalBonus` y se añadieron pruebas para cada umbral y el nivel inferior.
- Commits: `d2b7e94c22ec8fae5668d6bbbdc46e7c9f03e683` (física) y `2e3568ae3fb1eb75c1055d168ef242810e93b60d` (prueba).


### Séptima revisión: estados especiales de cámara

- Se amplió `GameState` para representar los estados de cámara del original: scroll deshabilitado, scroll hacia la izquierda, overrides de umbrales, recuperación de jugador descentrado, seguimiento a la derecha y auto-scroll.
- Se portó el modo Bowser: umbrales de 504 px y 51.2 px, desplazamiento de 150 px/s y recuperación gradual al umbral normal de 256 px.
- En niveles con hacha, el límite derecho de cámara ahora se calcula desde el hacha (`x + TILE_SIZE/2 + 8 - SCREEN_WIDTH`), en vez de permitir scroll hasta el final del mapa.
- Tras romper el puente, la salida activa el modo `keepPlayerOnRight`, que reduce el umbral derecho a 150 px/s hasta volver al umbral de 256 px.
- Se añadió auto-scroll de 100 px/s con redondeo `floor(cameraX)` / `ceil(player.x)`; al alcanzar el límite del nivel se desactiva el auto-scroll y se bloquea el scroll posterior.
- Se añadieron regresiones para Bowser, límite del hacha, scroll clásico sin desplazamiento a la izquierda, recuperación del jugador descentrado y auto-scroll.
- Commits: `e74a80480e61e72e8a6a0208988f5d1863ecb79c`, `16bca54a9b8b099acfa0946bdef8712f06a7d115`, `ee89bd2ed54772b0be7f8e9ec3543b26c63fcfd4`, `885e9bdb6f554904a724dc9a34dc8607c6c4ca40`, `165f6500a941b11f25a28aba3f1b2a1dba0c1cc0`, `4f6a82a420fbd6e36ae43b6b1de98fadf4903cd6`, `4dd0a13abf39b234449f69f577befd4fdc9d7571`, `dd1afa61e6eca47edb42d4f7a23263b8e445f6a4` y `ca1abde0b00e8679be3f2a06e11ce4917950c802`.
- **Validación automatizada del commit `ca1abde`:** 42/42 pruebas, TypeScript y build correctos.
- **Pendiente:** el offset individual de cámara del jugador (`screenScrollPosOffset`), el desplazamiento forzado de cámara de ciertas transiciones y la sincronización visual de fondos/foreground durante auto-scroll requieren port específico. El modo de cámara estándar, Bowser, hacha y auto-scroll ya tienen cobertura.


#### Puntuación al colapsar una polea

- Al pisar el extremo inferior, el par de plataformas ahora concede los 1000 puntos de `ScoreValue.PULLY_FALL` en la posición central del jugador, además de pasar ambas a `PullyFalling`.
- La regresión verifica tanto la transición de las dos plataformas como la puntuación.
- Commits: `c1ceecf729734c6e14d901a481642999b65012e6` (física) y `4ad1d052bdbc8d987b122a931f275c06c86b64c5` (prueba).


### Estado consolidado tras la séptima revisión

**Implementado y verificado en CI**
- Rebote de techo y liberación variable del salto (confirmado visualmente por el usuario).
- Movimiento de plataformas constante, activado, oscilatorio y poleas emparejadas; incluye caída de polea y puntuación.
- Impulsos físicos de daño diferenciados por personaje y duración de invulnerabilidad por familia.
- Mástil: pausa de 300 ms y cálculo de puntuación por altura.
- Cámara normal, scroll clásico sin desplazamiento a la izquierda, modo Bowser, recuperación del jugador descentrado, límite del hacha, salida manteniendo al jugador a la derecha y auto-scroll.
- CI con Bun: `bun install`, `bun run test`, `bun run lint`, `bun run build`.

**Última validación de código:** commit `4ad1d052bdbc8d987b122a931f275c06c86b64c5`, 42 pruebas aprobadas en 5 archivos; type-check y build aprobados. La documentación y los commits posteriores no cambian código.

**Siguiente trabajo pendiente, por orden**
1. Completar la secuencia de victoria: temporizadores normales/dungeon/fireworks, subida de bandera del castillo, música de victoria y sincronización entre fin de música y fin de nivel.
2. Completar cuerda y extremos visuales de las poleas (`PullyRope` / `PullyRopeEnd`).
3. Completar estados de daño por personaje: bloqueo de control, animaciones, freeze timers, recuperación y transiciones.
4. Auditar paletas cruzadas por personaje, skin, power-up y tema; corregir profundidad de objetos solo donde el original demuestre una capa distinta.
5. Completar clips, frames y transiciones de animación restantes por personaje/enemigo.
6. Integrar bancos de música/SFX originales cuando estén disponibles; los formatos/bancos originales no están en el árbol versionado actual, por lo que no se pueden recuperar desde el repositorio actual.
7. Completar los casos especiales de cámara pendientes: `screenScrollPosOffset`, desplazamiento forzado y sincronización de fondos/foreground durante transiciones.

No se marca el port como terminado: estos puntos siguen siendo brechas funcionales/visuales frente al AS3 original.


### Octava revisión: plataformas, salto agachado y secuencias de salida

#### Plataformas desplazadas

- Se contrastó `Level.as`: el original coloca cada `Platform` en `currentX + TILE_SIZE/2`, porque el MovieClip usa un pivote centrado. El port almacenaba esa coordenada como si fuera el borde izquierdo; el renderer sumaba otra mitad del ancho, desplazando tanto el dibujo como la colisión hacia la derecha.
- Ahora se convierte el pivote original a borde izquierdo (`anchorX - width/2`) y se conserva `anchorX` para enlazar poleas con sus marcadores XML originales.
- La prueba de integración de poleas verifica las coordenadas de las dos plataformas de tres tiles: bordes izquierdos en 32 y 224 px, anclas originales en 64 y 256 px.
- Commits: `ef695d4579aa7e0114f9a0d0029ef6a9ac8d67fd` (modelo), `21beec27d7157bfd4f44271d1cfd7ddc6adb90ce` (conversión de coordenadas) y `725de8ee6745b7e4c983f0c65c952f904ed51eab` (regresión).

#### Activación de plataformas: fidelidad al AS3

- Se revisó `Platform.as` completo. `StepFall` es la plataforma que se desmorona al pisarla. `StepConstantRight` (plataforma nube) también queda activada permanentemente en el original: `setCharOnPlat()` pone `active = true` y `updateGround()` continúa moviéndola; no existe una desactivación al abandonar la plataforma. Las plataformas `WaveHorizontal` y `WaveVertical` oscilan continuamente sin activación del jugador.
- Por fidelidad 1:1 no se alteró esa semántica original. El port solo establece `triggered` al aterrizar en `StepFall` y `StepConstantRight`; no convierte los demás tipos en plataformas activadas con latch.
- Si la observación de persistencia corresponde a un tipo XML distinto de `StepConstantRight`, hay que identificar ese token concreto antes de cambiarlo, para no introducir un comportamiento contrario al original.

#### Crouch jump de Mario y Luigi

- `MarioBase.jump()` permite saltar mientras `dwnBtn` está presionado y conserva el frame de crouch. El port ahora conserva también el estado visual y la hitbox baja durante todo el salto, hasta aterrizar.
- Añadida prueba para Mario y Luigi: ambos deben despegar, permanecer en pose agachada en el aire y conservar la hitbox de 30 px.
- Commits: `c02b70095e4b1defff61d2b4bf60a19a2a84f8b9` (estado), `56f6c6de2cf3860c6397d441e6d9cf6ac0d9242e` (física) y `3b670a59020823f31694dda4a8fc57026c3c243b` (prueba).

#### Mástil, gravedad y animaciones de salida

- Se comparó `Character.slideDownFlagPole()`, `Character.stopFlagPoleSlide()`, `Character.flagDelayTmrLsr()`, `MarioBase.slideDownFlagPole()`, `MarioBase.stopFlagPoleSlide()`, `MarioBase.flagDelayTmrLsr()` y `FlagPole.updateStats()`.
- La bajada usa 220 px/s, el anclaje horizontal del centro del mástil, la pose `climbStart`, el alto global del escenario (`GLOB_STG_BOT`) menos 1.25 tiles y el retardo original de 300 ms. El desplazamiento X de 6 px y el giro a la derecha ocurren al terminar ese retardo, no al iniciar la bajada.
- Al terminar el retardo se restaura la física normal: gravedad, aterrizaje en el suelo y aceleración/movimiento normal del personaje. Se eliminó el paseo artificial a velocidad constante y el bloqueo de Y que mantenía al jugador flotando.
- La secuencia tras romper el puente también vuelve al movimiento y gravedad normales en lugar de desplazarse con velocidad fija y sin colisiones.
- Para skins que no tienen `fallStart`, el renderer intenta el frame `jumpStart`, como el original, en vez de mostrar un rectángulo o una pose inexistente.
- Se añadió la pose `climbStart` durante el deslizamiento y la espera en el mástil.
- Commits principales: `34dbe30aa2e9a028f2eccffb40de102782912292`, `ee0d6e6077d0e7eb607c0904ec7ad6d0bf871844`, `da4a50617a61bc5b9970383f46b49112dde70ce5`, `91084b59c768fa1f6b519042bee1a0402a4f0a8b` y `9a5b1abf6f003fa33c07ae297161baa634930604`.
- Prueba de regresión: verifica la bajada, el retardo de 300 ms, el offset de 6 px al terminar el retardo, el cambio de orientación, la caída y el aterrizaje, además de la caminata acelerada.
- Commit de prueba final: `b862c1eea62a2c95e4a6c66b9856ffec33cc2be9`.

**Validación CI del estado consolidado `b862c1e`:** 43/43 pruebas aprobadas en 5 archivos, TypeScript y build correctos.


### Novena revisión: transporte continuo sobre plataformas móviles

- Se detectó una brecha en el orden temporal del motor web: la colisión del jugador se resuelve antes de actualizar el movimiento de las plataformas. El código anterior solo aplicaba una fracción de velocidad al aterrizar; en los frames siguientes no conservaba la posición relativa del jugador respecto a la plataforma.
- Ahora el jugador registra qué plataforma lo sostiene y la posición de esa plataforma en el último frame. Al terminar el movimiento de cada plataforma, aplica el desplazamiento real `Δx/Δy` al jugador en el mismo frame, no una velocidad aproximada ni un arrastre diferido al frame siguiente. Esto cubre plataformas horizontales, verticales, StepFall, nubes StepConstantRight y poleas.
- El vínculo se elimina al saltar, abandonar el soporte, aterrizar en suelo sólido o perderse la plataforma; por tanto, no se arrastra al jugador después de dejar el borde.
- Las pruebas verifican el transporte continuo de StepConstantRight y StepFall a través de varios frames.
- Commits: `0685eeaf65dc2b38f32375241d1bcce33a08cebf` (estado de soporte), `9f359631619a37fe75b67ef855e39a555079cf91` (física) y `2172f1527d559eb7056a310de1e550e01e54f459` (regresión).


### Décima revisión: cámara horizontal integrada al bucle de juego

- Se comprobó que el renderizador ya desplazaba el mundo mediante `cameraX`, pero el bucle normal de juego nunca actualizaba esa coordenada. La cámara solo avanzaba en la demostración del título: los niveles jugables permanecían con cámara fija.
- La primera extracción duplicó temporalmente el cálculo que ya existía al final de `updatePlayerPhysics()`. Se corrigió: la lógica original se centralizó en `src/engine/camera.ts` y `physics.ts` la invoca exactamente una vez por frame; `GameCanvas` no vuelve a actualizarla. El mundo sigue en coordenadas globales y solo se desplaza la vista.
- Se implementan el umbral centrado (256 px), scroll solo a la derecha (240 px), límites, overrides, scroll forzado, auto-scroll a 100 px/s, encuadre de Bowser a 150 px/s y salida por hacha manteniendo al jugador a la derecha. También se portan el offset individual `screenScrollPosOffset`, los bordes persistentes durante el recentrado tras Bowser y la pasada recursiva de `forceShiftScreenToFollowPlayer`. El borde de salida usa `GLOB_STG_RHT = SCREEN_WIDTH = 512`, no el ancho total del mapa.
- Se agregaron pruebas para seguimiento centrado, límites del mundo, modo de solo avance y auto-scroll.
- Commits iniciales y correcciones: `5a4f066b933adbe4e98a9c143d9cbc6f0bebec43`, `bc3ed7d8725ded84dd33551c8f2abda954a86016`, `516ff8f48952697afcb4f7b698093bdcb0cffce2` (extracción fiel), `4bdcbe23577b11decb2e4c1eaed625c8c72d8349` (único punto de actualización), `0d5e262c081646c0c508e2c7a3f530a0d1c7b4f8` (eliminación del doble update), `39b89d95c74ca388915aaf0701fcd61a47640898` y `f975f8a8f756e154c62d2e530332481864711153`.
- La cámara vertical permanece fija, como en `Level.scrollScreen()`; sincronización de parallax y capas se realiza ya en el renderer a partir de `cameraX`.


### Undécima revisión: profundidad real de objetos

- Se comparó `Level.setIndexOfStgObjs()` con las propiedades de `AnimatedObject` y `Scenery`, no solo con el nombre visual de cada sprite.
- `PiranhaGreen.setStats()` marca la planta con `behindGround = true`; el renderer ahora la dibuja antes de las tiles, detrás de la tubería/suelo. La propiedad se conserva en el modelo para que el mismo tratamiento sirva a las variantes roja, verde y descendentes.
- `Pickup.exitBrickStart()` marca power-ups emergentes con `bottomAo = true` y `behindGround = true`; al terminar de salir del bloque elimina `behindGround`. Por eso los power-ups se dibujan después de plataformas, en la pasada equivalente a `AO_BOTTOM_STG_DCT`, no junto a las monedas detrás del suelo.
- Se confirmó que monedas y monedas voladoras usan `behindGround`; las enredaderas también se dibujan detrás del suelo, y el hacha del castillo pertenece a `bottomAo`. El renderer ya separa monedas, enredaderas, hacha y power-ups en pasadas compatibles con esas reglas.
- Prueba añadida para verificar que Piranha verde/roja reciben `behindGround` y los enemigos terrestres normales no.
- Commits: `433639517f4fff627524717a78d55e74c6b3da71` (metadato), `2eafbe8724b272117471dfdec770d08d0af25895` (clasificación), `5e4ef4b11135be90850c6f99c40384eac6e07ad1` (renderer) y `a7266f0f90f5a23919f3905f84edd69e1582d65d` (prueba).


### Duodécima revisión: presentación visual después de completar el nivel

- Se detectó que el renderer colocaba la bandera del castillo directamente en `endY`, saltándose su subida. El original la inicia en `y` y la eleva a 90 px/s hasta `endY`.
- Ahora la bandera se dibuja desde su posición actual y la presentación de victoria sigue avanzando después de bloquear el control del jugador: se actualizan los efectos (incluidos fuegos artificiales) y la bandera del castillo durante `level_clear`.
- Se añadió una prueba que verifica la velocidad de 90 px/s, el límite por frame y que la animación termina exactamente en `endY`.
- Commits: `30c8c8f7ae340e53441d942cafa75a95b489ce87` (actualización de presentación), `6926d2cc02592e779cf849369805f1e4a51dabec` (bucle), `e0419ad2db6b8b6e2f553f37b3ff34e28a5b95bd` (renderer) y `e25a2181cb0df4f33098874622d39a99fbd91eb6` (prueba).
- La secuencia ahora convierte cada segundo restante en 50 puntos a intervalos de 10 ms, conserva el último dígito del tiempo antes de convertirlo y lanza 1/3/6 fuegos artificiales según corresponda. Usa las posiciones originales de `FireworkLocations`, separa cada lanzamiento 400 ms, suma 500 puntos por explosión y espera 1 s tras la última. Si no corresponde fuego artificial, una salida normal con mástil espera 2 s; una salida de dungeon o el final por hacha de Bowser (sin mástil) espera 3.5 s. La simulación de enemigos y proyectiles queda pausada durante la conversión y la celebración.
- La finalización ahora espera también el temporizador de música de victoria original: 250 ms después del retardo de bajada de bandera, se inicia el tiempo de canción específico del personaje más 1 s de cola. Duraciones AS3 verificadas: Mario/Luigi 5.4 s, Link 4.2 s, MegaMan/Bass 5.48 s, Samus 4.25 s, Simon 4.08 s, Bill 3.73 s, Ryu 4.0 s y Sophia 3.0 s.
- Limitación de recursos confirmada: el árbol versionado no contiene bancos ni archivos de música (NSF/NSFE, GBS, SPC, VGM/VGZ, MP3, OGG o WAV). El temporizador ya respeta la duración original, pero todavía falta recuperar los recursos de audio para sustituir la melodía de respaldo por el tema de victoria auténtico.


- Commits de la secuencia completa: `cd6255bc7d846f5f533d6766d1621b25cae79602` (estado), `6bbf28dd38b1dd457e0201214971dc80ad3c979e` (fireworks 1/3/6), `720b3253f3621b25ee11b8b1cfc75b45cc000e9a` y `c031a83746b272c86d76500a15120e9bc7322197` (conversión de tiempo), `f796640e1c5b35e7890c57d314b8ffbdd5eb5c65` (pausa de simulación), `0a299af978091d345b7bb1fbf37041c8061d587e` (tipo de fase), `00baebded431aa740bf977d18308dcd6daa2b4c0`, `52a804391a397c7137ff05ba84d49177ea947148`, `5a3dd2d60cb7f91df71802c9789335891d572b18`, `5fb53fc58c793fe8cfc53f79e0897c1436d9f7c2` y `1cd136ddc3a4690d314a8e191d10c41696beffc4` (pruebas).


- Commits de sincronización musical: `018b148eedaeb21142f1d1dd9fa4483539a316ed` (estado), `3b0b422c2dd3ac3654a6be914477b005daac0083` (temporizador por personaje), `6ab247d863b743ddaabed2fbea3c50ca2de4a598` (pausa durante cola) y `9cca8ec13f970aaf504757eaed550d7ba833d41f` (prueba).


- Ajustes finales de temporización: `30b5de27c0ee4db0d794f62cc823c8be09f3e361` y `d75f484b916ed479114ac8300f025a4585fd6c03` (tolerancia temporal), `921343918cc74f088446565211e8c8851cec5475` (3.5 s para salida por hacha), `50f2a20529d3cbd39b3467888c017f1773ca311d` y `b07af0e35271cd4b0ad1d296f872fd5963106fd8` (regresiones), `1cfcb52c7aed50b8a183af2f14ad4e69fbd3f074` (cola musical) y `5dcf05ef5b4120f57094acfc674651e87a9fdaa6` / `0ac74400314010d6dd206680c59a0877ace2f21c` (tipos, pausa y sonido de puntos).


### Verificación automatizada de esta tanda

- GitHub Actions para `0ac74400314010d6dd206680c59a0877ace2f21c`: **52/52 pruebas aprobadas**, TypeScript sin errores y build de producción correcto.
- La verificación incluye transporte horizontal/vertical de plataformas, umbrales de cámara y modos de Bowser/salida, profundidad de Pirañas, subida de bandera, conversión de tiempo, secuencia 1/3/6 de fuegos artificiales, retardos de dungeon y temporizadores musicales por personaje.
- La melodía auténtica de victoria sigue pendiente de recuperar los bancos de música originales; el reloj de finalización ya respeta sus duraciones AS3.


- Commits de fidelidad de fuegos artificiales: `c1c827d68c26fd8d882b619e69a6a8f00f4e827c` (duración y sonido de cañón). CI posterior: 51/51 pruebas, TypeScript y build aprobados.


- El renderer intenta ahora dibujar el símbolo SWF original `Firework`, avanzando sus frames cada 115 ms como `AnimationTimers.DEL_VERY_SLOW`; conserva la explosión geométrica como fallback si el clip no está presente en el manifiesto extraído. Commits: `3998e000f19340e85d52c5d43a4dbf24e2e5d81c` y `d72347427d568adfd4c66aec2e3f1dc6ea804283`.


- Se corrigió también el orden de los objetos animados: proyectiles, piezas de ladrillo y fuegos artificiales se dibujan antes del gráfico del jugador, como en `Level.setIndexOfStgObjs()`; `FlyingCoin` se mueve a la pasada `behindGround` junto a las monedas y antes de las tiles. La capa `inFrontOfEverything` permanece por encima del jugador. Commit: `300e2ea2409da772d047f8ff8afa179307a6a882`.


- La inspección de todas las clases `Ground` confirmó que `Brick.startBounce()` es el caso dinámico de `afterGround`: el ladrillo pasa delante del suelo mientras rebota y vuelve a su pasada normal al aterrizar. El renderer ya reproduce esa transición con `bumpOffset`; queda documentada junto a los grupos `behindGround` y `bottomAo`.


## Estado consolidado vigente (prevalece sobre notas históricas anteriores)

Las entradas anteriores registran la investigación en orden cronológico; cuando una nota antigua dice «pendiente» y esta sección la marca como implementada, prevalece este estado consolidado.

### Implementado y cubierto por pruebas

- **Movimiento del jugador:** salto y crouch-jump Mario/Luigi, colisiones y transporte sobre plataformas móviles.
- **Plataformas:** pivote central original, emparejamiento de poleas, movimientos opuestos, activación de `StepFall`, persistencia de `StepConstantRight`, ondas y carry vertical/horizontal.
- **Cámara:** lógica original extraída a `engine/camera.ts`, llamada una sola vez desde física; seguimiento centrado, scroll solo a derecha, Bowser, salida de hacha, auto-scroll y límites.
- **Profundidad:** scenery por grupos originales; `Piranha` y `FlyingCoin` detrás del suelo; ladrillos rebotando en `afterGround`; power-ups emergentes y hacha en `bottomAo`; proyectiles y efectos animados antes del jugador; scenery superior por encima de todo.
- **Fin de nivel:** bajada del mástil, pausa y orientación, conversión de tiempo a 50 puntos por segundo, fuegos artificiales 1/3/6 con posiciones/ritmo/puntuación/sonido, tiempos de salida y temporizadores de música por personaje.
- **Daño:** impulsos físicos específicos portados para los personajes que tienen constantes explícitas verificadas en AS3; el ciclo completo de daño todavía no está terminado.

### Pendiente real

1. **Cámara:** `updateCamera()` ya está conectada al final de cada paso de simulación, después de actualizar enemigos y efectos. Falta portar el ciclo propio de Sophia que crea y amortigua `screenScrollPosOffset` durante adhesiones/recolocaciones en superficies, desprendimientos y transiciones de pared; no se genera por aterrizajes ordinarios. El `Character.teleport()` original ya tiene su equivalente: los teleporters de la misma área activan `cameraForceShiftToPlayer`, incluso cuando el scroll hacia la izquierda está deshabilitado. La regresión cubre el recenterizado hacia atrás. La secuencia de Bowser ahora activa `cameraForceScrollLeft` y `cameraKeepPlayerOnRight` solo al terminar `bridgeCollapse`, reproduciendo el orden de `getAxe()` y `axeEnd()`. El límite horizontal del hacha se conserva durante el colapso y se libera al terminarlo. Si el nivel no contiene bloques de puente, la transición de hacha se completa sin dejar un `bridgeCollapse` vacío bloqueando la cámara. La salida del mástil porta además el `rightScrollPosOvRd` de `MarioBase.flagDelayTmrLsr()`, incluido el desplazamiento horizontal de 6 px exclusivo de Mario/Luigi.
2. **Plataformas:** cuerda de poleas `PullyRope/PullyRopeEnd` y casos `FlagJump` necesitan contraste visual y de comportamiento en sus niveles originales.
3. **Personajes y armas:** Rush/Coil de Mega Man; escudo y ataques verticales de Link; tabla completa de `PickupInfo` y upgrades; excepciones de armas por personaje.
4. **Animaciones/daño:** orientación, frames, invulnerabilidad y recuperación de daño por personaje; clips y transiciones de enemigos aún incompletos.
5. **Skins:** validar extracción de máscaras/UV/paletas con los manifiestos generados y una matriz de personajes × skins × temas.
6. **Audio:** localizar `assets/audio/seq/` y `SmbcSounds.swf`; los archivos no están en el árbol versionado. La temporización de victoria ya está portada, pero no la música auténtica.
7. **Persistencia/campañas:** validar guardar/cargar y las tres campañas completas en navegador.

### Verificación

- CI en los commits de código `0ac74400314010d6dd206680c59a0877ace2f21c`, `300e2ea2409da772d047f8ff8afa179307a6a882`, `7722f8662a76f6be2a32b8382ea9ddfe4e86220f` y `80763a17a712d8d7f9b001c9e7c09a1f13ca7dbc`: **52/52 tests**, TypeScript y build de producción correctos.
- Esta verificación automatizada no sustituye la comprobación visual/sonora en Codespaces. Las tres correcciones de salto, mástil y pose que el usuario probó quedaron confirmadas; las últimas correcciones de cámara, capas y victoria todavía requieren su comprobación en el navegador.


- Refinamiento de cámara: `08a3146696912a1e69943d6521a60bee18283102` (estado), `4975ef0e41d2a3c1b0cd657b4d4453eeeae0ab54` (offsets persistentes y shift forzado), `a0282df5cca7122b0557ac7a2faab5f002683228` (pruebas), `37ef542b3e7c11c745b57bc86bb5f98e1d805d78`, `8c852607a2d6873d2d1168fc0d89eeb4400354de`, `7722f8662a76f6be2a32b8382ea9ddfe4e86220f`, `e9b2d80e434c71174ce0d49f36bf4bba3a79395d` y `80763a17a712d8d7f9b001c9e7c09a1f13ca7dbc` (regresión, activación por hacha y liberación del límite de cámara al recogerla).

### Reproducción del margen lateral invisible de 6 px

- `Level.as` define `SCREEN_UNWALKABLE_BUFFER = 6`. El port aplicaba el límite en el borde geométrico del mundo; ahora mantiene los 6 px originales en ambos extremos globales.
- La velocidad solo se detiene cuando apunta hacia el límite, sin cancelar el movimiento que se aleja de él.
- Se añade una regresión que comprueba ambos extremos mediante `updatePlayerPhysics()`.
- Alcance: estos límites corresponden a `worldWidth`. La representación de límites locales (`locStgLft`) requiere una auditoría independiente antes de portarla.
- Referencia original: `Level.hitTest()` y `Character.groundOnSide()` en ActionScript 3.


### Investigación de Sophia: adhesión a superficies y offset de cámara

- Se contrastaron \`Sophia.as\` y el motor de colisiones actual. El offset **no** nace de aterrizajes ordinarios: \`activateAttachToWall()\` lo genera al recolocar a Sophia sobre una superficie; \`wallTransStart()\` lo acumula al iniciar una transición; \`detachFromWall()\` lo genera al desprenderse. La ruta especial de desprendimiento asigna finalmente \`screenScrollPosOffset = scrollDist\`, reemplazando cualquier acumulado previo.
- El suavizado AS3 de \`checkState()\` es exacto: mientras no esté en \`ST_WALL_TRANS\`, calcula \`screenScrollPosOffset -= scrollDist * 5 * dt\`, multiplica por \`Math.pow(0.01, dt)\`, copia el resultado a \`scrollDist\` y elimina el offset cuando su valor absoluto es menor que \`0.5\`. No conviene portar este easing aislado mientras no existan los eventos de adhesión/desprendimiento que lo alimentan.
- La transición de pared no es una interpolación genérica: usa 8 frames normales o 9 invertidos. \`wallTransStart()\` calcula el destino de posición, velocidad, rotación y orientación; \`baseVertTmrHandler()\` avanza un frame por ciclo, suma \`ssxInt\` al offset y llama a \`wallTransEnd()\` al alcanzar el frame final. \`attachToWall()\` limpia el offset y el incremento al terminar.
- Constantes AS3 confirmadas: \`CLIMB_OFS = 24\`, \`CLIMB_INVERTED_OFS = 8\`, \`MIN_NORMAL_CLIMB_DIST = 20\`, \`MAX_INVERTED_CLIMB_DIST = 30\`, \`NUM_WALL_TRANS_FRAMES = 8\`, \`NUM_WALL_TRANS_INV_FRAMES = 9\`, \`SCROLL_EASE_SPEED = 5\`, \`SCROLL_FRICTION = 0.01\` y \`SCROLL_MIN_DIST = 0.5\`.
- La adhesión también depende de callbacks del \`HitTester\`: \`groundOnSide()\` puede transferir Sophia a una pared opuesta; \`groundAbove()\` puede adherirla al techo. Ambos evitan actuar durante \`ST_CLIMB\`/\`ST_WALL_TRANS\` y aplican condiciones de velocidad, hover, agua, rotación y soporte.
- Brecha del port confirmada: \`HeroEntity\` solo tiene \`wallClinging\`/\`wallSide\`, usados por Ryu; no modela orientación/rotación ni estado de transición Sophia. \`updatePlayerPhysics()\` resuelve colisión lateral con tiles y solo habilita el cling de Ryu; la colisión de techo también es genérica. No hay callbacks equivalentes a \`groundOnSide()\`/\`groundAbove()\` para Sophia ni una consulta de soporte equivalente a \`Level.getGroundAt()\`.
- Decisión de implementación: no reutilizar \`wallClinging\` ni agregar un offset artificial. La siguiente etapa debe introducir un estado específico de Sophia y una capa de consultas de superficie que reproduzca los callbacks AS3; después se portan adhesión/desprendimiento y, por último, la transición de 8/9 frames y su offset. Los tests deben cubrir cada transición y garantizar que los demás personajes no cambien.
- No se modificó física en esta revisión: implementar solo el offset o simular adhesión con las colisiones actuales daría una falsa apariencia de paridad 1:1.

- Se inspeccionó además \`HitTester.groundHitTest()\`, \`checkLastHitPoints()\` y \`calcAxis()\`: el original clasifica el lado de contacto usando las hitboxes actuales y anteriores, calcula la penetración en ambos ejes y despacha el callback lateral/superior/inferior correspondiente. Para Sophia, esto es relevante porque su adhesión se ejecuta desde \`groundOnSide()\` y \`groundAbove()\`, no desde un detector de pared separado que ignore el orden de resolución.
- \`Platform\` hereda de \`Ground\` y posee hitbox propia; el HitTester trata explícitamente las plataformas como sólidos de colisión y las entrega a la resolución de ejes. El port actual, en cambio, solo las considera superficies de aterrizaje unidireccional superior. Por eso una implementación fiel de Sophia debe contemplar también caras laterales e inferiores de plataformas, y conservar el vínculo de soporte cuando se adhiera a ellas.

- Se verificó el gating de mejoras: el original define `START_WITH_UPGRADES = []`; `wallTransStart()` exige `UPG_wallClimb` y las transiciones hacia techo exigen además `UPG_ceilingClimb`. `Sophia.as` declara `UPG_hover` como mejora independiente y `HOVER_MAX = 8`. El port ahora conserva los identificadores originales `UPG_wallClimb`, `UPG_ceilingClimb` y `UPG_hover` al recogerlos desde bloques; falta todavía aplicar sus condiciones en la física. El depósito de hover se corrigió a 8 unidades; la activación exige `UPG_hover` y una segunda pulsación tras iniciar el salto, el consumo es discreto cada 300 ms y la recarga cada 2000 ms. Si la estrella permite hover con depósito vacío, el modo persiste hasta el siguiente tick de consumo de 300 ms después de acabar la estrella. La equivalencia exacta de temporizadores y sus interacciones con agua, resortes y estados de pared continúa en validación.
- La regeneración y el consumo originales no son una barra porcentual continua: \`GAIN_HOVER_TMR\` incrementa una unidad cada 2000 ms y \`LOSE_HOVER_TMR\` consume una unidad cada 300 ms; el hover se activa por la entrada de salto solo con la mejora, fuera de suelo/resorte/agua y si queda munición (salvo estrella/munición infinita). La implementación posterior debe portar esos relojes y sus condiciones, o demostrar mediante tests una equivalencia temporal exacta.
- CI del commit \`aa9f05176cc7eb66c50db77d4ad64ac2579297de\`: **54/54 pruebas aprobadas**, TypeScript y build completados correctamente. El fallo previo en la prueba de cámara se debió a expectativas obsoletas que aún suponían que \`updatePlayerPhysics()\` actualizaba la cámara; el commit \`aa9f051\` alineó esas pruebas con la propiedad actual de \`updateGameState()\` como único punto de actualización. La prueba de cámara integrada espera 45 px (1 px de auto-scroll + 44 px de corrección por umbral), y las pruebas unitarias de cámara invocan \`updateCamera()\` explícitamente.

### Detalle temporal y controles de las transiciones de Sophia

- `GameLoopTimer.update()` acumula `LEVEL.dt * 1000` y comprueba el intervalo una vez por actualización. Si lo alcanza, dispara como máximo un evento y resta un único intervalo, conservando el tiempo residual; no recupera múltiples eventos mediante un bucle. `BASE_VERT_TMR` usa `DEL_WALL_TRANS_TMR = 25 ms`. Este temporizador no equivale a avanzar una transición por tick de física: el acumulador mantiene el ritmo independientemente de que la simulación avance a 60 Hz. Las pruebas a 25 ms y 60 Hz verifican el ritmo.
- `baseVertTmrHandler()` avanza un frame por evento mientras no esté en el frame final. En cada avance aplica `yOfsInt` y suma `ssxInt` a `screenScrollPosOffset`. Al alcanzar el frame final ejecuta `wallTransEnd()`, que termina la transición y limpia el incremento y el offset. El incremento horizontal se calcula dividiendo por `numWallTransFrames - 1`: 7 intervalos normales y 8 invertidos.
- La orientación original usa `ROT_WALL_BOT = 0`, `ROT_WALL_LEFT = 90`, `ROT_WALL_RIGHT = -90` y `ROT_WALL_TOP = 180`. `vertical` determina el eje de movimiento: horizontal en suelo/techo y vertical en paredes.
- Los controles se remapean al cambiar de orientación. Las direcciones del mando representan direcciones locales de Sophia: en paredes, izquierda/derecha controlan el desplazamiento vertical; arriba/abajo se transforman según la pared y la orientación. `movePlayer()` aplica la aceleración sobre `vx` o `vy` según `vertical`.
- La adhesión está condicionada por `SOPHIA_WALL_CLIMB`; adherirse al techo requiere además `SOPHIA_CEILING_CLIMB`. Las comprobaciones de superficie también consideran huecos de una o más tiles, superficies invisibles, plataformas y distancias máximas/mínimas. No se deben sustituir por una detección de cualquier tile adyacente.
- Consecuencia para el port: la próxima implementación debe introducir primero el estado de orientación y el mapeo de controles de Sophia; después, la resolución de colisiones específica que emita los eventos de adhesión/desprendimiento; finalmente, el temporizador de transición y el offset de cámara. Mantener intactos los caminos de los demás personajes.
- Referencias originales: `Sophia.as` (`checkState`, `movePlayer`, `checkWallsForClimb`, `wallTransStart`, `baseVertTmrHandler`, `groundOnSide`, `groundAbove`) y `GameLoopTimer.as` (`update`).

### Orden original de temporizadores y callbacks de colisión de Sophia

- `Level.gameLoop()` limita `dt` a 45 ms y actualiza los `GameLoopTimer` activos antes de actualizar plataformas, objetos animados y sólidos, y antes de ejecutar `checkCollisions()`.
- `GameLoopTimer.update()` acumula `dt * 1000`, pero utiliza un único `if (timePassed >= delay)`: despacha como máximo un evento por actualización y resta un intervalo. El tiempo sobrante se conserva para actualizaciones posteriores.
- Por tanto, `BASE_VERT_TMR` ejecuta `baseVertTmrHandler()` antes de las colisiones de ese mismo ciclo. El port debe conservar ese orden y no sustituirlo por un bucle que avance varios frames de transición en una sola actualización.
- `HitTester.groundHitTest()` compara las hitboxes actuales y anteriores. `checkLastHitPoints()` identifica la relación previa entre los objetos; `calcAxis()` decide el eje de resolución según las penetraciones y velocidades, y despacha los callbacks de contacto a ambos objetos.
- Los callbacks laterales y superiores de Sophia dependen de esa clasificación: `groundOnSide()` puede cambiar de una pared a la opuesta cuando encuentra una superficie válida y espacio libre al otro lado; `groundAbove()` puede iniciar la adhesión al techo bajo sus condiciones de velocidad, orientación, hover y mejoras.
- `Ground.setColPoints()` define superficies de 32 × 32 px. `Platform` hereda de `Ground` y participa en el mismo sistema de colisiones; Sophia también conserva relaciones de soporte y movimiento con plataformas.
- Diferencia arquitectónica confirmada: la física TS resuelve movimiento horizontal y vertical por separado y solo trata las plataformas como aterrizajes superiores unidireccionales. Para reproducir los callbacks originales se necesita una capa de contactos que conserve las posiciones anteriores, clasifique los lados de contacto y permita resolver las caras pertinentes de tiles y plataformas.
- Orden de implementación: (1) modelo de contactos y clasificación de ejes; (2) callbacks específicos de Sophia; (3) consultas de soporte y adhesión; (4) desprendimiento y transiciones temporizadas; (5) pruebas de regresión para los demás personajes.
- Referencias: `Level.gameLoop()`, `Level.checkCollisions()`, `HitTester.groundHitTest()`, `HitTester.checkLastHitPoints()`, `HitTester.calcAxis()`, `Ground.setColPoints()`, `Sophia.groundOnSide()`, `Sophia.groundAbove()` y `GameLoopTimer.update()`.

### Mapeo direccional y condiciones exactas de adhesión de Sophia

- El mapeo de botones depende de `rotation` y se actualiza mediante `setSophiaDirBtns()`. La correspondencia original es:
  - `ROT_WALL_BOT`: arriba→arriba, abajo→abajo, izquierda→izquierda, derecha→derecha.
  - `ROT_WALL_LEFT`: arriba→izquierda, abajo→derecha, izquierda→abajo, derecha→arriba.
  - `ROT_WALL_TOP`: arriba→abajo, abajo→arriba, izquierda→izquierda, derecha→derecha.
  - `ROT_WALL_RIGHT`: arriba→izquierda, abajo→derecha, izquierda→arriba, derecha→abajo.
- `movePlayer()` aplica aceleración sobre `vx` cuando `vertical == false` y sobre `vy` cuando `vertical == true`. La fricción también se aplica al eje correspondiente. La orientación, `vertical`, `revScaleX` y `sophiaScaleX` son estados distintos y no deben reducirse a un único indicador de pared.
- `groundOnSide(g, side)` solo intenta cambiar de pared cuando Sophia está en el aire, no está usando hover y cumple las condiciones de agua originales. Desde la pared izquierda, un contacto derecho puede adherirla a la pared derecha si existe suelo visible y la celda exterior está libre; desde la pared derecha se aplica la condición simétrica. Si el contacto lateral llega sin `Ground`, se desprende.
- `groundAbove(g)` permite adherirse al techo únicamente si el suelo es visible, Sophia está en el aire, `vy < 0`, la orientación actual es suelo, no se mantiene abajo y no está usando hover. También bloquea la operación durante escalada/transición y ante determinados estados de atasco.
- `groundBelow(g)` desprende a Sophia cuando está orientada al techo. En orientación vertical resuelve el contacto inferior sobre el eje vertical y anula `vy`; no equivale a un aterrizaje normal.
- `activateAttachToWall()` conserva las velocidades del eje tangencial, recoloca la hitbox, invierte la escala horizontal, recalcula las direcciones relativas y registra el desplazamiento de cámara. No debe implementarse como un simple cambio de orientación.
- Referencias: `Sophia.movePlayer()`, `setSophiaDirBtns()`, `pressUpBtn()`, `pressDwnBtn()`, `pressLftBtn()`, `pressRhtBtn()`, `relUpBtn()`, `relDwnBtn()`, `relLftBtn()`, `relRhtBtn()`, `groundOnSide()`, `groundAbove()`, `groundBelow()` y `activateAttachToWall()`.
