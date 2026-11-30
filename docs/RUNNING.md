# Como ejecutar y probar

## Preparar assets (una vez; los assets no se versionan)
```
python3 tools/extract_swf.py original/supermariobroscrossover.exe web/public/assets
python3 tools/extract_atlas.py original/supermariobroscrossover.exe web/public/assets/atlas.json
cd web && npm install
```
Sin `atlas.json` el juego no arranca. (Un script unico de setup esta en el backlog de `ARCHITECTURE.md`.)

## Ejecutar
`cd web && npm run dev` y abrir la URL indicada. Pruebas: `npm test`, `npx tsc --noEmit`.

## Controles
| Tecla | Accion |
|---|---|
| ← → | mover |
| ↓ | agacharse (grande; chico solo si el skin tiene frame `crouch_1`); mantenida al saltar = salto agachado |
| Shift / Z | correr |
| Espacio / ↑ | saltar |
| `[` `]` | bajar/subir el tope de FPS (15/20/30/45/60) |
| F | frameskip ON/OFF |
| W | pared izquierda ON/OFF (temporal hasta el menu de Pausa) |

## Depuracion (solo en `npm run dev` o con `?debug` en la URL)
| Tecla / parametro | Accion |
|---|---|
| G / H / K | crecer / recibir golpe / morir |
| N | siguiente skin (0..15) |
| T | siguiente bloque de tema (se muestra 0..N-1) |
| `?debug&col=N` | coloca a Mario en la columna N (p. ej. `col=192` junto a la bandera) |

Si las teclas no responden, hacer clic en el juego para darle foco.
