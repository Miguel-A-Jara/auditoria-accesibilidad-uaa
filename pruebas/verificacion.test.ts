import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vite-plus/test';
import { type DatoPersonal, prepararBusqueda } from '../src/anonimizacion.ts';
import { describirAdvertencia, verificarEstado } from '../src/verificacion.ts';

let carpeta: string;

beforeEach(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'verificacion-'));
});

afterEach(async () => {
  await rm(carpeta, { recursive: true });
});

const guardar = (archivo: string, contenido: unknown) =>
  writeFile(
    join(carpeta, archivo),
    typeof contenido === 'string' ? contenido : JSON.stringify(contenido),
  );

it.each<[string, DatoPersonal, string, string, unknown]>([
  ['el nombre completo', 'nombre', 'Peña, Ana', 'pagina.html', '<p>Ana\n Pena</p>'],
  ['la contraseña', 'contrasena', 'a & "b"', 'pagina.html', '<p title="a &amp; &quot;b&quot;">'],
  ['un número en un marco', 'curso', '98765', 'pagina.html', '<iframe src="/ver?id=98765">'],
  ['un número', 'identificador', '4821', 'axe-crudo.json', { nodes: [{ html: '<a id="u4821">' }] }],
  ['un texto tras un salto', 'usuario', 'ana1', 'estado.json', { texto: 'Hola\nana1' }],
])('falla si queda %s, sin mostrarlo', async (_caso, dato, valor, archivo, contenido) => {
  await guardar(archivo, contenido);
  const error = await verificarEstado(carpeta, prepararBusqueda(dato, valor)).catch(
    (motivo: unknown) => motivo as Error,
  );
  expect(error).toBeInstanceOf(Error);
  expect((error as Error).message).toContain(`en ${archivo}`);
  expect((error as Error).message).not.toContain(valor);
});

it('revisa los componentes y solo advierte por una parte del nombre', async () => {
  await mkdir(join(carpeta, 'componentes/C1'), { recursive: true });
  await guardar('componentes/C1/fragmento.html', '<p>\nPeña</p>');
  const advertencias = await verificarEstado(carpeta, prepararBusqueda('nombre', 'Ana Peña'));
  expect(advertencias.map(describirAdvertencia)).toEqual([
    'posible dato personal, parte del nombre: 1 en componentes/C1/fragmento.html (línea 2)',
  ]);
});

it('no confunde la fecha de la captura con un identificador', async () => {
  await guardar('estado.json', { capturadoEn: '2026-12-26T10:00:00.482Z' });
  expect(await verificarEstado(carpeta, prepararBusqueda('identificador', '482'))).toEqual([]);
});

it('advierte por correos, números largos y montos, con su ubicación y sin su valor', async () => {
  await guardar(
    'pagina.html',
    '<p>ana@uno.test</p>\n<p>0981123456</p>\n<p>Gs. 1.250.000</p>\n<p>+595 981 123 456</p>',
  );
  await guardar('axe-crudo.json', { nodes: [{ html: 'ana@uno.test' }] });
  const avisos = (await verificarEstado(carpeta, [])).map(describirAdvertencia);
  expect(avisos).toEqual([
    'posible dato personal, correo: 1 en axe-crudo.json (nodes[0].html)',
    'posible dato personal, correo: 1 en pagina.html (línea 1)',
    'posible dato personal, número largo: 2 en pagina.html (línea 2, línea 4)',
    'posible dato personal, monto: 1 en pagina.html (línea 3)',
  ]);
  expect(avisos.join()).not.toMatch(/ana@|0981|1\.250/);
});

it('no advierte por lo enmascarado, el código, los colores ni las medidas', async () => {
  await guardar(
    'pagina.html',
    `<p>xxx@xxx.xxxx 0000000 0.000.000</p><script>var version = 2026122600;</script>
     <img src="icono@2x.png" style="color: #123456; width: 12.345px">
     <img src="data:image/png;base64,AAA/123456789/BBB=">`,
  );
  expect(await verificarEstado(carpeta, [])).toEqual([]);
});

it('advierte por números largos pegados a una etiqueta', async () => {
  await guardar(
    'pagina.html',
    '<p>C.I.4123456</p>\n<p>Nro.0981123456</p>\n<p>Recibo #1234567</p>\n<p>CI4123456</p>',
  );
  const [aviso, ...otros] = await verificarEstado(carpeta, []);
  expect(aviso).toMatchObject({ tipo: 'número largo', cantidad: 4 });
  expect(otros).toEqual([]);
});

it('no advierte por decimales, colores ni códigos', async () => {
  await guardar('pagina.html', '<p style="color: #123456">0.1234567 ab12cd345678</p>');
  await guardar('axe-crudo.json', { data: '#999999', resumen: 'foreground color: #777777' });
  expect(await verificarEstado(carpeta, [])).toEqual([]);
});

it('no confunde un identificador con una medida o un color, pero lo encuentra en url()', async () => {
  const buscados = prepararBusqueda('identificador', '4821');
  await guardar(
    'pagina.html',
    '<style>p { color: #4821ff; width: 4821px }</style><p style="z-index: 4821" width="4821">',
  );
  await guardar('axe-crudo.json', { data: '#4821ff', resumen: 'foreground color: #4821ff' });
  expect(await verificarEstado(carpeta, buscados)).toEqual([]);
  await guardar('pagina.html', '<p style="background: url(&quot;/f/4821&quot;)">');
  await expect(verificarEstado(carpeta, buscados)).rejects.toThrow('identificador de usuario');
});
