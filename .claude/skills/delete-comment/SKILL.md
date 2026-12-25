---
name: delete-comment
description: Limpia comentarios del código de este repositorio. Clasifica cada comentario como tautología, excusa, obsoleto o registro de decisión; lo borra, abre un issue o lo pasa a un ADR en docs/adr/; y reduce la línea base del trinquete. Úsala cuando el usuario escriba /delete-comment o pida quitar comentarios de un archivo, una carpeta o el repositorio.
disable-model-invocation: true
---

# /delete-comment

Quita los comentarios de un alcance (un archivo, una carpeta o todo el repositorio). Cada comentario recibe una categoría y una acción. El código queda igual: solo cambian los comentarios.

## Antes de empezar

1. Lee `AGENTS.md` y `docs/definicion-herramienta.md`. Las decisiones de la definición están cerradas: no la edites.
2. Si el usuario no dio el alcance, pregúntalo antes de cambiar nada.
3. Localiza los comentarios de JS y TS con `pnpm exec vp lint`: la regla `proyecto/prohibir-comentarios` reporta cada uno con su ubicación. La regla no mira `.gitignore`, `.yaml` ni los ganchos de shell. Para esos, busca con `git grep -nE '^\s*#'` y revisa el archivo a mano.

## Categorías

- **Tautología.** Repite lo que ya se ve: el nombre, el tipo, la firma, el valor o la especificación de `docs/definicion-herramienta.md`. Las funciones de un «no implementado» tienen su descripción en la definición, así que su comentario también es tautología. **Acción:** borrar.
- **Excusa.** Justifica un atajo que se propaga: una espera imprecisa, un ajuste que solo sirve a un caso que el proyecto no tiene, un parche. **Acción:** borrar el comentario y abrir un issue (ver «Acciones»). No arregles el atajo en este paso.
- **Obsoleto.** Se refiere a tareas, estados o código que ya no son ciertos, o que dejarán de serlo cuando se cumpla una tarea. Por ejemplo, «provisional hasta que T-01 confirme». **Acción:** borrar.
- **Registro de decisión.** Documenta una decisión importante y no obvia: un canal, un formato guardado, una restricción de privacidad, una unidad de conteo. **Acción:** crear un ADR y borrar el comentario.

Si dudas entre tautología y decisión, pasa el comentario a ADR. Es más barato registrar una decisión de más que perder una que el código no muestra.

## Acciones

### Borrar

Borra todas las líneas del comentario. Si es un bloque, borra el bloque completo. No cambies el código que lo rodea.

### Abrir un issue (excusas)

1. Escribe el cuerpo en un archivo dentro de la carpeta de trabajo, no en el repositorio. Debe decir: dónde está el atajo (archivo y función), qué hace, por qué es un parche, y qué lo arreglaría.
2. Ábrelo con `gh issue create --repo <dueño>/<repo> --title "<área>: <problema>" --body-file <archivo>`. El repositorio es el de `origin`.
3. El cuerpo no lleva secretos, datos de los portales ni datos personales.

### Crear un ADR (decisiones)

1. Toma el siguiente número a partir de la tabla de `docs/adr/README.md`.
2. Crea `docs/adr/NNNN-<slug-sin-tildes>.md` con este formato:

   ```md
   # NNNN. <Decisión en forma de título>

   - **Estado:** aceptada
   - **Fecha:** <AAAA-MM-DD>
   - **Origen:** <archivo y función donde estaba el comentario>

   ## Contexto

   ## Decisión

   ## Consecuencias
   ```

3. Escribe en español normal, con tildes. El formateador ignora `docs/`, así que revisa el texto a mano.
4. Añade la fila a la tabla de `docs/adr/README.md`.

### Quitar de la línea base

Si el comentario aparece en `lineaBase` de `vite.config.ts`, quítalo de ahí. La línea base solo puede achicarse: nunca agregues entradas.

## Verificación

- `pnpm exec vp lint` no reporta la regla `proyecto/prohibir-comentarios`, ni en la línea base ni fuera de ella.
- `pnpm comprobar` y `pnpm probar` pasan.
- `git diff` solo muestra líneas de comentario borradas, líneas nuevas en `docs/adr/` o en la tabla, y cambios en la línea base. Si aparece otra cosa, revísala antes de seguir.

## Commits

Usa Conventional Commits en español, según `AGENTS.md`. Un cambio lógico por commit: por ejemplo, un commit con los ADR (`docs(adr): ...`) y otro con los comentarios borrados (`refactor: ...`). Revisa `git diff --cached` antes de cada commit, no uses `--no-verify` y no agregues líneas de atribución.

## Qué no hacer

- No edites `docs/definicion-herramienta.md`.
- No cambies código al quitar comentarios.
- No conviertas en ADR algo que no sea una decisión. Eso solo mueve la tautología a otro archivo.
- No agregues comentarios nuevos. Si una nota hace falta, va al nombre, al tipo, a un ADR o a un issue.
- No abras issues por preferencias de estilo: solo por atajos que se propagan.
