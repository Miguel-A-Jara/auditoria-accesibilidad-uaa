import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test';
import { ejecutarPaso, recorrerCarrusel, recorrerFlujo, validarFlujo } from '../src/recorrido.ts';
import type { Control, ControlProhibido, Flujo, Paso } from '../src/tipos.ts';

const CARPETA_FLUJOS = resolve(import.meta.dirname, '../flujos');

function crearPaso(id: string, esperar?: Partial<Paso['esperar']>): Paso {
  return {
    id,
    descripcion: 'Estado de prueba',
    accion: { tipo: 'navegar', direccion: 'http://localhost/' },
    ...(esperar && { esperar }),
  } as Paso;
}

function crearPasoConClic(id: string, controlesProhibidos?: ControlProhibido[]): Paso {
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
    evaluateHandle: async () => ({ evaluate: async () => null }),
    goto: async (direccion: string) => {
      llamadas.push(`navegar ${direccion}`);
      return { ok: () => true, status: () => 200 };
    },
    locator: (selector: string) => ({
      elementHandles: async () => [],
      filter: ({ visible }: { visible: boolean }) => ({
        first: () => ({
          waitFor: async () => {
            llamadas.push(`esperar ${selector} ${visible ? 'visible' : 'sin filtrar'}`);
            await esperarElemento();
          },
        }),
      }),
    }),
    getByRole: (rol: string, { name, exact }: { name: string; exact: boolean }) => ({
      waitFor: async () => {},
      elementHandle: async () => ({
        waitForElementState: async () => {},
        click: () => clic(rol, name, exact),
      }),
    }),
  } as unknown as Page;
  const clic = async (rol: string, name: string, exact: boolean) => {
    llamadas.push(`clic ${rol} «${name}»${exact ? ' exacto' : ''}`);
    await hacerClic();
  };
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

describe('validarFlujo con pasos que pueden no tener datos', () => {
  const sinDatos = { selector: '.aviso', motivo: 'sin datos' };
  const segundo = { ...crearPaso('P1-02', { selector: 'main' }), requiereDatosDe: 'P1-01' };

  it('acepta un paso que requiere los datos de uno anterior', () => {
    const primero = crearPaso('P1-01', { selector: 'main', sinDatos });
    expect(() => validarFlujo(crearFlujo(primero, segundo))).not.toThrow();
  });

  it('rechaza un requisito que no puede faltar y un «sinDatos» incompleto', () => {
    const primero = crearPaso('P1-01', { selector: 'main' });
    expect(() => validarFlujo(crearFlujo(primero, segundo))).toThrow('requiere los datos de');
    const vacio = crearPaso('P1-01', { selector: 'main', sinDatos: { ...sinDatos, motivo: ' ' } });
    expect(() => validarFlujo(crearFlujo(vacio))).toThrow('sin motivo');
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

describe('validarFlujo con las tres formas de control', () => {
  const conClic = (control: Control, controlesProhibidos?: ControlProhibido[]) =>
    crearFlujo({
      ...crearPaso('P1-01', { selector: 'h1' }),
      accion: { tipo: 'clic', ...control },
      ...(controlesProhibidos && { controlesProhibidos }),
    });
  const motivo = 'el control no tiene nombre accesible';

  it.each<[string, Control]>([
    ['nombre', { rol: 'radio', nombre: 'Primer parcial' }],
    ['patrón', { rol: 'button', patron: 'Ver Inscripciones \\d+' }],
    ['posición', { selector: 'ion-radio', posicion: 1, motivo }],
    ['última posición', { selector: 'ion-radio', posicion: 'ultimo', motivo }],
  ])('acepta un control señalado por %s', (_forma, control) => {
    expect(() => validarFlujo(conClic(control))).not.toThrow();
  });

  it.each<[string, Control, string]>([
    ['un nombre vacío', { rol: 'button', nombre: ' ' }, '«nombre» vacío'],
    ['un patrón vacío', { rol: 'button', patron: '' }, '«patron» vacío'],
    ['un patrón mal escrito', { rol: 'button', patron: 'Ver (' }, 'no es válido'],
    ['un selector vacío', { selector: '', posicion: 1, motivo }, '«selector» vacío'],
    ['un motivo vacío', { selector: 'a', posicion: 1, motivo: '' }, '«motivo» vacío'],
    ['la posición cero', { selector: 'a', posicion: 0, motivo }, 'posición'],
    ['una posición decimal', { selector: 'a', posicion: 1.5, motivo }, 'posición'],
    ['dos formas a la vez', { rol: 'button', nombre: 'A', patron: 'A' }, 'una sola forma'],
    ['posición con nombre', { rol: 'button', nombre: 'A', posicion: 2, motivo }, 'una sola forma'],
    ['motivo con patrón', { rol: 'button', patron: 'A', motivo }, 'una sola forma'],
    ['rol con selector', { rol: 'link', selector: 'a', posicion: 1, motivo }, 'una sola forma'],
  ])('rechaza %s', (_caso, control, mensaje) => {
    expect(() => validarFlujo(conClic(control))).toThrow(mensaje);
  });

  it.each<[string, ControlProhibido, string]>([
    ['un nombre vacío', '', '«nombre» vacío'],
    ['un patrón mal escrito', { patron: '[' }, 'no es válido'],
    ['un selector vacío', { selector: ' ' }, '«selector» vacío'],
    ['patrón y selector a la vez', { patron: 'A', selector: '#a' }, 'una sola forma'],
  ])('rechaza un prohibido con %s', (_caso, prohibido, mensaje) => {
    expect(() => validarFlujo(conClic({ rol: 'button', nombre: 'Ver' }, [prohibido]))).toThrow(
      mensaje,
    );
  });

  it.each<[string, Control, ControlProhibido]>([
    [
      'un nombre cubierto por un patrón',
      { rol: 'button', nombre: 'Pagar 2' },
      { patron: 'pagar.*' },
    ],
    ['un patrón que cubre un nombre', { rol: 'button', patron: 'Pagar.*' }, 'pagar  todo'],
    ['el mismo patrón', { rol: 'button', patron: 'Pagar.*' }, { patron: 'Pagar.*' }],
    ['el mismo selector', { selector: '#p', posicion: 1, motivo }, { selector: '#p' }],
  ])('rechaza %s prohibido', (_caso, control, prohibido) => {
    expect(() => validarFlujo(conClic(control, [prohibido]))).toThrow('está prohibido');
  });

  it('compara el patrón prohibido con el nombre completo', () => {
    expect(() =>
      validarFlujo(conClic({ rol: 'button', nombre: 'No pagar' }, [{ patron: 'pagar|cobrar' }])),
    ).not.toThrow();
  });

  it('aplica los prohibidos del flujo a todos los pasos', () => {
    const flujo = {
      ...crearFlujo(crearPaso('P1-01', { selector: 'h1' }), crearPasoConClic('P1-02')),
      controlesProhibidos: ['Inscríbete ahora'],
    };
    expect(() => validarFlujo(flujo)).toThrow('está prohibido');
  });

  it('revisa también las acciones sin auditar', () => {
    const paso: Paso = {
      ...crearPaso('P1-01', { selector: 'h1' }),
      accionesSinAuditar: [{ tipo: 'clic', rol: 'button', nombre: 'Confirmar' }],
      controlesProhibidos: ['Confirmar'],
    };
    expect(() => validarFlujo(crearFlujo(paso))).toThrow('«Confirmar» está prohibido');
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
    await ejecutarPaso(pagina, crearPasoConClic('P1-01'));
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

describe('controles en una página real', () => {
  const motivo = 'el control no tiene nombre accesible';
  let navegador: Browser;
  let pagina: Page;

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
  });

  afterAll(async () => {
    await navegador.close();
  });

  beforeEach(async () => {
    const contexto = await navegador.newContext();
    await contexto.route(/^https?:/, (ruta) => ruta.abort());
    pagina = await contexto.newPage();
    pagina.setDefaultTimeout(2000);
  });

  afterEach(async () => {
    await pagina.context().close();
  });

  async function mostrar(html: string): Promise<void> {
    await pagina.setContent(`<main>${html}</main><script>
      window.clics = [];
      addEventListener('click', (evento) => {
        const origen = evento.composedPath().find((nodo) => nodo.dataset?.clic);
        window.clics.push(origen?.dataset.clic ?? 'otro');
      }, true);
    </script>`);
  }

  const clics = () => pagina.evaluate('window.clics');

  function pasoConClic(control: Control, controlesProhibidos: ControlProhibido[] = []): Paso {
    return {
      ...crearPaso('P1-01', { selector: 'main' }),
      accion: { tipo: 'clic', ...control },
      controlesProhibidos,
    };
  }

  const CONTROLES = `
    <button data-clic="ver">Ver Inscripciones 12</button>
    <button data-clic="no ver">No Ver Inscripciones 12 ahora</button>
    <label><input type="radio" data-clic="parcial">Primer parcial</label>
    <button class="mas" data-clic="mas 1">+</button>
    <button class="mas" data-clic="mas 2">+</button>
    <button class="mas" data-clic="mas 3">+</button>`;

  it.each<[string, Control, string]>([
    ['nombre exacto', { rol: 'button', nombre: 'Ver Inscripciones 12' }, 'ver'],
    ['nombre de una opción de radio', { rol: 'radio', nombre: 'Primer parcial' }, 'parcial'],
    ['patrón anclado', { rol: 'button', patron: 'Ver Inscripciones \\d+' }, 'ver'],
    ['posición', { selector: '.mas', posicion: 2, motivo }, 'mas 2'],
    ['última posición', { selector: '.mas', posicion: 'ultimo', motivo }, 'mas 3'],
  ])('acciona una sola vez un control por %s', async (_forma, control, esperado) => {
    await mostrar(CONTROLES);
    await ejecutarPaso(pagina, pasoConClic(control, ['Confirmar']));
    expect(await clics()).toEqual([esperado]);
  });

  it('da por listo el paso si el primer elemento que coincide está oculto y otro es visible', async () => {
    await pagina.setContent('<main hidden><p>Noticia</p></main><main><p>Noticia</p></main>');
    const paso = crearPaso('P1-01', { selector: 'main p' });
    await ejecutarPaso(pagina, { ...paso, accion: { tipo: 'esperar', selector: 'main p' } });
  });

  it('no da por listo el paso si todos los elementos que coinciden están ocultos', async () => {
    await pagina.setContent('<main hidden><p>Noticia</p></main><main hidden><p>Noticia</p></main>');
    pagina.setDefaultTimeout(500);
    const paso = crearPaso('P1-01', { selector: 'main p' });
    await expect(
      ejecutarPaso(pagina, { ...paso, accion: { tipo: 'esperar', selector: 'main p' } }),
    ).rejects.toThrow('Timeout 500ms');
  });

  it('no elige si el patrón coincide con más de un control', async () => {
    await mostrar(CONTROLES);
    await expect(
      ejecutarPaso(pagina, pasoConClic({ rol: 'button', patron: '.*Ver.*' })),
    ).rejects.toThrow('strict mode violation');
    expect(await clics()).toEqual([]);
  });

  it.each<[string, ControlProhibido]>([
    ['por nombre', ' confirmar  SOLICITUD '],
    ['por patrón', { patron: 'confirmar .*' }],
    ['por selector', { selector: '[data-accion=confirmar]' }],
  ])('se detiene si la posición cae sobre un prohibido %s', async (_forma, prohibido) => {
    await mostrar(`<button>Siguiente</button>
      <button data-accion="confirmar">Confirmar <b>solicitud</b></button>`);
    const control = { selector: 'main button', posicion: 'ultimo', motivo } as const;
    await expect(ejecutarPaso(pagina, pasoConClic(control, [prohibido]))).rejects.toThrow(
      '«main button» en la última posición está prohibido',
    );
    expect(await clics()).toEqual([]);
  });

  it('se detiene si un control permitido por nombre está prohibido por selector', async () => {
    await mostrar('<button id="enviar">Siguiente</button>');
    await expect(
      ejecutarPaso(
        pagina,
        pasoConClic({ rol: 'button', nombre: 'Siguiente' }, [{ selector: '#enviar' }]),
      ),
    ).rejects.toThrow('está prohibido');
    expect(await clics()).toEqual([]);
  });

  it.each([
    [
      'está dentro del prohibido',
      '<button>Confirmar <i class="objetivo" aria-hidden="true">✓</i></button>',
    ],
    ['contiene al prohibido', '<div class="objetivo"><button>Confirmar</button></div>'],
    ['no tiene rol, solo texto', '<div class="objetivo">Confirmar</div>'],
    ['toma el nombre de aria-label', '<button class="objetivo" aria-label="Confirmar">✓</button>'],
    ['toma el nombre de title', '<div class="objetivo" title="Confirmar">✓</div>'],
    [
      'toma el nombre de una imagen',
      '<a class="objetivo" href="#"><img alt="Confirmar" width="20" height="20"></a>',
    ],
    ['no es accesible', '<button class="objetivo" aria-hidden="true">Confirmar</button>'],
    [
      'es un componente con el botón en su shadow DOM',
      `<ion-prueba class="objetivo"><template shadowrootmode="open"><button><slot></slot></button>
        </template><b>Confirmar</b></ion-prueba>`,
    ],
    [
      'se muestra dentro de un botón del shadow DOM',
      `<ion-prueba><template shadowrootmode="open"><button aria-label="Confirmar"><slot></slot>
        </button></template><i class="objetivo">✓</i></ion-prueba>`,
    ],
    [
      'es el botón interno, envuelto, de un componente con title',
      `<ion-prueba title="Confirmar"><template shadowrootmode="open"><div><button class="objetivo">Ir
        </button></div></template></ion-prueba>`,
    ],
  ])('reconoce el prohibido si el elemento %s', async (_caso, html) => {
    await mostrar('');
    await pagina.evaluate((contenido) => {
      document.querySelector('main')!.setHTMLUnsafe(contenido);
    }, html);
    await expect(
      ejecutarPaso(
        pagina,
        pasoConClic({ selector: '.objetivo', posicion: 1, motivo }, ['Confirmar']),
      ),
    ).rejects.toThrow('está prohibido');
    expect(await clics()).toEqual([]);
  });

  const OBJETIVO = { selector: '.o', posicion: 1, motivo } as const;

  it.each<[string, string, ControlProhibido]>([
    [
      'un patrón y texto en varias líneas',
      '<div class="o">Cerrar\n   sesión</div>',
      { patron: 'Cerrar sesión' },
    ],
    [
      'un patrón y un espacio duro',
      '<div class="o">Cerrar&nbsp;sesión</div>',
      { patron: 'Cerrar sesión' },
    ],
    ['texto partido por un salto', '<div class="o">Cerrar<br>sesión</div>', 'Cerrar sesión'],
    [
      'texto partido en bloques',
      '<div class="o"><p>Cerrar</p><p>sesión</p></div>',
      'Cerrar sesión',
    ],
    [
      'texto oculto añadido',
      '<div class="o">Confirmar<span hidden>cargando</span></div>',
      'Confirmar',
    ],
    ['una imagen suelta', '<img class="o" alt="Confirmar" width="20" height="20">', 'Confirmar'],
    [
      'una imagen contenida',
      '<div class="o"><img alt="Confirmar" width="20" height="20"></div>',
      'Confirmar',
    ],
    [
      'una etiqueta de otro control',
      '<label class="o" for="r">Todo</label><input type="radio" id="r">',
      { selector: '#r' },
    ],
    [
      'una etiqueta y el nombre del control',
      '<label class="o" for="r">Todo</label><input type="radio" id="r" aria-label="Confirmar">',
      'Confirmar',
    ],
    [
      'una etiqueta dentro del objetivo',
      '<div class="o"><label for="r">Todo</label></div><input type="radio" id="r">',
      { selector: '#r' },
    ],
    [
      'un nombre tomado de aria-labelledby',
      '<p id="n">Confirmar</p><div class="o" aria-labelledby="n">✓</div>',
      'Confirmar',
    ],
    [
      'el title del componente que envuelve un botón sin nombre',
      '<div title="Confirmar"><button class="o">✓</button></div>',
      'Confirmar',
    ],
  ])('reconoce el prohibido con %s', async (_caso, html, prohibido) => {
    await mostrar(html);
    await expect(ejecutarPaso(pagina, pasoConClic(OBJETIVO, [prohibido]))).rejects.toThrow(
      'está prohibido',
    );
    expect(await clics()).toEqual([]);
  });

  it.each([
    ['un contenedor', '<div class="o"><iframe srcdoc="<button>Confirmar</button>"></iframe></div>'],
    ['un marco', '<iframe class="o" srcdoc="<button>Confirmar</button>"></iframe>'],
  ])('no acciona %s con un documento que no puede comprobar', async (_caso, html) => {
    await mostrar(html);
    await expect(ejecutarPaso(pagina, pasoConClic(OBJETIVO, ['Confirmar']))).rejects.toThrow(
      'contiene un marco',
    );
  });

  it.each<[string, string, string]>([
    [
      'el texto de su sección',
      '<section>Pagar cuotas <button class="o" data-clic="si">Siguiente</button></section>',
      'Pagar.*',
    ],
    [
      'un título de su sección',
      '<section><h2>Pagar</h2> <p>dos</p><button class="o" data-clic="si">Siguiente</button></section>',
      'Pagar .+',
    ],
    [
      'una sección con otros controles',
      '<section>Pagar <i class="o" data-clic="si">✓</i><button>Otro</button></section>',
      'Pagar.*',
    ],
    [
      'el nombre de su región',
      '<section aria-label="Pagar cuotas"><button class="o" data-clic="si">Siguiente</button></section>',
      'Pagar.*',
    ],
  ])('no bloquea un control permitido por %s', async (_caso, html, patron) => {
    await mostrar(html);
    await ejecutarPaso(pagina, pasoConClic(OBJETIVO, [{ patron }]));
    expect(await clics()).toEqual(['si']);
  });

  it.each<[string, string, string]>([
    ['al acercar el ratón', '', 'mousemove'],
    ['al pulsar', '', 'pointerdown'],
    ['mientras otro elemento lo tapa', '<div id="tapa" style="position:fixed;inset:0"></div>', ''],
  ])('bloquea el clic si el nombre pasa a ser uno prohibido %s', async (_caso, tapa, evento) => {
    await mostrar(`<button class="o">Siguiente</button>${tapa}`);
    await pagina.evaluate((tipo) => {
      const boton = document.querySelector<HTMLElement>('.o')!;
      const cambiar = () => {
        boton.textContent = 'Confirmar';
        document.querySelector('#tapa')?.remove();
      };
      if (tipo) boton.addEventListener(tipo, cambiar);
      else setTimeout(cambiar, 500);
      boton.addEventListener('click', () => (document.title = 'enviado'));
    }, evento);
    await expect(
      ejecutarPaso(pagina, pasoConClic({ rol: 'button', nombre: 'Siguiente' }, ['Confirmar'])),
    ).rejects.toThrow('está prohibido');
    expect(await pagina.title()).toBe('');
  });

  it('deja de vigilar la página después del clic', async () => {
    await mostrar('<button class="o">Siguiente</button><button data-clic="b">Confirmar</button>');
    await ejecutarPaso(pagina, pasoConClic(OBJETIVO, ['Confirmar']));
    await pagina.evaluate(() => {
      document.querySelector('.o')!.textContent = 'Confirmar';
      document.querySelector('[data-clic=b]')!.addEventListener('click', () => {
        document.title = 'recibido';
      });
    });
    await pagina.locator('[data-clic=b]').click();
    expect(await pagina.title()).toBe('recibido');
  });

  it('admite un clic que lleva a otra página', async () => {
    await mostrar('<a class="o" href="about:blank#otra">Siguiente</a>');
    await ejecutarPaso(pagina, {
      ...pasoConClic(OBJETIVO, ['Confirmar']),
      esperar: { selector: 'html' },
    });
    await expect.poll(() => pagina.url()).toBe('about:blank#otra');
  });

  it('vuelve a ubicar el control si la página lo reemplaza mientras se habilita', async () => {
    await mostrar('<button disabled>Siguiente</button>');
    await pagina.evaluate(() => {
      setTimeout(() => {
        const nuevo = document.createElement('button');
        nuevo.textContent = 'Siguiente';
        nuevo.dataset.clic = 'nuevo';
        document.querySelector('button')!.replaceWith(nuevo);
      }, 300);
    });
    await ejecutarPaso(pagina, pasoConClic({ rol: 'button', nombre: 'Siguiente' }, ['Confirmar']));
    expect(await clics()).toEqual(['nuevo']);
  });

  it('no confunde un prohibido vecino con el control', async () => {
    await mostrar('<p><button data-clic="si">Siguiente</button><button>Confirmar</button></p>');
    await ejecutarPaso(
      pagina,
      pasoConClic({ rol: 'button', nombre: 'Siguiente' }, ['Confirmar', { selector: '.otro' }]),
    );
    expect(await clics()).toEqual(['si']);
  });

  it('se detiene si el control cambia por uno prohibido mientras espera', async () => {
    await mostrar('<button id="b" disabled>Siguiente</button>');
    await pagina.evaluate(() => {
      setTimeout(() => {
        const boton = document.querySelector<HTMLButtonElement>('#b')!;
        boton.textContent = 'Confirmar';
        boton.disabled = false;
      }, 300);
    });
    await expect(
      ejecutarPaso(pagina, pasoConClic({ selector: '#b', posicion: 1, motivo }, ['Confirmar'])),
    ).rejects.toThrow('está prohibido');
    expect(await clics()).toEqual([]);
  });

  it('comprueba el avance de un carrusel sobre el elemento real', async () => {
    await mostrar(`<div id="carrusel"><p class="d">Uno</p><p class="d" hidden>Dos</p>
      <button class="avanzar">Enviar</button></div>`);
    await expect(
      recorrerCarrusel(
        pagina,
        {
          tipo: 'carrusel',
          prefijo: 'C',
          zona: '#carrusel',
          diapositiva: '.d',
          avanzar: { selector: '.avanzar', posicion: 1, motivo },
        },
        ['Enviar'],
        async () => null,
      ),
    ).rejects.toThrow('está prohibido');
    expect(await clics()).toEqual([]);
  });

  describe('acciones sin auditar', () => {
    const FORMULARIO = `
      <input type="radio" name="p" data-clic="opción 1">
      <input type="radio" name="p" data-clic="opción 2">
      <button data-clic="siguiente" onclick="resumen.hidden = false">Siguiente</button>
      <p id="resumen" hidden>Resumen</p>`;
    const paso: Paso = {
      ...crearPaso('P1-02', { selector: '#resumen' }),
      accionesSinAuditar: [
        { tipo: 'esperar', selector: 'input' },
        { tipo: 'clic', selector: 'input', posicion: 'ultimo', motivo },
      ],
      accion: { tipo: 'clic', rol: 'button', nombre: 'Siguiente' },
    };

    it('las ejecuta en orden, antes de la acción principal', async () => {
      await mostrar(FORMULARIO);
      await ejecutarPaso(pagina, paso);
      expect(await clics()).toEqual(['opción 2', 'siguiente']);
    });

    it('hace la pausa después de cada una', async () => {
      await mostrar(FORMULARIO);
      const inicio = performance.now();
      await ejecutarPaso(pagina, paso, 200);
      expect(performance.now() - inicio).toBeGreaterThanOrEqual(395);
    });

    it('no producen un estado propio en el recorrido', async () => {
      const inicial = `data:text/html,${encodeURIComponent(FORMULARIO)}`;
      const flujo = crearFlujo(
        {
          ...crearPaso('P1-01', { selector: 'button' }),
          accion: { tipo: 'navegar', direccion: inicial },
        },
        paso,
      );
      const entregados: string[] = [];
      for await (const { id } of recorrerFlujo(pagina, flujo, 0)) entregados.push(id);
      expect(entregados).toEqual(['P1-01', 'P1-02']);
    });

    it.each<[string, Partial<Flujo>, ControlProhibido[]]>([
      ['del flujo', { controlesProhibidos: ['Siguiente ahora'] }, []],
      ['del paso anterior', {}, ['Siguiente ahora']],
    ])('no accionan un prohibido %s', async (_origen, delFlujo, delAnterior) => {
      const contenido = '<button onclick="document.title = 1">Siguiente ahora</button>';
      const flujo: Flujo = {
        ...crearFlujo(
          {
            ...crearPaso('P1-01', { selector: 'button' }),
            accion: {
              tipo: 'navegar',
              direccion: `data:text/html,${encodeURIComponent(contenido)}`,
            },
            controlesProhibidos: delAnterior,
          },
          {
            ...crearPaso('P1-02', { selector: 'button' }),
            accionesSinAuditar: [{ tipo: 'clic', selector: 'button', posicion: 1, motivo }],
            accion: { tipo: 'esperar', selector: 'button' },
          },
        ),
        ...delFlujo,
      };
      const recorrer = async () => {
        for await (const _paso of recorrerFlujo(pagina, flujo, 0));
      };
      await expect(recorrer()).rejects.toThrow('está prohibido');
      expect(await pagina.title()).toBe('');
    });
  });
});

describe('flujos declarados', async () => {
  const archivos = (await readdir(CARPETA_FLUJOS)).filter((nombre) => nombre.endsWith('.ts'));

  it.each(archivos)('todos los pasos de %s declaran su condición', async (archivo) => {
    const { flujos = [] } = (await import(
      pathToFileURL(resolve(CARPETA_FLUJOS, archivo)).href
    )) as { flujos?: Flujo[] };
    for (const flujo of flujos) expect(() => validarFlujo(flujo)).not.toThrow();
  });
});
