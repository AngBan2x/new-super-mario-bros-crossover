# Documentacion del proyecto

Indice. La regla principal (mantener estos documentos al dia en el mismo commit que cada cambio) esta en [`process/DEVELOPMENT.md`](process/DEVELOPMENT.md).

| Carpeta | Contenido |
|---|---|
| [`process/`](process/) | Reglas de desarrollo, lista de comprobacion antes de commitear, verificacion, git, assets y legalidad. |
| [`guide/`](guide/) | Como preparar assets, ejecutar, controles y teclas/parametros de depuracion ([`RUNNING.md`](guide/RUNNING.md)). |
| [`architecture/`](architecture/) | Decisiones de stack y tiempo, pipeline de assets, mapa AS3 -> TS, estado de las fases y backlog ([`ARCHITECTURE.md`](architecture/ARCHITECTURE.md)); decisiones transversales como [`I18N.md`](architecture/I18N.md). |
| [`phases/`](phases/) | Una carpeta por fase con su plan/estado y, si hace falta, su registro de problemas. |

## Fases
| Fase | Estado | Documentos |
|---|---|---|
| 1. Base jugable (simulacion, niveles, fisica de Mario) | Cerrada | [`phase1/PHASE1.md`](phases/phase1/PHASE1.md) |
| 2. Graficos (atlas, Mario, paletas, temas, skins) | Cerrada (con diferidos) | [`phase2/PHASE2.md`](phases/phase2/PHASE2.md), [`phase2/PHASE2_LOG.md`](phases/phase2/PHASE2_LOG.md) |
| 3. Objetos de nivel | **En curso (3A-3G hechas; faltan 3F.3, 3I.2, 3H)** | [`phase3/PHASE3.md`](phases/phase3/PHASE3.md), [`phase3/PHASE3_LOG.md`](phases/phase3/PHASE3_LOG.md) |
| 4-8 | Sin planificar en detalle | Lista en [`ARCHITECTURE.md`](architecture/ARCHITECTURE.md) |

## Convenciones
- Estructura de cada fase: `phases/phase<N>/PHASE<N>.md` (plan, hallazgos con su fuente AS3, estado) y `PHASE<N>_LOG.md` (problemas: sintoma, diagnostico, causa, solucion, verificacion, archivos).
- Casillas: `[x]` hecho, `[~]` parcial o diferido (con destino), `[ ]` pendiente.
- Al crecer una carpeta, mantener el indice de este archivo actualizado.
