import { execFileSync, spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

const RAIZ = resolve(import.meta.dirname, '..');
const GANCHO = join(RAIZ, '.vite-hooks/pre-commit');
const REVISION_SIMULADA = 'se llegó a la revisión de secretos';

let repositorio: string;
let entorno: NodeJS.ProcessEnv;

beforeEach(async () => {
  repositorio = await mkdtemp(join(tmpdir(), 'gancho-'));
  const programas = join(repositorio, 'programas');
  await mkdir(programas);
  await writeFile(join(programas, 'vp'), `#!/bin/sh\necho "${REVISION_SIMULADA}"\n`);
  await chmod(join(programas, 'vp'), 0o755);
  const sinGit = Object.entries(process.env).filter(([nombre]) => !nombre.startsWith('GIT_'));
  entorno = {
    ...Object.fromEntries(sinGit),
    PATH: [programas, process.env.PATH].join(delimiter),
  };
  execFileSync('git', ['init', '--quiet'], { cwd: repositorio, env: entorno });
});

afterEach(async () => {
  await rm(repositorio, { recursive: true });
});

async function preparar(contenido: string, archivo = '.env.example'): Promise<void> {
  await writeFile(join(repositorio, archivo), contenido);
  execFileSync('git', ['add', '--force', archivo], { cwd: repositorio, env: entorno });
}

function ejecutarGancho(): { codigo: number | null; salida: string } {
  const { status, stdout, stderr } = spawnSync('/bin/sh', ['-e', GANCHO], {
    cwd: repositorio,
    env: entorno,
    encoding: 'utf8',
  });
  return { codigo: status, salida: stdout + stderr };
}

describe('gancho de pre-commit con .env.example', () => {
  it.each([
    ['sin comillas', 'UAA_CONTRASENA=clave-falsa'],
    ['entre comillas simples', "UAA_CONTRASENA='clave-falsa'"],
    ['entre comillas dobles', 'UAA_CONTRASENA="clave-falsa"'],
    ['con espacios y export', '  export UAA_CONTRASENA = clave-falsa'],
    ['en varias líneas', "UAA_CONTRASENA='\nclave-falsa\n'"],
    ['con un signo igual', 'UAA_CONTRASENA==clave-falsa'],
    ['en un comentario de la misma línea', 'UAA_CONTRASENA= # clave-falsa'],
    ['repetida, si la última está vacía', 'UAA_CONTRASENA=clave-falsa\nUAA_CONTRASENA='],
    ['con saltos de línea de Windows', '# Nota\r\nUAA_CONTRASENA=clave-falsa\r\n'],
    ['hecha solo de espacios', "UAA_CONTRASENA='  '"],
  ])('rechaza una variable con valor %s', async (_caso, contenido) => {
    await preparar(`# Ejemplo\nUAA_USUARIO=\n${contenido}\n`);
    const { codigo, salida } = ejecutarGancho();
    expect(codigo).toBe(1);
    expect(salida).toContain('estas variables tienen un valor:\nUAA_CONTRASENA\nDéjalas vacías');
    expect(salida).not.toContain('clave-falsa');
    expect(salida).not.toContain('UAA_USUARIO');
    expect(salida).not.toContain(REVISION_SIMULADA);
  });

  it.each([
    ['\n', '# Usuario: cópialo en .env\nUAA_USUARIO=\n\nUAA_CONTRASENA=\'\'\nUAA_CURSO_ID=""\n'],
    ['\r\n', "# A=1\r\nUAA_USUARIO= \r\nUAA_CONTRASENA=''\r\n"],
  ])('acepta variables vacías o con comillas vacías, con saltos %j', async (_salto, contenido) => {
    await preparar(contenido);
    const { codigo, salida } = ejecutarGancho();
    expect(codigo, salida).toBe(0);
    expect(salida).toContain(REVISION_SIMULADA);
  });

  it('acepta el archivo de ejemplo de este repositorio', async () => {
    await preparar(await readFile(join(RAIZ, '.env.example'), 'utf8'));
    expect(ejecutarGancho().codigo).toBe(0);
  });

  it('revisa lo preparado para el commit, no el archivo del disco', async () => {
    await preparar('UAA_USUARIO=alumno-falso\n');
    await writeFile(join(repositorio, '.env.example'), 'UAA_USUARIO=\n');
    expect(ejecutarGancho().codigo).toBe(1);
  });

  it('sigue rechazando .env aunque no tenga valores', async () => {
    await preparar('UAA_USUARIO=\n', '.env');
    const { codigo, salida } = ejecutarGancho();
    expect(codigo).toBe(1);
    expect(salida).toContain('Estos archivos no se suben al repositorio:\n.env');
  });
});
