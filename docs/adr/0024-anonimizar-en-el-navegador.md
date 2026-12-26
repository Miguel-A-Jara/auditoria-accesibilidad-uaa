# 0024. La anonimización se hace en el navegador, antes de auditar y de capturar

- **Estado:** aceptada. La implementa el [ADR 0030](0030-zonas-y-valores-de-la-sesion.md), que también resuelve la dirección completa
- **Fecha:** 2026-12-25
- **Origen:** decisión del autor para T-08. Resuelve lo que el ADR 0003 dejó pendiente sobre `axe-crudo.json`.

## Contexto

Los portales con inicio de sesión muestran datos personales. axe-core copia fragmentos del HTML en su salida, así que esos datos también llegan a `axe-crudo.json`, que se guarda sin transformar. El ADR 0003 dejó sin decidir cómo anonimizar ese archivo sin reescribirlo.

## Decisión

Los datos personales se reemplazan en el contenido de la página, dentro del navegador, antes de auditar y de capturar. El orden de cada estado será: renderizar, anonimizar, guardar el HTML, auditar y tomar la imagen.

La salida cruda de axe-core, la página guardada y la imagen salen ya anonimizadas. Ningún archivo se transforma después.

## Consecuencias

- `axe-crudo.json` cumple a la vez dos reglas: se guarda sin transformar y no contiene los datos reemplazados.
- axe-core audita la página anonimizada, no la original. El reemplazo debe conservar los elementos y los atributos de accesibilidad, y cambiar solo sus valores; si no, altera el resultado.
- **No cubre la dirección completa.** axe-core guarda en `url` la dirección de la página, con consulta y fragmento, y no la toma del contenido. Si un portal pone datos del estudiante en la dirección, quedan en `axe-crudo.json`. Hay que comprobarlo en cada portal durante T-08 y, si ocurre, decidirlo antes de publicar en T-24.
- Solo queda anonimizado lo que el reemplazo reconoce. T-08 tiene que definir qué datos busca, en qué textos y atributos, y verificar el resultado.
- La definición (sección 4) describe `anonimizarCaptura` como un reemplazo en el HTML y un enmascarado en la imagen. Con esta decisión, el enmascarado aparte deja de hacer falta. Esa descripción no se cambia aquí: queda para T-08.
