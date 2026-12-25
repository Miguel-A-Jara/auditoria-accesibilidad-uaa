# 0011. Sustituir Vite por el núcleo de Vite+

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `overrides` en `pnpm-workspace.yaml`.

## Contexto

Vite+ (`vp`) trae su propia versión de Vite, distribuida como `@voidzero-dev/vite-plus-core`. Sin una sustitución, otros paquetes pueden instalar una versión de Vite distinta de la que usa Vite+.

## Decisión

`pnpm-workspace.yaml` sustituye `vite@*` por `npm:@voidzero-dev/vite-plus-core@8.4.5000`. Esa es la versión que `vp toolchain vite-plus-core` indica para la `vite-plus` 1.12.0 instalada. La documentación de `vite-plus` (`docs/guide/local-cli.md`) recomienda esta sustitución.

## Consecuencias

- Al actualizar `vite-plus` hay que actualizar también la sustitución, con la versión que indique `vp toolchain`.
- La misma documentación recomienda fijar `vitest` a la versión incluida en Vite+. Este proyecto todavía no lo hace.
