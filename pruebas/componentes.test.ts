import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test';
import { auditarComponente, auditarEstado } from '../src/auditoria.ts';
import { capturarComponente, capturarEstado, detectarDocumentos } from '../src/captura.ts';
import { ejecutarPaso, recorrerCarrusel } from '../src/recorrido.ts';
import type { AficheDeclarado, CarruselDeclarado } from '../src/tipos.ts';

const CARRUSEL: CarruselDeclarado = {
  tipo: 'carrusel',
  prefijo: 'C',
  zona: '#carrusel',
  diapositiva: '.diapositiva',
  avanzar: { rol: 'button', nombre: 'Next' },
};

const AFICHES: AficheDeclarado = { tipo: 'afiche', prefijo: 'N', zona: '.afiche' };

const PAGINA = `<!doctype html>
<html lang="es"><head><title>Prueba</title><style>
  .diapositiva { display: none } .diapositiva.activa { display: block }
  .afiche { display: block; padding: 24px }
</style></head><body><main>
  <img id="de-la-pagina" src="data:,">
  <section id="carrusel">
    <div class="diapositiva activa"><img alt="Uno" src="data:,">Uno</div>
    <div class="diapositiva"><img src="data:,">Dos</div>
    <div class="diapositiva"><img alt="" src="data:,">Tres</div>
    <button type="button">Previous</button><button type="button">Next</button>
  </section>
  <div><a class="afiche" href="/uno"><img alt="Afiche uno" src="data:,"></a></div>
  <div><a class="afiche" href="/dos"><img src="data:,"></a></div>
</main><script>
  const diapositivas = [...document.querySelectorAll('.diapositiva')];
  window.clics = 0;
  window.avanzar = () => {
    const actual = diapositivas.findIndex((d) => d.classList.contains('activa'));
    const siguiente = diapositivas[(actual + 1) % diapositivas.length];
    siguiente.classList.add('activa');
    setTimeout(() => diapositivas[actual].classList.remove('activa'), 100);
  };
  document.querySelectorAll('button')[1].addEventListener('click', () => {
    window.clics += 1;
    window.avanzar();
  });
</script></body></html>`;

let navegador: Browser;
let pagina: Page;
let carpeta: string;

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
  await pagina.setContent(PAGINA);
  carpeta = await mkdtemp(join(tmpdir(), 'auditoria-'));
});

afterEach(async () => {
  await pagina.context().close();
  await rm(carpeta, { recursive: true });
});

describe('recorrerCarrusel', () => {
  it('procesa todas las diapositivas en orden del documento, desde cualquiera', async () => {
    await pagina.evaluate('window.avanzar()');
    const orden: number[] = [];
    const textos = await recorrerCarrusel(pagina, CARRUSEL, [], async (diapositiva, indice) => {
      orden.push(indice);
      return (await diapositiva.innerText()).trim();
    });
    expect(orden).toEqual([1, 2, 0]);
    expect(textos).toEqual(['Uno', 'Dos', 'Tres']);
    expect(await pagina.evaluate('window.clics')).toBe(2);
  });

  it.each([
    ['visibility', 'visibility: hidden', 'visibility: visible'],
    ['opacity', 'opacity: 0', 'opacity: 1'],
  ])('reconoce las diapositivas ocultas con %s', async (_propiedad, oculta, visible) => {
    await pagina.addStyleTag({
      content: `.diapositiva { display: block; ${oculta} } .diapositiva.activa { ${visible} }`,
    });
    const indices = await recorrerCarrusel(pagina, CARRUSEL, [], async (_, indice) => indice);
    expect(indices).toEqual([0, 1, 2]);
  });

  it('espera a que termine la transición antes de procesar', async () => {
    await pagina.addStyleTag({
      content: `.diapositiva { display: block; visibility: hidden; opacity: 0 }
        .diapositiva.activa { visibility: visible; opacity: 1; transition: opacity 400ms }`,
    });
    const opacidades = await recorrerCarrusel(pagina, CARRUSEL, [], (diapositiva) =>
      diapositiva.evaluate((elemento) => getComputedStyle(elemento).opacity),
    );
    expect(opacidades).toEqual(['1', '1', '1']);
  });

  it('repite la diapositiva si el carrusel avanzó mientras se procesaba', async () => {
    const orden: number[] = [];
    const resultados = await recorrerCarrusel(
      pagina,
      CARRUSEL,
      [],
      async (_diapositiva, indice) => {
        orden.push(indice);
        if (orden.length === 1) {
          await pagina.evaluate('window.avanzar()');
          await pagina.waitForTimeout(150);
        }
        return `${indice} en el intento ${orden.filter((otro) => otro === indice).length}`;
      },
    );
    expect(orden).toEqual([0, 1, 2, 0]);
    expect(resultados[0]).toBe('0 en el intento 2');
    expect(resultados).toHaveLength(3);
  });

  it('repite la diapositiva si se ocultó antes de tomar su imagen', async () => {
    let intentos = 0;
    const resultados = await recorrerCarrusel(pagina, CARRUSEL, [], (diapositiva, indice) =>
      capturarComponente(diapositiva, carpeta, `C${indice + 1}`, async () => {
        intentos += 1;
        if (intentos > 1) return;
        await pagina.evaluate('window.avanzar()');
        await pagina.waitForTimeout(150);
      }),
    );
    expect(intentos).toBe(4);
    expect(resultados.map(({ textosAlternativos }) => textosAlternativos)).toEqual([
      ['Uno'],
      [null],
      [''],
    ]);
  });

  it('propaga un error que no se debe a un cambio de diapositiva', async () => {
    await expect(
      recorrerCarrusel(pagina, CARRUSEL, [], () => Promise.reject(new Error('fallo de axe'))),
    ).rejects.toThrow('fallo de axe');
  });

  it('se detiene con error si el carrusel siempre avanza antes de terminar', async () => {
    let intentos = 0;
    await expect(
      recorrerCarrusel(pagina, CARRUSEL, [], async () => {
        intentos += 1;
        await pagina.evaluate('window.avanzar()');
        await pagina.waitForTimeout(110);
      }),
    ).rejects.toThrow('no se pudo recorrer completo');
    expect(intentos).toBe(15);
  });

  it('se niega a avanzar con un control prohibido', async () => {
    await expect(recorrerCarrusel(pagina, CARRUSEL, ['next'], async () => null)).rejects.toThrow(
      'está prohibido',
    );
    expect(await pagina.evaluate('window.clics')).toBe(0);
  });

  it('devuelve una lista vacía si no hay diapositivas', async () => {
    const vacio = { ...CARRUSEL, diapositiva: '.inexistente' };
    expect(await recorrerCarrusel(pagina, vacio, [], async () => null)).toEqual([]);
  });
});

describe('auditoría por zonas', () => {
  const imagenesSinAlt = (violaciones: { regla: string; selector: string }[]) =>
    violaciones.filter(({ regla }) => regla === 'image-alt');

  it('excluye de la página las diapositivas y los afiches', async () => {
    const completa = await auditarEstado(pagina);
    const { violaciones } = await auditarEstado(pagina, [CARRUSEL, AFICHES]);
    expect(imagenesSinAlt(completa.violaciones)).toHaveLength(2);
    expect(imagenesSinAlt(violaciones).map(({ selector }) => selector)).toEqual(['#de-la-pagina']);
    expect(violaciones.every((violacion) => !('componente' in violacion))).toBe(true);
  });

  it('audita solo el afiche indicado y marca sus violaciones', async () => {
    const afiches = await pagina.locator('.afiche').all();
    const [uno, dos] = [
      await auditarComponente(afiches[0]!, 'N1'),
      await auditarComponente(afiches[1]!, 'N2'),
    ];
    expect(uno.violaciones).toEqual([]);
    expect(imagenesSinAlt(dos.violaciones)).toHaveLength(1);
    expect(dos.violaciones.every(({ componente }) => componente === 'N2')).toBe(true);
    expect(await pagina.locator(dos.zona).getAttribute('href')).toBe('/dos');
  });

  it('limita la auditoría de una diapositiva a la diapositiva', async () => {
    await pagina.evaluate('window.avanzar()');
    await pagina.waitForTimeout(150);
    const { zona, violaciones } = await auditarComponente(
      pagina.locator('.diapositiva').nth(1),
      'C2',
    );
    expect(zona).toBe('#carrusel > div:nth-child(2)');
    expect(imagenesSinAlt(violaciones)).toHaveLength(1);
    expect(violaciones[0]?.componente).toBe('C2');
  });

  it.each([
    ':scope > .diapositiva',
    '> .diapositiva',
    '.diapositiva:visible',
    '.diapositiva:has-text("Uno")',
    'css=.diapositiva',
    'xpath=./div',
  ])('excluye de la página lo que Playwright encuentra con «%s»', async (diapositiva) => {
    await pagina.evaluate(() => document.querySelector('.activa img')!.removeAttribute('alt'));
    const { violaciones } = await auditarEstado(pagina, [{ ...CARRUSEL, diapositiva }, AFICHES]);
    expect(imagenesSinAlt(violaciones).map(({ selector }) => selector)).toEqual(['#de-la-pagina']);
  });

  it('distingue la página de una diapositiva dentro de un shadow DOM', async () => {
    await pagina.setContent(`<!doctype html><html lang="es"><title>Prueba</title><main>
      <div><p>Antes</p></div><div id="externo"><template shadowrootmode="open">
        <img id="fuera" src="data:,">
        <div><template shadowrootmode="open">
          <div class="diapositiva"><div><img src="data:,">Uno</div></div>
          <div class="diapositiva"><div><img alt="Dos" src="data:,">Dos</div></div>
        </template></div>
      </template></div></main></html>`);
    const carrusel = { ...CARRUSEL, zona: '#externo' };
    const diapositivas = pagina.locator('#externo .diapositiva');
    const { violaciones } = await auditarEstado(pagina, [carrusel]);
    const uno = await auditarComponente(diapositivas.nth(0), 'C1');
    const dos = await auditarComponente(diapositivas.nth(1), 'C2');
    expect(violaciones.map(({ selector }) => selector)).toEqual(['#externo >>> #fuera']);
    expect(uno.zona).toBe('#externo >>> :host > div:nth-child(2) >>> :host > div:nth-child(1)');
    expect(uno.violaciones.map(({ regla }) => regla)).toEqual(['image-alt']);
    expect(dos.violaciones).toEqual([]);
  });

  it('falla si los componentes cambian de lugar mientras se audita la página', async () => {
    await pagina.evaluate(() => {
      Object.defineProperty(window, 'axe', {
        configurable: true,
        get: () => undefined,
        set(valor) {
          Object.defineProperty(window, 'axe', { value: valor, writable: true });
          document.querySelector('main')!.before(document.createElement('div'));
        },
      });
    });
    await expect(auditarEstado(pagina, [AFICHES])).rejects.toThrow('cambiaron de lugar');
  });

  it('cuenta una sola vez, en la página, un control defectuoso del carrusel', async () => {
    await pagina.addStyleTag({ content: 'button { min-width: 24px; min-height: 24px }' });
    await pagina.evaluate(() => {
      for (const imagen of document.querySelectorAll('img:not([alt])')) {
        imagen.setAttribute('alt', 'Imagen');
      }
      document.querySelector('#carrusel button')!.textContent = '';
    });
    const dePagina = await auditarEstado(pagina, [CARRUSEL, AFICHES]);
    const deDiapositivas = await recorrerCarrusel(pagina, CARRUSEL, [], (diapositiva, indice) =>
      auditarComponente(diapositiva, `C${indice + 1}`),
    );
    expect(deDiapositivas).toHaveLength(3);
    const violaciones = [dePagina, ...deDiapositivas].flatMap((parte) => parte.violaciones);
    expect(violaciones).toHaveLength(1);
    expect(violaciones[0]).toMatchObject({
      regla: 'button-name',
      selector: 'button:nth-child(4)',
    });
    expect(violaciones[0]).not.toHaveProperty('componente');
  });
});

describe('captura', () => {
  it('guarda la página antes de auditarla y la imagen después', async () => {
    const { archivos, auditoria } = await capturarEstado(pagina, carpeta, async () => {
      const html = await readFile(join(carpeta, 'pagina.html'), 'utf8');
      await expect(stat(join(carpeta, 'captura.png'))).rejects.toThrow('ENOENT');
      return html.includes('id="carrusel"');
    });
    expect(auditoria).toBe(true);
    expect((await stat(join(carpeta, archivos.captura))).size).toBeGreaterThan(0);
  });

  it('guarda el fragmento, la imagen y el texto alternativo de un componente', async () => {
    const capturar = (indice: number) =>
      capturarComponente(pagina.locator('.diapositiva').nth(indice), carpeta, 'C1', async () => {});
    const { archivos, textosAlternativos } = await capturar(0);
    expect(textosAlternativos).toEqual(['Uno']);
    expect(await readFile(join(carpeta, archivos.html), 'utf8')).toMatch(
      /^<div class="diapositiva/,
    );
    expect((await stat(join(carpeta, archivos.captura))).size).toBeGreaterThan(0);
  });

  it('encuadra un componente que empieza fuera del borde de la página', async () => {
    await pagina.setContent(`<body style="margin: 0"><div style="height: 170px; background: red"></div>
      <div id="franja" style="margin-left: -10px; width: 100%; height: 100px; background: blue"></div>`);
    const { archivos } = await capturarComponente(
      pagina.locator('#franja'),
      carpeta,
      'C1',
      async () => {},
    );
    const imagen = await readFile(join(carpeta, archivos.captura), 'base64');
    const { ancho, alto, esquinas } = await pagina.evaluate(async (datos) => {
      const mapa = await createImageBitmap(await (await fetch(datos)).blob());
      const lienzo = new OffscreenCanvas(mapa.width, mapa.height).getContext('2d')!;
      lienzo.drawImage(mapa, 0, 0);
      const color = (y: number) => [...lienzo.getImageData(5, y, 1, 1).data].join();
      return { ancho: mapa.width, alto: mapa.height, esquinas: [color(0), color(mapa.height - 1)] };
    }, `data:image/png;base64,${imagen}`);
    expect(esquinas).toEqual(['0,0,255,255', '0,0,255,255']);
    expect({ ancho, alto }).toEqual({ ancho: 1270, alto: 100 });
  });

  it('distingue una imagen sin atributo alt de una con alt vacío', async () => {
    await pagina.addStyleTag({ content: '.diapositiva { display: block !important }' });
    const { textosAlternativos } = await capturarComponente(
      pagina.locator('#carrusel'),
      carpeta,
      'C1',
      async () => {},
    );
    expect(textosAlternativos).toEqual(['Uno', null, '']);
  });
});

describe('detectarDocumentos', () => {
  it('reúne los enlaces a archivos sin pedirlos, sin repetirlos y sin parámetros', async () => {
    const pedidos: string[] = [];
    pagina.on('request', (pedido) => pedidos.push(pedido.url()));
    await pagina.setContent(`
      <a href="https://ejemplo.test/a.pdf">Plan <span>de estudios</span></a>
      <nav hidden><a href="https://ejemplo.test/a.pdf">Plan de estudios</a></nav>
      <a href="https://ejemplo.test/b.DOCX?alumno=1#p2">Formulario</a>
      <a href="https://ejemplo.test/c.zip"><img alt=""></a>
      <a href="https://ejemplo.test/pagina">Página</a>
      <a href="https://ejemplo.test/ver?archivo=x.pdf">Visor</a>
      <a href="mailto:correo@ejemplo.pdf">Correo</a>
      <a>Sin dirección</a>
      <svg><a href="https://ejemplo.test/d.pdf"><text>Vector</text></a></svg>`);
    expect(await detectarDocumentos(pagina)).toEqual([
      { texto: 'Plan de estudios', direccion: 'https://ejemplo.test/a.pdf' },
      { texto: 'Formulario', direccion: 'https://ejemplo.test/b.DOCX' },
      { texto: '', direccion: 'https://ejemplo.test/c.zip' },
    ]);
    expect(pedidos).toEqual([]);
  });
});

describe('ejecutarPaso en una página real', () => {
  const paso = {
    id: 'P1-01',
    descripcion: 'Ventana de prueba',
    accion: { tipo: 'clic', rol: 'button', nombre: 'Agregar' },
    esperar: { selector: '#ventana' },
  } as const;

  it('no confunde un nombre parecido con el nombre exacto', async () => {
    await pagina.setContent(`<button onclick="document.title = 'mal'">Agregar matrícula</button>
      <button onclick="ventana.hidden = false">Agregar</button><p id="ventana" hidden>Lista</p>`);
    await ejecutarPaso(pagina, paso);
    expect(await pagina.title()).toBe('');
  });

  it('no elige por su cuenta si hay dos controles con el mismo nombre', async () => {
    await pagina.setContent(`<button onclick="ventana.hidden = false">Agregar</button>
      <button>Agregar</button><p id="ventana" hidden>Lista</p>`);
    await expect(ejecutarPaso(pagina, paso)).rejects.toThrow('strict mode violation');
    expect(await pagina.locator('#ventana').isVisible()).toBe(false);
  });
});
