import { relative } from 'node:path';
import { definePlugin, defineRule } from 'vite-plus/lint/plugins';

type Opciones = { lineaBase?: Record<string, string[]> };

const DIRECTIVA = /^\s*(oxlint-|eslint-|@ts-)/;

export const prohibirComentarios = defineRule({
  meta: {
    type: 'problem',
    schema: [
      {
        type: 'object',
        properties: {
          lineaBase: {
            type: 'object',
            additionalProperties: { type: 'array', items: { type: 'string' } },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      prohibido:
        'No se permiten comentarios. Mueve su información al nombre, al tipo o a un ADR en docs/adr/.',
      obsoleto:
        'La línea base de vite.config.ts cita comentarios que ya no están en este archivo. Quítalos de lineaBase.',
    },
  },
  create(context) {
    const opciones = (context.options[0] ?? {}) as Opciones;
    const ruta = relative(context.cwd, context.filename).replaceAll('\\', '/');
    const heredados = (opciones.lineaBase?.[ruta] ?? []).map((texto) => texto.trim());

    return {
      'Program:exit'(programa) {
        for (const comentario of context.sourceCode.getAllComments()) {
          if (comentario.type === 'Shebang' || DIRECTIVA.test(comentario.value)) continue;
          const indice = heredados.indexOf(comentario.value.trim());
          if (indice >= 0) heredados.splice(indice, 1);
          else context.report({ loc: comentario.loc, messageId: 'prohibido' });
        }
        if (heredados.length > 0) context.report({ node: programa, messageId: 'obsoleto' });
      },
    };
  },
});

export default definePlugin({
  meta: { name: 'proyecto' },
  rules: { 'prohibir-comentarios': prohibirComentarios },
});
