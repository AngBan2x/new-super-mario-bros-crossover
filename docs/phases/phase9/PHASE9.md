# Fase 9. Colecciones de niveles (Lost Levels y Special)

**Estado: planificada (sin empezar).** Se numera 9 para no renumerar las referencias existentes a las fases 5-8 (audio, UI, personajes, modernizacion); puede adelantarse a cualquier momento tras la Fase 4, salvo el selector de la pantalla de titulo (9A), que se apoya en la Fase 6.

## Punto de partida (2026-12-22)
- El original tiene tres `MapPack` (`data/MapPack.as`): `Smb` (33 niveles, 1-1 a 9-1), `LostLevels` (52 niveles) y `Special` (32 niveles). Los datos estan en `assets/documents/levelData*.xml` y se copian a `web/public/assets/level/`.
- El puerto solo juega `Smb.xml`. Existe un **atajo de depuracion** `?debug&pack=LostLevels` o `&pack=Special` (combinable con `level=` y `col=`), sin selector real ni progresion entre colecciones.
- `tests/packs.ts` comprueba que los 117 niveles de las tres colecciones se cargan y se ejecutan 2 s sin errores (no comprueba que se vean ni se jueguen bien).
- Objetos que solo aparecen en las otras colecciones y el puerto aun no reconoce: `enemySpiney`, `lakituEndMiddle` (Lost Levels) y `springGreen`; aspecto sin comprobar: `groundMushroomSinLft/Rht`, `standardPlatformStemMid/MidTop/RhtTop`, `sceneryText_*`, `cloudSmall`, `hillBig`.
- Pickups que solo estan en estas colecciones y ya funcionan: martillo (12), ala (4 de 5) y conejo explosivo (1), ver L23 de `PHASE4_LOG.md`.

## Plan
- [ ] **9A. Seleccion de coleccion**: lista de colecciones y de niveles por coleccion (identificadores y nombres de mundo propios), carga de la coleccion elegida, avance al siguiente nivel dentro de ella, ultimo nivel/final de cada una; dificultad y progreso guardados por coleccion. La interfaz definitiva (titulo) llega con la Fase 6; mientras tanto basta el selector del menu de pausa.
- [ ] **9B. Objetos nuevos**: `enemySpiney` (y su version del huevo de Lakitu), `lakituEndMiddle`, `springGreen`, decoraciones y plataformas sin aspecto verificado (ver arriba), revisando en cada caso la fuente AS3 y comparando con el juego original.
- [ ] **9C. Reglas propias de cada coleccion**: tiempos por nivel, puntos medios, `HideOnDifficulties`, items y enemigos habituales de Lost Levels (hongos venenosos, martillos, relojes), jefes y finales de cada coleccion; comprobar cualquier regla que `MapInfo`/`LevelID` distingan por coleccion.
- [ ] **9D. Recorrido de verificacion**: jugar o simular cada nivel de las colecciones (al menos hasta el final) y registrar errores en `PHASE9_LOG.md`; ampliar `tests/packs.ts` para llegar al final de cada nivel donde sea posible.
- [ ] **9E. Musica de las colecciones**: la musica no depende de la coleccion sino del conjunto de musica elegido (`MusicSets`: por personaje, por mapa/nivel o aleatoria) y del nivel; aqui solo hay que asegurar que las pistas de los niveles de Lost Levels y Special existen y se asignan bien (con la fase de audio).

## Dependencias
Fase 4 (enemigos y pickups, hecha salvo nado), Fase 6 (UI y flujo: titulo y selector final), fase de audio (musica por nivel). Cualquier mejora de fisica pendiente (nado del ala y de los niveles de agua) afecta a los niveles de estas colecciones.
