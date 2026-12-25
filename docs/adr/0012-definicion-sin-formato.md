# 0012. No reformatear la definición de la herramienta

- **Estado:** aceptada
- **Fecha:** 2026-12-25
- **Origen:** comentario sobre `fmt.ignorePatterns` en `vite.config.ts`.

## Contexto

`docs/definicion-herramienta.md` es una copia fiel del documento de decisiones del autor. AGENTS.md prohíbe editarla sin que el autor lo pida. Un formateador la cambiaría sin que nadie lo pida.

## Decisión

`fmt.ignorePatterns` excluye `docs/**`.

## Consecuencias

- Los documentos de `docs/`, incluidos los ADR de `docs/adr/`, no pasan por el formateador. Sus cambios se revisan a mano.
- Si algún documento de `docs/` debe formatearse, hay que sacarlo de la exclusión.
