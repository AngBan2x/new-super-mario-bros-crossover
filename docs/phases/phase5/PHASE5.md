# Fase 5: audio

**Estado: en curso (iniciada 2026-12-25).** Objetivo: musica y efectos 1:1 con el original.

## Decisiones (2026-12-25, con el usuario)
- **Motor:** libgme (el que usa el original, `libgme.swc`) compilado a WebAssembly, con un AudioWorklet (ya decidido en `ARCHITECTURE.md`). Descartados: un reproductor web de terceros (cobertura de SPC/GBS sin comprobar) y convertir la musica a audio al extraer los assets (mas peso, bucles dificiles, otra herramienta en Windows).
- **Orden:** 5A a 5D.

## Hallazgos
- Assets extraidos: 436 archivos de consola en `music/` (371 SPC, 30 NSF, 20 GBS, 10 NSFE, 4 SAP, 1 KSS; 28 MB) y 13 sonidos muestreados en `sounds/`.
- En `SoundInfo.as` muchos efectos (moneda, tuberia...) estan comentados; se supone que salen de archivos de consola (sin verificar, 5B).
- `SoundManager.initiate` crea 4 instancias de libgme: musica principal, musica secundaria (areas que no son la principal y estrella), efectos y otra.
- `SoundManager.changeMusic`: la cancion depende del juego de la skin, del tipo de area (`LevelTypes`), de la estrella y de si queda poco tiempo (version "hurry"); un grupo de tema de otro juego puede cambiar el tipo en `normal`, `cheepCheep` y `platform`.
- NES (`GameSuperMarioBros.createPlayList`, `SuperMarioBrosVs.nsf`, pistas desde 1; libgme usa indice desde 0): superficie 1, agua 2, subsuelo y bonus 3, castillo 5, cielo de monedas 7, intro 8; hurry 10-14 (sin version propia: la de superficie).

## Subfases
- [ ] **5A. Motor y musica de un nivel.**
  - [x] Seleccion de pista por tipo de area, skin NES (`core/music.ts`, `tests/music.ts`).
  - [ ] Compilar libgme a WASM. **Bloqueado:** falta un compilador Emscripten en el entorno y el permiso del usuario para obtenerlo.
  - [ ] AudioWorklet y arranque tras la primera pulsacion (politica de autoplay del navegador).
  - [ ] La musica cambia con el area.
- [ ] **5B. Efectos** de Mario y de los enemigos.
- [ ] **5C. Musica** por nivel y skin: estrella, poco tiempo, muerte, meta, jefe.
- [ ] **5D. Volumen, silencio y pausa.**
