# 0021. Auditar con el tema de color claro

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión 6 del autor para T-05.

## Contexto

Un sitio puede cambiar sus colores según el tema que informa el navegador. Eso cambia el contraste y, con él, las violaciones. Playwright usa el tema claro por defecto, pero ese valor no quedaba escrito ni registrado.

## Decisión

El contexto del navegador se crea con `colorScheme: 'light'` de forma explícita. Cada ejecución registra `temaColor: 'claro'` en `entorno`. No hay una opción para cambiarlo.

## Consecuencias

- El resultado no depende del valor por defecto de Playwright ni del tema del equipo.
- Los resultados no describen los portales en tema oscuro.
- `temaColor` es obligatorio en `Ejecucion`. Las ejecuciones anteriores no lo tienen, aunque también usaron el tema claro.
