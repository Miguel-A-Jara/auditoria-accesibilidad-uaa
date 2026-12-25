# 0015. El tipo `Paso` y la definición exigen `esperar.selector`

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** decisión del autor, como paso previo a T-05. Complementa el ADR 0013.

## Contexto

El ADR 0013 hizo obligatorio `esperar.selector` en el comportamiento de la herramienta, pero dejó `esperar` y `selector` opcionales en el tipo `Paso`, porque la sección 6 de la definición los declaraba así. El compilador no detectaba un paso sin su condición, y la definición, que el libro cita, describía una regla distinta de la real.

## Decisión

La sección 6 de la definición y el tipo `Paso` declaran `esperar: { selector: string; milisegundos?: number }`. `milisegundos` sigue siendo opcional.

La comprobación de `validarFlujo` y de `ejecutarPaso` se mantiene: el tipo no detecta un selector en blanco, y Node ejecuta TypeScript sin comprobar los tipos.

## Consecuencias

- `pnpm comprobar` rechaza un paso sin `esperar.selector`.
- La primera consecuencia del ADR 0013 («La herramienta es más estricta que el tipo `Paso`») deja de valer. El resto de ese registro sigue vigente.
- No cambia el esquema de los datos guardados.
