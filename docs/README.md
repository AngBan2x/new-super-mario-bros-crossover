# Documentacion del proyecto

Indice. La regla principal (mantener estos documentos al dia en el mismo commit que cada cambio) esta en [`process/DEVELOPMENT.md`](process/DEVELOPMENT.md).

| Carpeta | Contenido |
|---|---|
| [`process/`](process/) | Reglas de desarrollo, lista de comprobacion antes de commitear, verificacion, git, assets y legalidad. Detalles por revisar tras el port 1:1: [`POST_PORT_REVIEW.md`](process/POST_PORT_REVIEW.md). |
| [`guide/`](guide/) | Como preparar assets, ejecutar, controles y teclas/parametros de depuracion ([`RUNNING.md`](guide/RUNNING.md)). |
| [`architecture/`](architecture/) | Decisiones de stack y tiempo, pipeline de assets, mapa AS3 -> TS, estado de las fases y backlog ([`ARCHITECTURE.md`](architecture/ARCHITECTURE.md)); decisiones transversales como [`I18N.md`](architecture/I18N.md). |
| [`phases/`](phases/) | Una carpeta por fase con su plan/estado y, si hace falta, su registro de problemas. |

## Fases
| Fase | Estado | Documentos |
|---|---|---|
| 1. Base jugable (simulacion, niveles, fisica de Mario) | Cerrada | [`phase1/PHASE1.md`](phases/phase1/PHASE1.md) |
| 2. Graficos (atlas, Mario, paletas, temas, skins) | Cerrada (con diferidos) | [`phase2/PHASE2.md`](phases/phase2/PHASE2.md), [`phase2/PHASE2_LOG.md`](phases/phase2/PHASE2_LOG.md) |
| 3. Objetos de nivel | Cerrada (con diferidos: enredaderas 3F.3 -> Fase 4, fondos con parallax 3I.2 -> Fase 10, canones 3H.2 -> Fase 4) | [`phase3/PHASE3.md`](phases/phase3/PHASE3.md), [`phase3/PHASE3_LOG.md`](phases/phase3/PHASE3_LOG.md) |
| 4. Enemigos, proyectiles y pickups restantes | En curso (4A a 4K hechas, con pruebas pendientes) | [`phase4/PHASE4.md`](phases/phase4/PHASE4.md), [`phase4/PHASE4_LOG.md`](phases/phase4/PHASE4_LOG.md) |
| 5. Audio | Cerrada (2026-12-28) | [`phase5/PHASE5.md`](phases/phase5/PHASE5.md), [`phase5/PHASE5_LOG.md`](phases/phase5/PHASE5_LOG.md) |
| 6. Interfaz y flujo | En curso | [`phase6/PHASE6.md`](phases/phase6/PHASE6.md), [`phase6/PHASE6_LOG.md`](phases/phase6/PHASE6_LOG.md) |
| 7-8 | Sin planificar en detalle | Lista en [`ARCHITECTURE.md`](architecture/ARCHITECTURE.md) |
| 9. Colecciones de niveles (Lost Levels, Special) | Planificada | [`phase9/PHASE9.md`](phases/phase9/PHASE9.md) |
| 10. Fondos y ambiente (parallax, capas animadas, movimiento del agua) | Planificada | Lista en [`ARCHITECTURE.md`](architecture/ARCHITECTURE.md) |

## Idiomas
Espejo en ingles de estos documentos en [`en/`](en/README.md) (generado al cerrar la Fase 3; si difieren, manda la version en espanol).

## Convenciones
- Estructura de cada fase: `phases/phase<N>/PHASE<N>.md` (plan, hallazgos con su fuente AS3, estado) y `PHASE<N>_LOG.md` (problemas: sintoma, diagnostico, causa, solucion, verificacion, archivos).
- Casillas: `[x]` hecho, `[~]` parcial o diferido (con destino), `[ ]` pendiente.
- Al crecer una carpeta, mantener el indice de este archivo actualizado.
