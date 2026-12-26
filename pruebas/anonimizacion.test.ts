import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Browser, chromium, type Page } from 'playwright';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import {
  type DatoPersonal,
  enmascarar,
  prepararAnonimizacion,
  prepararBusqueda,
  validarAnonimizacion,
} from '../src/anonimizacion.ts';
import { auditarEstado } from '../src/auditoria.ts';
import { detectarDocumentos } from '../src/captura.ts';
import type { AnonimizacionDeclarada, ValorDeclarado, ZonaPersonal } from '../src/tipos.ts';

const ORIGEN = 'https://portal.test';
const FOTO =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="40" height="30"/%3E';

function reemplazarEn(texto: string, dato: DatoPersonal, valor: string): string {
  return prepararBusqueda(dato, valor).reduce(
    (actual, { expresion }) => actual.replace(expresion, enmascarar),
    texto,
  );
}

describe('enmascarar', () => {
  it('conserva la longitud y el tipo de cada carácter', () => {
    expect(enmascarar('Ñandú 12, «Año»')).toBe('Xxxxx 00, «Xxx»');
    expect(enmascarar('Mu%C3%B1oz')).toBe('Xx%30%30xx');
    expect(enmascarar(enmascarar('Pe&ntilde;a &amp; hijo'))).toBe('Xx&#120;x &amp; xxxx');
  });
});

describe('prepararBusqueda', () => {
  it.each<[string, DatoPersonal, string, string, string]>([
    [
      'un número completo',
      'identificador',
      '4821',
      'row_4821 14821 48210 4821',
      'row_0000 14821 48210 0000',
    ],
    ['un número tras un espacio codificado', 'identificador', '4821', 'a%204821', 'a%200000'],
    [
      'un documento con puntos',
      'documento',
      '1234567',
      '1.234.567 y 1234567',
      '0.000.000 y 0000000',
    ],
    [
      'un correo en una dirección',
      'correo',
      'ana@uno.test',
      'mailto:ANA%40uno.test',
      'mailto:XXX%30xxx.xxxx',
    ],
    ['una clave con signos en HTML', 'contrasena', 'a&"b', '[a&amp;&quot;b]', '[x&amp;&quot;x]'],
    [
      'el nombre en otro orden y sin tildes',
      'nombre',
      'Peña Gómez, Ana',
      'ANA PENA GOMEZ',
      'XXX XXXX XXXXX',
    ],
    ['el nombre codificado', 'nombre', 'Ana Peña', 'n=Ana%20Pe%C3%B1a', 'n=Xxx%30Xx%30%30x'],
    [
      'las partes como palabras completas',
      'nombre',
      'Ana de la Peña',
      'Mañana, Ana de la mano',
      'Mañana, Xxx de la mano',
    ],
    ['las partes de menos de tres letras', 'nombre', 'Li Peña', 'Li Wang y Peña', 'Li Wang y Xxxx'],
    [
      'un documento leído con puntos',
      'documento',
      '1.234.567',
      '1.234.567 /alumno/1234567',
      '0.000.000 /alumno/0000000',
    ],
    [
      'el nombre con entidades HTML',
      'nombre',
      'José Peña',
      'Jos&eacute; Pe&#241;a',
      'Xxx&#120; Xx&#120;x',
    ],
    ['el nombre en Latin-1', 'nombre', 'José Peña', 'Jos%E9%20Pe%F1a', 'Xxx%30%30Xx%30x'],
    [
      'el nombre con escapes de código',
      'nombre',
      'José Peña',
      String.raw`Jos\xe9 Pe\xf1a`,
      String.raw`Xxx\x78 Xx\x78x`,
    ],
  ])('reemplaza %s', (_caso, dato, valor, texto, esperado) => {
    expect(reemplazarEn(texto, dato, valor)).toBe(esperado);
  });

  it('detiene por el nombre completo y no por sus partes', () => {
    const buscados = prepararBusqueda('nombre', 'Ana de la Peña');
    expect(buscados.map(({ dato, detiene }) => [dato, detiene])).toEqual([
      ['nombre', true],
      ['parteDelNombre', false],
      ['parteDelNombre', false],
    ]);
  });
});

describe('validarAnonimizacion', () => {
  const declarar = (zona: Partial<ZonaPersonal>, valores: ValorDeclarado[] = []) => ({
    portal: 'ecampus' as const,
    zonas: [{ selector: 'h1', texto: true, ...zona }],
    valores,
  });

  it.each<[string, AnonimizacionDeclarada, string]>([
    ['un selector vacío', declarar({ selector: ' ' }), '«selector» vacío'],
    [
      'una pantalla sin datos que no describe sus elementos',
      { ...declarar({}), pantallasSinDatos: [{ selector: 'main', elementos: [], textos: 'a' }] },
      'pantalla sin datos incompleta',
    ],
    ['una zona que no enmascara nada', declarar({ texto: false }), 'no dice qué se enmascara'],
    ['un identificador de elemento', declarar({ atributos: ['id'] }), 'no puede enmascarar «id»'],
    ['una imagen como atributo', declarar({ atributos: ['src'] }), 'no puede enmascarar «src»'],
    ['un origen vacío', declarar({}, [{ dato: 'nombre', variable: '' }]), 'un solo origen'],
    [
      'dos orígenes',
      declarar({}, [{ dato: 'nombre', variable: 'a', almacenamiento: 'b' } as ValorDeclarado]),
      'un solo origen',
    ],
  ])('rechaza %s', (_caso, declarada, mensaje) => {
    expect(() => validarAnonimizacion(declarada)).toThrow(mensaje);
  });
});

describe('anonimizar una página que imita los portales', () => {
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
    await contexto.route(/./, (ruta) =>
      ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html>' }),
    );
    pagina = await contexto.newPage();
    pagina.setDefaultTimeout(2000);
    await pagina.goto(`${ORIGEN}/`);
  });

  afterEach(async () => {
    await pagina.context().close();
  });

  const preparar = (
    zonas: ZonaPersonal[],
    valores: ValorDeclarado[] = [],
    conocidos: Parameters<typeof prepararAnonimizacion>[1] = {},
  ) => prepararAnonimizacion({ portal: 'ecampus', zonas, valores }, conocidos);

  it('enmascara textos, atributos y elementos que no se ven, sin quitar nada', async () => {
    await pagina.setContent(`<!doctype html><html lang="es"><head><title>Física II</title>
      <meta name="keywords" content="Física II"></head><body>
      <select><option value="7">Física II</option></select>
      <a class="tarea" title="Física II" href="mailto:ana@uno.test">Tarea <b>uno</b></a>
      <div class="barra" aria-valuenow="85" aria-valuemax="100" style="width: 85%"></div>
      <div class="ion-page-hidden" aria-hidden="true" style="display: none !important">
        <span class="docente" title="">Ana Peña</span></div></body></html>`);
    await preparar([
      { selector: 'title, option, .docente', texto: true, atributos: ['title'] },
      { selector: 'meta[name="keywords"]', atributos: ['content'] },
      { selector: '.tarea', texto: true, atributos: ['title', 'href'] },
      { selector: '.barra', atributos: ['aria-valuenow', 'style'] },
    ]).anonimizar(pagina);
    const html = await pagina.content();
    expect(html).toContain('<title>Xxxxxx XX</title>');
    expect(html).toContain('content="Xxxxxx XX"');
    expect(html).toContain('<option value="7">Xxxxxx XX</option>');
    expect(html).toContain('title="Xxxxxx XX" href="mailto:xxx@xxx.xxxx">Xxxxx <b>xxx</b>');
    expect(html).toContain('aria-valuenow="00" aria-valuemax="100" style="width: 00%"');
    expect(html).toContain('<span class="docente" title="">Xxx Xxxx</span>');
  });

  it('reemplaza una foto por una imagen neutra del mismo tamaño', async () => {
    await pagina.setContent(`<img class="foto" alt="Ana" src='${FOTO}' srcset='${FOTO} 1x'>`);
    const foto = pagina.locator('.foto');
    const medir = () =>
      foto.evaluate((imagen: HTMLImageElement) => [imagen.offsetWidth, imagen.offsetHeight]);
    await expect.poll(medir).toEqual([40, 30]);
    await preparar([{ selector: '.foto', imagen: true, atributos: ['alt'] }]).anonimizar(pagina);
    expect(await medir()).toEqual([40, 30]);
    expect(await foto.getAttribute('alt')).toBe('Xxx');
    expect(await foto.getAttribute('src')).toContain('ccc');
    expect(await foto.getAttribute('srcset')).toBe(await foto.getAttribute('src'));
  });

  it('reemplaza los valores de la sesión en texto, atributos, código y shadow DOM', async () => {
    await pagina.setContent(`<body class="course-98765">
      <script>var M = { cfg: { userId: 4821, sesskey: 'cLaVe' } };</script>
      <a id="perfil" href="/user?id=4821&course=98765" data-userid="4821">Ana Peña</a>
      <a id="salir" href="/salir?sesskey=cLaVe">Salir</a><input type="hidden" name="sesskey" value="cLaVe">
      <p>Hola, Peña</p><div id="anfitrion"><template shadowrootmode="open"><i>Ana Peña</i></template></div>`);
    const anonimizacion = preparar(
      [],
      [
        { dato: 'nombre', selector: '#perfil' },
        { dato: 'identificador', selector: '#perfil', atributo: 'data-userid' },
        { dato: 'claveDeSesion', variable: 'M.cfg.sesskey' },
      ],
      { curso: '98765' },
    );
    await anonimizacion.leerValores(pagina, 'P1-01');
    await anonimizacion.anonimizar(pagina);
    const html = await pagina.content();
    expect(html).not.toMatch(/4821|98765|cLaVe|Ana|Peña/);
    expect(html).toContain('class="course-00000"');
    expect(html).toContain("userId: 0000, sesskey: 'xXxXx'");
    expect(html).toContain('href="/user?id=0000&amp;course=00000"');
    expect(html).toContain('name="sesskey" value="xXxXx"');
    expect(await pagina.locator('#anfitrion i').innerText()).toBe('Xxx Xxxx');
  });

  it('anonimiza el contenido de un marco y vacía los campos dentro de una zona', async () => {
    await pagina.setContent(`<h1>Ana Peña</h1><iframe srcdoc="<p>Peña 98765</p>"></iframe>
      <div class="zona"><input value="0981"><textarea>Calle uno</textarea></div>`);
    const marco = pagina.frameLocator('iframe').locator('p');
    await marco.waitFor();
    const anonimizacion = preparar(
      [{ selector: '.zona', texto: true }],
      [{ dato: 'nombre', selector: 'h1' }],
      { curso: '98765' },
    );
    await anonimizacion.leerValores(pagina, 'P1-01');
    await anonimizacion.anonimizar(pagina);
    await expect.poll(() => marco.innerText()).toBe('Xxxx 00000');
    expect(await pagina.content()).not.toMatch(/98765|Peña|0981|Calle/);
    expect(await pagina.locator('input').inputValue()).toBe('');
    expect(await pagina.locator('textarea').inputValue()).toBe('');
  });

  it('conserva los valores leídos aunque la página ya esté enmascarada', async () => {
    await pagina.setContent('<h1>Ana Peña</h1>');
    const anonimizacion = preparar(
      [{ selector: 'h1', texto: true }],
      [{ dato: 'nombre', selector: 'h1' }],
    );
    await anonimizacion.leerValores(pagina, 'P1-01');
    await anonimizacion.anonimizar(pagina);
    await pagina.evaluate(() => document.body.append('Peña, Ana'));
    await anonimizacion.leerValores(pagina, 'P1-02');
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.locator('body').innerText()).toMatch(/^Xxx Xxxx\s+Xxxx, Xxx$/);
  });

  it('lee del almacenamiento y vacía los campos precargados sin tocar los demás', async () => {
    await pagina.setContent(`<app-login style="display: none"><input id="usuario">
      <input id="clave" type="password"></app-login><input id="buscar" value="Cursos">`);
    await pagina.evaluate(() => localStorage.setItem('username', 'Peña, Ana'));
    await pagina
      .locator('#usuario')
      .evaluate((campo: HTMLInputElement) => (campo.value = '1234567'));
    await pagina.locator('#clave').evaluate((campo: HTMLInputElement) => (campo.value = 'secreta'));
    const anonimizacion = preparar([], [{ dato: 'nombre', almacenamiento: 'username' }], {
      credenciales: { usuario: '1234567', contrasena: 'secreta' },
    });
    await anonimizacion.leerValores(pagina, 'P1-01');
    await anonimizacion.anonimizar(pagina);
    const valores = await pagina
      .locator('input')
      .evaluateAll((campos) => campos.map((campo) => (campo as HTMLInputElement).value));
    expect(valores).toEqual(['', '', 'Cursos']);
    expect(await pagina.evaluate(() => localStorage.getItem('username'))).toBe('Peña, Ana');
  });

  it('mantiene la relación entre cada celda y su encabezado en una tabla de calificaciones', async () => {
    await pagina.setContent(`<table class="user-grade">
      <tr><th id="columna_nota_4821">Nota</th><th id="columna_peso_4821">Peso</th></tr>
      <tr><th id="fila_1_4821">Parcial</th>
        <td class="nota" headers="fila_1_4821 columna_nota_4821">85</td>
        <td class="nota" headers="fila_1_4821 columna_peso_4821">30</td></tr></table>`);
    const leerRelaciones = () =>
      pagina.locator('td').evaluateAll((celdas) =>
        celdas.map((celda) =>
          celda
            .getAttribute('headers')!
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent),
        ),
      );
    const antes = await leerRelaciones();
    const anonimizacion = preparar(
      [{ selector: '.nota', texto: true }],
      [{ dato: 'identificador', variable: 'identificador' }],
    );
    await pagina.evaluate(() => Object.assign(window, { identificador: 4821 }));
    await anonimizacion.leerValores(pagina, 'P1-01');
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.content()).not.toMatch(/4821|85|30/);
    expect(antes[0]).toEqual(['Parcial', 'Nota']);
    expect(await leerRelaciones()).toEqual(antes);
  });

  it('da en axe-core las mismas reglas y la misma cantidad de nodos', async () => {
    await pagina.setContent(`<!doctype html><html lang="es"><head><title>Ana Peña</title></head><body><main>
      <h1>Ana Peña</h1><img class="foto" src='${FOTO}'><img class="foto" alt="Ana Peña" src='${FOTO}'>
      <a href="/user?id=4821" title="Ana Peña"></a><a class="vacio" href="/user?id=4821"></a>
      <p class="dato" style="color: #999; background: #fff">Física II, 85</p>
      <div role="progressbar" class="barra" aria-label="Avance" aria-valuenow="85" aria-valuemax="100"></div>
      <label for="campo_4821">Nota</label><input id="campo_4821"><input class="sin-nombre">
      <table><tr><th id="c_4821">Nota</th></tr><tr><td class="dato" headers="c_4821">85</td></tr>
        <tr><td headers="no_existe">1</td></tr></table>
      <ul><div class="dato">Física</div></ul></main></body></html>`);
    const contar = async () => {
      const { axeCrudo } = await auditarEstado(pagina);
      const { violations, passes, incomplete, inapplicable } = axeCrudo;
      return Object.entries({ violations, passes, incomplete, inapplicable }).map(
        ([grupo, reglas]) => [grupo, reglas.map(({ id, nodes }) => [id, nodes.length])],
      );
    };
    const antes = await contar();
    const anonimizacion = preparar(
      [
        { selector: '.foto', imagen: true, atributos: ['alt'] },
        { selector: '.dato', texto: true },
        { selector: '.barra', atributos: ['aria-valuenow'] },
      ],
      [{ dato: 'nombre', selector: 'h1' }],
      { curso: '4821' },
    );
    await anonimizacion.leerValores(pagina, 'P1-01');
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.content()).not.toMatch(/4821|Ana|Peña|Física|85/);
    const reglas = (antes[0]![1] as [string, number][]).map(([id]) => id);
    expect(reglas).toEqual(expect.arrayContaining(['color-contrast', 'image-alt', 'link-name']));
    expect(await contar()).toEqual(antes);
  });

  it('limpia la dirección sin recargar mientras se audita y después la restaura', async () => {
    const direccion = `${ORIGEN}/curso/98765/ver?id=98765#nota`;
    await pagina.goto(direccion);
    await pagina.evaluate(() => Object.assign(window, { sinRecargar: true }));
    const limpia = await preparar([], [], { curso: '98765' }).limpiarDireccion(pagina);
    expect(limpia.direccion).toBe(`${ORIGEN}/curso/00000/ver`);
    const { axeCrudo } = await auditarEstado(pagina);
    expect(axeCrudo.url).toBe(limpia.direccion);
    await limpia.restaurar();
    expect(pagina.url()).toBe(direccion);
    expect(await pagina.evaluate('window.sinRecargar')).toBe(true);
  });

  it('encuentra imágenes y campos dentro de un shadow DOM y avisa si una zona no tiene imágenes', async () => {
    await pagina.setContent(`<div class="foto"><template shadowrootmode="open">
      <img src='${FOTO}'><input value="0981"></template></div><div class="fondo"></div>`);
    const anonimizacion = preparar([
      { selector: '.foto', imagen: true, texto: true },
      { selector: '.fondo', imagen: true },
    ]);
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.locator('.foto img').getAttribute('src')).toContain('ccc');
    expect(await pagina.locator('.foto input').inputValue()).toBe('');
    expect(anonimizacion.zonasSinCoincidencias()).toEqual([]);
    expect(anonimizacion.zonasSinImagenes()).toEqual(['.fondo']);
  });

  it('aplica zonas y valores a «srcdoc» y al marco que se recarga', async () => {
    const contenido = `<p class='nota'>85</p><p>98765</p><img class='foto' src='${FOTO.replaceAll('"', '%22')}'>`;
    await pagina.setContent(`<iframe srcdoc="${contenido}"></iframe>`);
    const marco = pagina.frameLocator('iframe');
    const medir = () =>
      marco.locator('.foto').evaluate((imagen: HTMLImageElement) => imagen.offsetWidth);
    await expect.poll(medir).toBe(40);
    const anonimizacion = preparar(
      [
        { selector: '.nota', texto: true },
        { selector: '.foto', imagen: true },
      ],
      [],
      { curso: '98765' },
    );
    await anonimizacion.anonimizar(pagina);
    expect(await marco.locator('body').innerText()).toMatch(/^00\s+00000/);
    expect(await medir()).toBe(40);
    expect(await pagina.content()).not.toMatch(/85|98765/);
  });

  it('encuentra una zona aunque su selector dependa de algo ya enmascarado', async () => {
    await pagina.setContent('<a href="/user/7"><b class="n">Ana</b> <i>Física</i></a>');
    const anonimizacion = preparar([
      { selector: 'a[href*="/user/"]', atributos: ['href'] },
      { selector: 'a[href*="/user/"] .n', texto: true },
      { selector: 'a[href*="/user/"] i', texto: true },
    ]);
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.locator('a').innerText()).toBe('Xxx Xxxxxx');
    await pagina.locator('.n').evaluate((elemento) => (elemento.textContent = 'Ana'));
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.locator('a').innerText()).toBe('Xxx Xxxxxx');
  });

  it('enmascara el «value» de botones y campos ocultos de una zona', async () => {
    await pagina.setContent(`<div class="materia"><input type="button" value="Física II">
      <input type="hidden" value="85"></div><input type="submit" value="Buscar">`);
    await preparar([{ selector: '.materia', texto: true }]).anonimizar(pagina);
    const valores = await pagina
      .locator('input')
      .evaluateAll((campos) => campos.map((campo) => campo.getAttribute('value')));
    expect(valores).toEqual(['Xxxxxx XX', '00', 'Buscar']);
  });

  it('no cambia números en CSS, salvo en selectores y en url()', async () => {
    await pagina.setContent(`<style>@media (min-width: 4821px) { p { color: red } }
      #u4821, .x:hover { color: #4821ff; background: url(/f/4821.png) } p { z-index: 4821 }</style>
      <p id="u4821" style="color: #4821ff; background: url('/f/4821')">4821</p><table width="4821"></table>`);
    await preparar([], [], { curso: '4821' }).anonimizar(pagina);
    const html = await pagina.content();
    expect(html).toContain('(min-width: 4821px)');
    expect(html).toContain('#u0000, .x:hover { color: #4821ff; background: url(/f/0000.png) }');
    expect(html).toContain('z-index: 4821');
    expect(html).toContain(`id="u0000" style="color: #4821ff; background: url('/f/0000')">0000<`);
    expect(html).toContain('width="4821"');
  });

  it('no pierde documentos cuyo enlace está en una zona', async () => {
    await pagina.setContent(`<div class="d"><a href="${ORIGEN}/notas/informe-1.pdf?a=1">Uno</a>
      <a href="${ORIGEN}/notas/informe-2.pdf">Dos</a><a href="${ORIGEN}/notas/informe-2.pdf">Dos</a></div>`);
    const anonimizacion = preparar([{ selector: '.d a', texto: true, atributos: ['href'] }]);
    const documentos = await detectarDocumentos(pagina, () => anonimizacion.anonimizar(pagina));
    const enmascarado = { texto: 'Xxx', direccion: `${ORIGEN}/xxxxx/xxxxxxx-0.pdf` };
    expect(documentos).toEqual([enmascarado, enmascarado]);
  });

  it('no toma por un nombre nuevo el que quedó enmascarado en parte', async () => {
    await pagina.setContent('<h1><span>Ana</span> <span>de la Peña</span></h1>');
    const anonimizacion = preparar([], [{ dato: 'nombre', selector: 'h1' }]);
    await anonimizacion.leerValores(pagina, 'P1-01');
    const buscados = anonimizacion.valoresBuscados();
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.locator('h1').innerText()).toBe('Xxx de la Xxxx');
    await anonimizacion.leerValores(pagina, 'P1-02');
    expect(anonimizacion.valoresBuscados()).toEqual(buscados);
  });

  it('omite con un aviso un marco que nunca recibió su documento', async () => {
    const servidor = createServer(() => {});
    await new Promise<void>((listo) => {
      servidor.listen(0, '127.0.0.1', listo);
    });
    try {
      const contexto = await navegador.newContext();
      const conMarco = await contexto.newPage();
      const { port } = servidor.address() as AddressInfo;
      await conMarco.setContent(`<p>98765</p><iframe src="http://127.0.0.1:${port}/"></iframe>`, {
        waitUntil: 'commit',
      });
      const avisos: string[] = [];
      const anonimizacion = prepararAnonimizacion(
        { portal: 'ecampus', zonas: [] },
        { curso: '98765' },
        (aviso) => avisos.push(aviso),
      );
      await anonimizacion.anonimizar(conMarco);
      await anonimizacion.anonimizar(conMarco);
      expect(await conMarco.locator('p').innerText()).toBe('00000');
      expect(avisos).toEqual(['se omitió un marco que no llegó a cargar su contenido']);
      await contexto.close();
    } finally {
      servidor.closeAllConnections();
      servidor.close();
    }
  });

  it('informa solo las zonas que no coincidieron en ninguna captura', async () => {
    const anonimizacion = preparar(
      ['h1', 'h2', '.cuota'].map((selector) => ({ selector, texto: true })),
    );
    for (const etiqueta of ['h1', 'h2']) {
      await pagina.setContent(`<${etiqueta}>Curso</${etiqueta}>`);
      await anonimizacion.anonimizar(pagina);
    }
    expect(anonimizacion.zonasSinCoincidencias()).toEqual(['.cuota']);
  });

  it('espera a una página ocupada durante más de cinco segundos', async () => {
    await pagina.setContent('<main><h1>Curso</h1></main>');
    const anonimizacion = prepararAnonimizacion(
      {
        portal: 'ecampus',
        zonas: [{ selector: 'h1', texto: true }],
        pantallasSinDatos: [{ selector: 'main', elementos: ['> h1'], textos: 'Curso|Xxxxx' }],
      },
      {},
    );
    await pagina.evaluate(() => {
      setTimeout(() => {
        const fin = Date.now() + 6_000;
        while (Date.now() < fin);
      });
    });
    await anonimizacion.anonimizar(pagina);
    expect(await pagina.locator('h1').innerText()).toBe('Xxxxx');
  }, 20_000);

  it('no consulta la página si el portal no declara pantallas sin datos', async () => {
    await pagina.setContent('<h1>Curso</h1>');
    const consulta = vi.spyOn(pagina, 'evaluate');
    await preparar([{ selector: 'h1', texto: true }]).anonimizar(pagina);
    expect(consulta).not.toHaveBeenCalled();
  });

  it('no toca la página ni la dirección si el portal no declara nada', async () => {
    await pagina.goto(`${ORIGEN}/?id=98765`);
    await pagina.setContent('<p>98765</p>');
    const anonimizacion = prepararAnonimizacion(undefined, { curso: '98765' });
    await anonimizacion.anonimizar(pagina);
    const { direccion } = await anonimizacion.limpiarDireccion(pagina);
    expect(direccion).toBe(`${ORIGEN}/?id=98765`);
    expect(await pagina.locator('p').innerText()).toBe('98765');
  });
});
