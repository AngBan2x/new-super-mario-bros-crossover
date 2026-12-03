# Sophia: geometría y controles

## Modelo introducido

La entidad mantiene estado propio para orientación (`floor`, `left-wall`, `ceiling`, `right-wall`), eje tangencial (`sophiaVertical`), superficie de soporte, inversión visual (`sophiaReverseScaleX`) y escala base (`sophiaScaleX`). Los campos son opcionales para mantener compatibilidad con entidades anteriores; la lectura de geometría aplica valores por defecto de suelo.

`mapSophiaDirectionalInput` reproduce el remapeo direccional de `Sophia.as` según ROT_WALL_BOT/LEFT/TOP/RIGHT. Devuelve también el eje y la dirección tangencial calculada. `setSophiaGeometry` mantiene sincronizados los campos al completar una futura transición.

## Alcance de esta etapa

Este commit establece el modelo geométrico y sus pruebas unitarias. No activa todavía el desplazamiento vertical en paredes ni cambia gravedad, hitboxes, colisiones o renderizado. Esos cambios deben entrar juntos en la siguiente etapa para evitar que Sophia atraviese tiles o se quede suspendida por usar gravedad del eje incorrecto.

## Referencia original

`src/com/smbc/characters/Sophia.as`: `ROT_WALL_BOT`, `ROT_WALL_LEFT`, `ROT_WALL_TOP`, `ROT_WALL_RIGHT`, `pressUpBtn`, `pressDwnBtn`, `pressLftBtn`, `pressRhtBtn`, `movePlayer`, `attachToWall` y `detachFromWall`.
