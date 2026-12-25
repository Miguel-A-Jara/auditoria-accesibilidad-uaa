# 0006. El recorrido es un generador con pausa entre pasos

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `recorrerFlujo` (`src/recorrido.ts`).

## Contexto

Todos los pasos de un flujo comparten una sola página. El estado de un paso debe auditarse antes de que el paso siguiente cambie la página. Además, el portal no debe recibir peticiones seguidas (sección 8 de la definición).

## Decisión

`recorrerFlujo` es un generador asíncrono. Entrega cada paso una vez ejecutado y se detiene hasta que quien lo consume pide el siguiente. Antes de cada paso, salvo el primero, espera la pausa configurada: 2000 ms por defecto, cambiable con `--pausa`.

## Consecuencias

- Quien consume el generador debe terminar de auditar y guardar un estado antes de pedir el siguiente. `auditar` lo hace así.
- Un paso con `ultimoPermitido` corta el generador (ADR 0010).
- La pausa es un requisito de la herramienta, no una optimización. AGENTS.md prohíbe reducirla para los portales.
