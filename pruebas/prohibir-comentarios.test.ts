import type { Context } from 'vite-plus/lint/plugins';
import { describe, expect, it } from 'vite-plus/test';
import { prohibirComentarios } from '../lint/prohibir-comentarios.ts';

type Comentario = { type: 'Line' | 'Block' | 'Shebang'; value: string };

function revisar(
  ruta: string,
  comentarios: Comentario[],
  lineaBase: Record<string, string[]> = {},
) {
  const reportes: { messageId?: string }[] = [];
  const contexto = {
    cwd: '/proyecto',
    filename: `/proyecto/${ruta}`,
    options: [{ lineaBase }],
    sourceCode: {
      getAllComments: () =>
        comentarios.map((comentario) => ({
          ...comentario,
          loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
        })),
    },
    report: (reporte: { messageId?: string }) => reportes.push(reporte),
  };
  const visitante = prohibirComentarios.create?.(contexto as unknown as Context);
  visitante?.['Program:exit']?.({} as never);
  return reportes.map((reporte) => reporte.messageId);
}

describe('prohibir-comentarios', () => {
  it('reporta un comentario que no está en la línea base', () => {
    expect(revisar('src/a.ts', [{ type: 'Line', value: ' una nota' }])).toEqual(['prohibido']);
  });

  it('acepta un comentario que la línea base permite en su archivo', () => {
    expect(
      revisar('src/a.ts', [{ type: 'Block', value: '* una nota ' }], {
        'src/a.ts': ['* una nota'],
      }),
    ).toEqual([]);
  });

  it('no acepta la línea base de otro archivo', () => {
    expect(
      revisar('src/b.ts', [{ type: 'Line', value: ' una nota' }], { 'src/a.ts': ['una nota'] }),
    ).toEqual(['prohibido']);
  });

  it('exige quitar de la línea base los comentarios que ya no existen', () => {
    expect(revisar('src/a.ts', [], { 'src/a.ts': ['una nota ya borrada'] })).toEqual(['obsoleto']);
  });

  it('cuenta cada copia de un comentario por separado', () => {
    expect(
      revisar(
        'src/a.ts',
        [
          { type: 'Line', value: ' repetida' },
          { type: 'Line', value: ' repetida' },
        ],
        { 'src/a.ts': ['repetida'] },
      ),
    ).toEqual(['prohibido']);
  });

  it('deja pasar las directivas de las herramientas y el shebang', () => {
    expect(
      revisar('src/a.ts', [
        { type: 'Line', value: ' oxlint-disable-next-line' },
        { type: 'Line', value: ' @ts-expect-error' },
        { type: 'Shebang', value: '/usr/bin/env node' },
      ]),
    ).toEqual([]);
  });
});
