import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import type { Ejecucion, EstadoCapturado, Flujo } from '../src/tipos.ts';
import {
  abrirPortalFalso,
  CREDENCIALES,
  CURSO,
  declararFlujos,
  declararSesion,
  type PortalFalso,
} from './portal-falso.ts';

const RAIZ = resolve(import.meta.dirname, '..');
const VARIABLES = `UAA_USUARIO=${CREDENCIALES.usuario}
UAA_CONTRASENA='${CREDENCIALES.contrasena}'
UAA_CURSO_ID=${CURSO}
`;

let copia: string;
let portal: PortalFalso;

beforeEach(async () => {
  portal = await abrirPortalFalso();
  copia = await mkdtemp(join(tmpdir(), 'auditoria-'));
  await cp(join(RAIZ, 'src'), join(copia, 'src'), { recursive: true });
  await cp(join(RAIZ, 'package.json'), join(copia, 'package.json'));
  await symlink(join(RAIZ, 'node_modules'), join(copia, 'node_modules'));
  await mkdir(join(copia, 'flujos'));
  await declarar(Object.values(declararFlujos(portal.origen)));
});

afterEach(async () => {
  await portal.cerrar();
  await rm(copia, { recursive: true });
});

async function declarar(flujos: Flujo[]): Promise<void> {
  const contenido = `export const flujos = ${JSON.stringify(flujos)};
export const sesion = ${JSON.stringify(declararSesion(portal.origen))};\n`;
  await writeFile(join(copia, 'flujos/ecampus.ts'), contenido);
}

async function ejecutar(...argumentos: string[]): Promise<{ codigo: number; salida: string }> {
  const entorno = Object.fromEntries(
    Object.entries(process.env).filter(([nombre]) => !nombre.startsWith('UAA_')),
  );
  const proceso = spawn(process.execPath, ['src/cli.ts', ...argumentos, '--pausa', '0'], {
    cwd: copia,
    env: entorno,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let salida = '';
  for (const flujo of [proceso.stdout, proceso.stderr]) {
    flujo.on('data', (trozo) => (salida += String(trozo)));
  }
  const codigo = await new Promise<number>((listo) => proceso.once('close', listo));
  return { codigo, salida };
}

async function leerJson<T>(...ruta: string[]): Promise<T> {
  return JSON.parse(await readFile(join(copia, 'resultados', ...ruta), 'utf8')) as T;
}

async function leerEjecuciones(): Promise<string[]> {
  return readdir(join(copia, 'resultados')).catch(() => []);
}

async function exigirSinContrasena(salida: string): Promise<void> {
  expect(salida).not.toContain(CREDENCIALES.contrasena);
  const archivos = await readdir(join(copia, 'resultados'), {
    recursive: true,
    withFileTypes: true,
  }).catch(() => []);
  for (const archivo of archivos.filter((entrada) => entrada.isFile())) {
    const contenido = await readFile(join(archivo.parentPath, archivo.name));
    expect(contenido.includes(CREDENCIALES.contrasena), archivo.name).toBe(false);
  }
}

describe('auditar', { timeout: 30_000 }, () => {
  it('recorre un portal completo con una sola sesión y no guarda ni muestra la contraseña', async () => {
    await writeFile(join(copia, '.env'), VARIABLES);
    const { codigo, salida } = await ejecutar('auditar', '--portal', 'ecampus');
    expect(codigo, salida).toBe(0);
    await exigirSinContrasena(salida);
    expect(salida).not.toContain(CREDENCIALES.usuario);
    expect(salida).not.toContain(CURSO);

    const [id] = await leerEjecuciones();
    const ejecucion = await leerJson<Ejecucion>(id!, 'ejecucion.json');
    expect(ejecucion.flujos).toEqual(['P3', 'P4', 'P5']);
    expect(ejecucion.finalizadaEn).not.toBeNull();
    const formulario = await leerJson<EstadoCapturado>(id!, 'P4', 'P4-01', 'estado.json');
    const curso = await leerJson<EstadoCapturado>(id!, 'P4', 'P4-03', 'estado.json');
    expect([formulario.requiereSesion, curso.requiereSesion]).toEqual([false, true]);
    expect(curso.direccion).toBe(`${portal.origen}/curso`);
    expect(curso.violaciones.map(({ regla }) => regla)).toContain('image-alt');

    expect(portal.pedidos.filter((pedido) => pedido === 'POST /entrar')).toHaveLength(1);
    expect(portal.sesiones.size).toBe(0);
  });

  it('no guarda la pantalla de inicio de sesión como si fuera del flujo', async () => {
    await writeFile(join(copia, '.env'), VARIABLES);
    const { inicio } = declararFlujos(portal.origen);
    inicio.pasos.push({
      id: 'P4-04',
      descripcion: 'Sesión perdida',
      accion: { tipo: 'navegar', direccion: `${portal.origen}/login?errorcode=4` },
      esperar: { selector: 'form' },
    });
    await declarar([inicio]);
    const { codigo, salida } = await ejecutar('auditar', '--flujo', 'P4');
    expect(codigo).toBe(1);
    expect(salida).toContain('la sesión del portal «ecampus» caducó en el paso P4-04');
    await exigirSinContrasena(salida);
    const [id] = await leerEjecuciones();
    expect(await readdir(join(copia, 'resultados', id!, 'P4'))).toEqual([
      'P4-01',
      'P4-02',
      'P4-03',
    ]);
    expect((await leerJson<Ejecucion>(id!, 'ejecucion.json')).finalizadaEn).toBeNull();
  });

  it('descarta la pantalla si la sesión se pierde mientras se la audita', async () => {
    await writeFile(join(copia, '.env'), VARIABLES);
    portal.mostrarEnLasNotas(`<script>
      let cargado;
      Object.defineProperty(window, 'axe', {
        configurable: true,
        get: () => cargado && { ...cargado, runPartial: () => new Promise(() => {}) },
        set: (axe) => {
          cargado = axe;
          location.href = '/login?errorcode=4';
        },
      });
    </script>`);
    const { codigo, salida } = await ejecutar('auditar', '--flujo', 'P5');
    expect(codigo).toBe(1);
    expect(salida).toContain('la sesión del portal «ecampus» caducó en el paso P5-01');
    const [id] = await leerEjecuciones();
    expect(await readdir(join(copia, 'resultados', id!, 'P5')).catch(() => [])).toEqual([]);
  });

  it('oculta el curso en un error de navegación y cierra la sesión', async () => {
    await writeFile(join(copia, '.env'), VARIABLES);
    const { inicio } = declararFlujos(portal.origen);
    inicio.pasos[2]!.accion = { tipo: 'navegar', direccion: 'http://127.0.0.1:1/?id={curso}' };
    await declarar([inicio]);
    const { codigo, salida } = await ejecutar('auditar', '--flujo', 'P4');
    expect(codigo).toBe(1);
    expect(salida).toContain('id=[UAA_CURSO_ID]');
    expect(salida).not.toContain(CURSO);
    expect(portal.sesiones.size).toBe(0);
  });

  it('no muestra fragmentos de la página en un error con la sesión abierta', async () => {
    await writeFile(join(copia, '.env'), VARIABLES);
    const { notas } = declararFlujos(portal.origen);
    notas.pasos.push({
      id: 'P5-02',
      descripcion: 'Control ambiguo',
      accion: { tipo: 'clic', rol: 'link', patron: 'Alumno.*' },
      esperar: { selector: '#notas' },
    });
    await declarar([notas]);
    const { codigo, salida } = await ejecutar('auditar', '--flujo', 'P5');
    expect(codigo).toBe(1);
    expect(salida).toContain('strict mode violation');
    expect(salida).not.toContain('Apellido-Falso');
    expect(portal.sesiones.size).toBe(0);
  });

  it('no espera ni empieza si faltan variables y la terminal no es interactiva', async () => {
    const { codigo, salida } = await ejecutar('auditar', '--todos');
    expect(codigo).toBe(1);
    expect(salida).toContain(
      'faltan variables en el archivo .env: UAA_USUARIO, UAA_CONTRASENA, UAA_CURSO_ID',
    );
    expect(portal.pedidos).toEqual([]);
    expect(await leerEjecuciones()).toEqual([]);
  });

  it('audita los flujos públicos sin ninguna variable', async () => {
    const { codigo, salida } = await ejecutar('auditar', '--flujo', 'P3');
    expect(codigo, salida).toBe(0);
    expect(portal.pedidos).toEqual(['GET /']);
  });

  it.each([
    [['auditar'], 'Uso:'],
    [['auditar', '--todos', '--flujo', 'P3'], 'Uso:'],
    [['probar-sesion', '--todos'], 'Uso:'],
    [['auditar', '--flujo', 'P3', '--flujo', 'P7'], '«P7» no está declarado'],
    [['auditar', '--portal', 'otro'], '«otro» no existe'],
    [['auditar', '--portal', 'uaapp-web'], 'no tiene flujos declarados'],
  ])('rechaza %j', async (argumentos, mensaje) => {
    const { codigo, salida } = await ejecutar(...argumentos);
    expect(codigo).toBe(1);
    expect(salida).toContain(mensaje);
  });
});

describe('probar-sesion', { timeout: 30_000 }, () => {
  it('inicia y cierra la sesión sin auditar ni guardar nada', async () => {
    await writeFile(join(copia, '.env'), VARIABLES);
    const { codigo, salida } = await ejecutar('probar-sesion', '--portal', 'ecampus');
    expect(codigo, salida).toBe(0);
    expect(salida.trim().split('\n')).toEqual([
      'Sesión iniciada en el portal «ecampus»',
      'Sesión cerrada en el portal «ecampus»',
    ]);
    expect(await leerEjecuciones()).toEqual([]);
    expect(portal.sesiones.size).toBe(0);
  });
});
