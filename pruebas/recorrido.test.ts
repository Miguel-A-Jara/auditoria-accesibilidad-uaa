import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'playwright';
import { describe, expect, it } from 'vite-plus/test';
import { ejecutarPaso, validarFlujo } from '../src/recorrido.ts';
import type { Flujo, Paso } from '../src/tipos.ts';

const CARPETA_FLUJOS = resolve(import.meta.dirname, '../flujos');

function crearPaso(id: string, esperar?: Partial<Paso['esperar']>): Paso {
  return {
    id,
    descripcion: 'Estado de prueba',
    accion: { tipo: 'navegar', direccion: 'http://localhost/' },
    ...(esperar && { esperar }),
  } as Paso;
}

function crearFlujo(...pasos: Paso[]): Flujo {
  return {
    codigo: 'P1',
    portal: 'sitio-institucional',
    nombre: 'Flujo de prueba',
    requiereSesion: false,
    pasos,
  };
}

function crearPagina(esperarElemento: () => Promise<void> = async () => {}) {
  const llamadas: string[] = [];
  const pagina = {
    goto: async (direccion: string) => {
      llamadas.push(`navegar ${direccion}`);
      return { ok: () => true, status: () => 200 };
    },
    locator: (selector: string) => ({
      first: () => ({
        waitFor: async ({ state }: { state: string }) => {
          llamadas.push(`esperar ${selector} ${state}`);
          await esperarElemento();
        },
      }),
    }),
  } as unknown as Page;
  return { pagina, llamadas };
}

describe('validarFlujo', () => {
  it('acepta un flujo cuyos pasos declaran un selector', () => {
    expect(() =>
      validarFlujo(
        crearFlujo(
          crearPaso('P1-01', { selector: 'h1' }),
          crearPaso('P1-02', { selector: 'h2', milisegundos: 100 }),
        ),
      ),
    ).not.toThrow();
  });

  it.each([
    ['no declara ninguna condición', undefined],
    ['declara una condición vacía', {}],
    ['declara un selector en blanco', { selector: '  ' }],
    ['solo declara milisegundos', { milisegundos: 500 }],
  ])('rechaza el flujo si un paso %s', (_caso, esperar) => {
    expect(() =>
      validarFlujo(crearFlujo(crearPaso('P1-01', { selector: 'h1' }), crearPaso('P1-02', esperar))),
    ).toThrow('P1-02');
  });
});

describe('ejecutarPaso', () => {
  it('espera el selector declarado después de navegar', async () => {
    const { pagina, llamadas } = crearPagina();
    await ejecutarPaso(pagina, crearPaso('P1-01', { selector: '#contenido' }));
    expect(llamadas).toEqual(['navegar http://localhost/', 'esperar #contenido visible']);
  });

  it('falla si el selector no llega a ser visible', async () => {
    const { pagina } = crearPagina(() => Promise.reject(new Error('tiempo agotado')));
    await expect(
      ejecutarPaso(pagina, crearPaso('P1-01', { selector: '#contenido' })),
    ).rejects.toThrow('tiempo agotado');
  });

  it('no navega si el paso no declara un selector', async () => {
    const { pagina, llamadas } = crearPagina();
    await expect(ejecutarPaso(pagina, crearPaso('P1-01'))).rejects.toThrow('esperar.selector');
    expect(llamadas).toEqual([]);
  });
});

describe('flujos declarados', async () => {
  const archivos = (await readdir(CARPETA_FLUJOS)).filter((nombre) => nombre.endsWith('.ts'));

  it.each(archivos)('todos los pasos de %s declaran su condición', async (archivo) => {
    const { flujos } = (await import(pathToFileURL(resolve(CARPETA_FLUJOS, archivo)).href)) as {
      flujos: Flujo[];
    };
    for (const flujo of flujos) expect(() => validarFlujo(flujo)).not.toThrow();
  });
});
