# 0005. Un paso con respuesta HTTP de error no se audita

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre la comprobación de la respuesta en `ejecutarPaso` (`src/recorrido.ts`).

## Contexto

Un paso puede llegar a una página de error (por ejemplo, 404 o 500). Esa página no es el estado que describe el flujo. Auditarla o guardarla como si lo fuera registraría resultados falsos sobre el estado real.

## Decisión

`ejecutarPaso` lanza un error cuando la respuesta de navegación no es exitosa (`respuesta.ok()` es falso). El error llega a `auditar`, que no audita ni guarda ese estado.

## Consecuencias

- La ejecución termina con error y sin fecha de cierre (ADR 0002). Hay que repetirla.
- Si Playwright no devuelve respuesta para la navegación (`null`), la comprobación se omite.
