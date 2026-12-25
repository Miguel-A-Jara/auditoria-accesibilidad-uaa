import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Page } from 'playwright';
import { describe, expect, it } from 'vite-plus/test';
import { ejecutarPaso, recorrerFlujo, validarFlujo } from '../src/recorrido.ts';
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

function crearPasoConClic(id: string, controlesProhibidos?: string[]): Paso {
  return {
    ...crearPaso(id, { selector: '#ventana' }),
    accion: { tipo: 'clic', rol: 'link', nombre: 'Inscríbete ahora' },
    ...(controlesProhibidos && { controlesProhibidos }),
  };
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

function crearPagina(
  esperarElemento: () => Promise<void> = async () => {},
  hacerClic: () => Promise<void> = async () => {},
) {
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
    getByRole: (rol: string, { name, exact }: { name: string; exact: boolean }) => ({
      click: async () => {
        llamadas.push(`clic ${rol} «${name}»${exact ? ' exacto' : ''}`);
        await hacerClic();
      },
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

describe('validarFlujo con controles prohibidos', () => {
  it('acepta un clic en un control que no está en la lista', () => {
    expect(() =>
      validarFlujo(crearFlujo(crearPasoConClic('P1-01', ['Solicitar más información']))),
    ).not.toThrow();
  });

  it('rechaza un clic en un control prohibido por el mismo paso', () => {
    expect(() =>
      validarFlujo(crearFlujo(crearPasoConClic('P1-01', [' inscríbete  AHORA ']))),
    ).toThrow('«Inscríbete ahora» está prohibido');
  });

  it('rechaza un clic en un control prohibido por el paso anterior', () => {
    const anterior = {
      ...crearPaso('P1-01', { selector: 'h1' }),
      controlesProhibidos: ['Inscríbete ahora'],
    };
    expect(() => validarFlujo(crearFlujo(anterior, crearPasoConClic('P1-02')))).toThrow(
      'está prohibido',
    );
  });

  it('rechaza un carrusel que avanza con un control prohibido', () => {
    const paso: Paso = {
      ...crearPaso('P1-01', { selector: 'h1' }),
      controlesProhibidos: ['Next'],
      componentes: [
        {
          tipo: 'carrusel',
          prefijo: 'C',
          zona: '#carrusel',
          diapositiva: '.diapositiva',
          avanzar: { rol: 'button', nombre: 'Next' },
        },
      ],
    };
    expect(() => validarFlujo(crearFlujo(paso))).toThrow('«Next» está prohibido');
  });

  it('rechaza dos componentes con el mismo prefijo en un paso', () => {
    const paso: Paso = {
      ...crearPaso('P1-01', { selector: 'h1' }),
      componentes: [
        { tipo: 'afiche', prefijo: 'N', zona: '.a' },
        { tipo: 'afiche', prefijo: 'N', zona: '.b' },
      ],
    };
    expect(() => validarFlujo(crearFlujo(paso))).toThrow('repite un prefijo');
  });
});

describe('recorrerFlujo', () => {
  it('no ejecuta pasos después del último permitido', async () => {
    const { pagina, llamadas } = crearPagina();
    const flujo = crearFlujo(
      { ...crearPasoConClic('P1-01'), ultimoPermitido: true },
      crearPaso('P1-02', { selector: 'h2' }),
    );
    const entregados: string[] = [];
    for await (const paso of recorrerFlujo(pagina, flujo, 0)) entregados.push(paso.id);
    expect(entregados).toEqual(['P1-01']);
    expect(llamadas).not.toContain('navegar http://localhost/');
  });
});

describe('ejecutarPaso', () => {
  it('hace clic por rol y nombre exacto y después espera el selector', async () => {
    const { pagina, llamadas } = crearPagina();
    await ejecutarPaso(pagina, crearPasoConClic('P1-01', ['Solicitar más información']));
    expect(llamadas).toEqual(['clic link «Inscríbete ahora» exacto', 'esperar #ventana visible']);
  });

  it('se niega a accionar un control prohibido', async () => {
    const { pagina, llamadas } = crearPagina();
    await expect(
      ejecutarPaso(pagina, crearPasoConClic('P1-01', ['Inscríbete ahora'])),
    ).rejects.toThrow('está prohibido');
    expect(llamadas).toEqual([]);
  });

  it.each([
    ['el clic falla', undefined, () => Promise.reject(new Error('fallo'))],
    ['el estado no aparece', () => Promise.reject(new Error('fallo')), undefined],
  ])('no repite el clic si %s', async (_caso, esperarElemento, hacerClic) => {
    const { pagina, llamadas } = crearPagina(esperarElemento, hacerClic);
    await expect(ejecutarPaso(pagina, crearPasoConClic('P1-01'))).rejects.toThrow('fallo');
    expect(llamadas.filter((llamada) => llamada.startsWith('clic'))).toHaveLength(1);
  });

  it('espera sin interactuar cuando la acción es «esperar»', async () => {
    const { pagina, llamadas } = crearPagina();
    await ejecutarPaso(pagina, {
      ...crearPaso('P1-01', { selector: '#contenido' }),
      accion: { tipo: 'esperar', selector: '#aviso' },
    });
    expect(llamadas).toEqual(['esperar #aviso visible', 'esperar #contenido visible']);
  });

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
