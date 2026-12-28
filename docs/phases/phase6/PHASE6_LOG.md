# Fase 6: registro de problemas

## L1. Fuentes, HUD e idioma (6A, 2026-12-28)
- **Fuentes:** como el original, son celdas de la hoja de interfaz del skin, recoloreadas con su paleta. El avance de cada letra lo marca el color que mide `FontChar.calcPos` (en la de menu es la sombra).
- **Acentos:** el original no trae acentos, ene ni apertura de interrogacion/exclamacion. Se componen: marcas dibujadas sobre la letra base y `?`/`!` invertidos (la sombra se redibuja).
- **Sin coma:** la fuente del HUD no la tiene; los mensajes que la usan la omiten. `tests/bitmapFont.ts` comprueba que cubre los dos idiomas.
- **Vidas:** el HUD del original no las muestra; salen antes de cada nivel (6B). Hasta entonces no se ven en pantalla.
- **Nombres:** algunos skins cambian el nombre del heroe y de la princesa (`core/names.ts`).
- **Idioma:** ingles por defecto; se cambia en el menu de pausa y se guarda en los ajustes.
