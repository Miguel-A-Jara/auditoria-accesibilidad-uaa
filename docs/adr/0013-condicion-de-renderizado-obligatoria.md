# 0013. Cada paso declara el selector que prueba su renderizado

- **Estado:** aceptada. El [ADR 0015](0015-selector-obligatorio-en-el-tipo.md) lleva la regla al tipo `Paso` y a la definición. El [ADR 0023](0023-espera-adicional-del-sitio-institucional.md) explica la espera adicional de T1 y T2. El [ADR 0034](0034-espera-cualquier-elemento-visible.md) reemplaza la espera por el primer elemento que coincide
- **Fecha:** 2026-12-25
- **Origen:** [issue #1](https://github.com/Miguel-A-Jara/auditoria-accesibilidad-uaa/issues/1), sobre la espera de `ejecutarPaso` (`src/recorrido.ts`).

## Contexto

`ejecutarPaso` daba por renderizado un estado cuando `body` era visible. Un marcador de carga o un esqueleto de la página también cumplen esa condición, así que un estado podía auditarse antes de tener su contenido real.

La sección 6 de la definición admite dos condiciones en `esperar`, `selector` y `milisegundos`, y las deja opcionales. Una espera fija no comprueba nada: si el portal tarda más, se audita el estado incompleto.

## Decisión

Todo paso debe declarar `esperar.selector`. `validarFlujo` lo comprueba al cargar el flujo, antes de abrir el navegador, y rechaza el flujo si falta en algún paso. `ejecutarPaso` también lo exige y espera a que el primer elemento que coincide sea visible. La espera por `body` se retira.

`esperar.milisegundos` queda como espera adicional, posterior al selector. No lo reemplaza.

T1-01 usa `main .home-news-card`, la primera tarjeta de «Últimas Noticias». Es contenido que publica el sitio, no parte de su estructura fija. El selector se tomó del HTML guardado en las ejecuciones del 2026-12-25.

## Consecuencias

- La herramienta es más estricta que el tipo `Paso`, donde `esperar` sigue siendo opcional como en la definición. El compilador no detecta la falta; la detectan `pnpm probar`, que valida todos los flujos de `flujos/`, y la carga del flujo.
- Si el selector no aparece, Playwright agota el tiempo de espera y la ejecución termina con error y sin fecha de cierre (ADR 0002). Pasa, por ejemplo, si la portada no tiene noticias o si el sitio cambia sus clases.
- La herramienta no sabe si el selector apunta al contenido real o a un marcador de carga. Elegirlo bien depende de quien declara el flujo.
