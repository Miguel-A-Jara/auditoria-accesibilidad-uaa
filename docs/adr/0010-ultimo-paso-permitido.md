# 0010. Los flujos terminan en el paso marcado como último permitido

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre el campo `ultimoPermitido` del tipo `Paso` (`src/tipos.ts`).

## Contexto

AGENTS.md prohíbe programar acciones que modifiquen datos en los portales: inscribir, pagar o enviar solicitudes. Algunos flujos (T8, T10 y T11, según la sección 6 de la definición) tienen un paso después del cual seguiría una acción de ese tipo.

## Decisión

Un paso con `ultimoPermitido: true` es el último del flujo. `recorrerFlujo` lo entrega y termina, sin ejecutar los pasos que siguen.

## Consecuencias

- Los pasos declarados después de uno con `ultimoPermitido` se ignoran sin aviso. Hay que revisarlo al declarar cada flujo.
- La marca protege el portal, pero la herramienta no verifica que esté en el paso correcto. Esa verificación depende de quien declara el flujo.
