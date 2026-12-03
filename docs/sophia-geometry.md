# Sophia: geometría y controles

## Modelo introducido

La entidad mantiene estado propio para orientación (`floor`, `left-wall`, `ceiling`, `right-wall`), eje tangencial (`sophiaVertical`), superficie de soporte, inversión visual (`sophiaReverseScaleX`) y escala base (`sophiaScaleX`). Los campos son opcionales para mantener compatibilidad con entidades anteriores; la lectura de geometría aplica valores por defecto de suelo.

`mapSophiaDirectionalInput` reproduce el remapeo direccional de `Sophia.as` según ROT_WALL_BOT/LEFT/TOP/RIGHT. Devuelve también el eje y la dirección tangencial calculada. `setSophiaGeometry` mantiene sincronizados los campos al completar una futura transición.

## Alcance de esta etapa

Este commit establece el modelo geométrico y sus pruebas unitarias. No activa todavía el desplazamiento vertical en paredes ni cambia gravedad, hitboxes, colisiones o renderizado. Esos cambios deben entrar juntos en la siguiente etapa para evitar que Sophia atraviese tiles o se quede suspendida por usar gravedad del eje incorrecto.

## Referencia original

`src/com/smbc/characters/Sophia.as`: `ROT_WALL_BOT`, `ROT_WALL_LEFT`, `ROT_WALL_TOP`, `ROT_WALL_RIGHT`, `pressUpBtn`, `pressDwnBtn`, `pressLftBtn`, `pressRhtBtn`, `movePlayer`, `attachToWall` y `detachFromWall`.


## Movimiento orientado: primera integración

La física ya consume el remapeo direccional y selecciona el eje tangencial definido por la orientación. En paredes laterales la aceleración se aplica sobre `vy`; el eje `vx` queda reservado a la normal de la pared. El movimiento tangencial usa los valores originales `ax=800`, `fx=0.001`, velocidad máxima de 185 px/s y límites acuáticos de 130/200 px/s. Al estar adherida a una pared o al techo, Sophia no recibe gravedad que la separe de esa superficie. El resto de personajes conserva la ruta de movimiento existente.

Esta integración no declara terminada la locomoción de Sophia. Aún faltan el salto normal a la superficie, las hitboxes rotadas, los contactos/callbacks con tiles y plataformas y la transición completa de adhesión/desprendimiento. Esos elementos se incorporarán junto con la resolución de colisiones correspondiente; no se debe interpretar el estado geométrico como una implementación completa de escalada.


## Verificación del remapeo direccional

La tabla de controles de las pruebas debe seguir las cuatro funciones `press*Btn()` de `Sophia.as`, no confundir el botón físico con el eje tangencial. En ambas paredes, `up` se convierte en el botón local izquierdo y `down` en el derecho; los botones físicos `left` y `right` se convierten en controles locales verticales. Por tanto, `up` produce dirección tangencial `-1` en las dos paredes. La geometría heredada conserva orientación `floor`, pero el soporte permanece `none` mientras la entidad todavía no está apoyada (`onGround`/`onPlatform` falsos); no se debe simular un contacto con el suelo solo por tener orientación predeterminada.
