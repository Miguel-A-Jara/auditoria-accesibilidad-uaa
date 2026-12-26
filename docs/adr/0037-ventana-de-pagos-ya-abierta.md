# 0037. T11-03 espera a que la ventana termine de abrirse

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** pull request D de T-08. El autor aprobó el cambio después de ver el informe de la ejecución `2026-12-26T16-16-52-084Z`.

## Contexto

La ventana de T11-03 se abre con una transición de opacidad. Playwright considera visible un elemento semitransparente, así que el selector se cumplía al empezar. axe-core midió los colores mezclados con el fondo: el título, que es blanco, se registró como `#e89091`, y el paso sumó cinco violaciones de `color-contrast`. Es el mismo problema que tuvo T1-04 (ADR 0023).

El portal usa Ionic. En las versiones 5.0.7, 5.3.5 y 5.9.4, la apertura en modo `md` pone `pointer-events: none` en el estilo de `ion-backdrop` y lo quita al terminar. La página guardada de esa ejecución lo tiene puesto.

## Decisión

`esperar.selector` de T11-03 exige que `ion-backdrop` no tenga `pointer-events` en su estilo. No se agrega una espera fija.

## Consecuencias

- En páginas locales con esas tres versiones de Ionic, auditar con el selector anterior dio una violación de contraste falsa en 12 de 12 intentos, y ninguna en 12 con el nuevo.
- La versión de Ionic del portal no se conoce. Si una futura no quitara ese estilo, el paso agotaría la espera y fallaría, en lugar de auditar a medias.
- La página de fondo sigue expuesta detrás de la ventana, así que T11-03 repite violaciones de T11-02.
