# 0035. Los pasos con sesión de la UAApp web esperan a que la pantalla esté lista

- **Estado:** aceptada
- **Fecha:** 2026-12-26
- **Origen:** pull request D de T-08. El autor aprobó el cambio después de ver el informe de las ejecuciones `2026-12-26T16-03-55-836Z` y `2026-12-26T16-04-32-966Z`.

## Contexto

Los selectores de la sección 6.2 de T-01 prueban que el contenido existe, no que la pantalla terminó de abrirse. En esas ejecuciones pasaron dos cosas:

- **Aviso de carga.** Mientras muestra «Cargando» (`ion-loading`), la aplicación pone `aria-hidden="true"` en el contenedor de las pantallas. axe-core no audita lo que está oculto así: T7-02, T7-03, T8-01, T9-01 y T9-02 registraron una o dos violaciones. En T8-02 y T8-03 el aviso todavía se estaba cerrando y sumó una violación.
- **Cambio de pantalla.** Durante la transición hay dos pantallas a la vista. T8-04, T8-05, T10-04 y T10-05 sumaron las violaciones de la pantalla anterior.

Además, tres selectores coincidían con un relleno: una tarjeta vacía en T7-02 y T7-03, y las filas grises de T9-01.

## Decisión

1. Todos los pasos con sesión exigen en `esperar.selector` que no haya un `ion-loading`, que el contenedor no esté oculto y que haya una sola pantalla sin `ion-page-hidden`.
2. T7-02 espera el nombre de un curso; T7-03, el título de una tarjeta; T9-01, una fila que no sea de relleno. Los dos primeros usan los selectores de la sección 7.3 de T-01.

No se agrega ninguna espera fija.

## Consecuencias

- En las 16 páginas guardadas, la condición acepta los cinco pasos bien capturados y rechaza los otros once.
- La espera adicional que preveía el [ADR 0028](0028-sesion-por-portal-sin-guardarla.md) para el inicio de la UAApp web no se declara: T7-01 se abre justo después de iniciar sesión, y los demás pasos esperan contenido de su propia pantalla.
- T9-02 está vacía y solo tiene el encabezado. Si el aviso de carga apareciera después que el encabezado, el paso podría auditarse antes de tiempo. Hay que revisarlo en cada ejecución.
- Si un período no tiene cursos o movimientos, T7-02, T7-03 y T9-01 fallan en lugar de auditar una pantalla vacía.
