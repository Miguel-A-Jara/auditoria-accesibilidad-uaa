# 0029. Las credenciales y el curso vienen de una configuración local validada, y ningún mensaje los muestra

- **Estado:** aceptada. El [ADR 0030](0030-zonas-y-valores-de-la-sesion.md) exige `UAA_CURSO_ID` siempre que haya flujos con sesión
- **Fecha:** 2026-12-26
- **Origen:** decisión 5 del autor para T-08.

## Contexto

Para entrar a los portales hacen falta un usuario y una contraseña, los mismos en los tres. T4-03 y T5-02 necesitan además el identificador de un curso del autor. Ninguno puede estar en el repositorio, que es público, ni aparecer en la consola.

Un mensaje de error puede mostrarlos sin que el código lo pida. Se comprobó con Playwright 1.66.1: si `fill` falla, su mensaje incluye el texto que intentaba escribir. Un error de navegación incluye la dirección completa, con el identificador del curso.

## Decisión

- Hay tres variables: `UAA_USUARIO`, `UAA_CONTRASENA` y `UAA_CURSO_ID`. Se leen del archivo `.env` y del entorno, que tiene prioridad si no está vacío.
- `.env.example` nombra las tres, sin valores, y se sube al repositorio. Es la única excepción a `.env*` en `.gitignore` y en el gancho (ADR 0004). Una prueba falla si le falta una variable o si tiene un valor. El gancho rechaza el commit si alguna variable tiene algo distinto de vacío o de comillas vacías, incluso un comentario en la misma línea. Revisa lo preparado para el commit y nombra la variable sin mostrar el valor.
- Se validan con zod 4.6.7, fijada de forma exacta. Los mensajes nombran la variable y el problema, no el valor.
- Solo se exigen las que usan los flujos elegidos. T1 y T2 no necesitan ninguna.
- Si falta alguna y la terminal es interactiva, se piden todas antes de empezar, con la contraseña oculta. Lo escrito se muestra solo mientras hay una pregunta que no es secreta. Si se pegan varias líneas juntas, vale la primera y el resto se descarta sin mostrarse. Si no lo es, la ejecución termina con error sin esperar.
- Los valores viven solo en memoria. Los del archivo no se copian a `process.env`, que heredaría el navegador.
- Los flujos escriben `{curso}` en la dirección. El valor se pone justo antes de navegar, así que lo que se registra y se muestra conserva el marcador. Otro marcador es un error.
- Los mensajes se protegen dos veces: si falla al completar un campo, la herramienta descarta el error de Playwright y escribe uno propio; y antes de mostrar cualquier error de la ejecución, reemplaza cada valor por el nombre de su variable, también si está codificado en una dirección.
- Con credenciales cargadas, de un error de Playwright se muestra solo la primera línea y qué se esperaba. El resto copia fragmentos de la página, que con sesión pueden tener datos del estudiante.

## Consecuencias

- La validación comprueba la forma, no que las credenciales sirvan. Eso se sabe al entrar.
- Un usuario muy corto puede hacer que un mensaje de error se lea raro, porque se reemplaza dondequiera que aparezca.
- Esta decisión cubre la consola. La salida cruda de axe-core y la página guardada pueden contener el identificador del curso y datos del estudiante hasta que se implemente el ADR 0024. Mientras tanto, no hay flujos con sesión declarados.
