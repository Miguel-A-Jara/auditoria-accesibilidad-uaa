import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PassThrough } from 'node:stream';
import { parseEnv } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';
import { leerConfiguracion, ocultarValores, type Variable } from '../src/configuracion.ts';

const TODAS: Variable[] = ['UAA_USUARIO', 'UAA_CONTRASENA', 'UAA_CURSO_ID'];
const VALORES = {
  UAA_USUARIO: 'alumno-falso',
  UAA_CONTRASENA: ' clave falsa ',
  UAA_CURSO_ID: '987654',
};

let carpeta: string;
let archivo: string;

beforeEach(async () => {
  carpeta = await mkdtemp(join(tmpdir(), 'configuracion-'));
  archivo = join(carpeta, 'variables-falsas');
});

afterEach(async () => {
  await rm(carpeta, { recursive: true });
});

function crearTerminal(esInteractiva: boolean) {
  const entrada = new PassThrough();
  const salida = new PassThrough();
  let mostrado = '';
  salida.on('data', (trozo) => (mostrado += String(trozo)));
  const contestar = async (pregunta: string, teclas: string) => {
    await expect.poll(() => mostrado).toContain(pregunta);
    entrada.write(teclas);
  };
  return { terminal: { entrada, salida, esInteractiva }, contestar, leer: () => mostrado };
}

describe('leerConfiguracion', () => {
  const { terminal } = crearTerminal(false);

  it('lee las variables del archivo', async () => {
    await writeFile(
      archivo,
      "UAA_USUARIO=alumno-falso\nUAA_CONTRASENA=' clave falsa '\nUAA_CURSO_ID=987654\nOTRA=1\n",
    );
    expect(await leerConfiguracion(TODAS, archivo, terminal, {})).toEqual(VALORES);
  });

  it('prefiere el entorno, salvo que la variable esté vacía', async () => {
    await writeFile(archivo, 'UAA_USUARIO=del-archivo\nUAA_CURSO_ID=1\n');
    const entorno = { UAA_USUARIO: '', UAA_CURSO_ID: '2' };
    expect(
      await leerConfiguracion(['UAA_USUARIO', 'UAA_CURSO_ID'], archivo, terminal, entorno),
    ).toEqual({ UAA_USUARIO: 'del-archivo', UAA_CURSO_ID: '2' });
  });

  it('no lee ni pide nada si no hace falta ninguna variable', async () => {
    expect(await leerConfiguracion([], archivo, terminal, { ...VALORES })).toEqual({});
  });

  it('nombra todas las que faltan si la terminal no es interactiva', async () => {
    await expect(
      leerConfiguracion(TODAS, archivo, terminal, { UAA_USUARIO: 'alumno-falso' }),
    ).rejects.toThrow('faltan variables en el archivo .env: UAA_CONTRASENA, UAA_CURSO_ID');
  });

  it('rechaza un valor mal escrito sin mostrarlo', async () => {
    const error: Error = await leerConfiguracion(TODAS, archivo, terminal, {
      ...VALORES,
      UAA_CURSO_ID: 'id=secreto',
    }).then(
      () => expect.unreachable(),
      (motivo) => motivo,
    );
    expect(error.message).toContain('UAA_CURSO_ID debe ser el número');
    expect(error.message).not.toContain('secreto');
  });

  it('pide juntas las que faltan y no muestra la contraseña', async () => {
    const { terminal: interactiva, contestar, leer } = crearTerminal(true);
    const lectura = leerConfiguracion(TODAS, archivo, interactiva, { UAA_CURSO_ID: '987654' });
    await contestar('Usuario de los portales: ', 'alumno-falso\r');
    await contestar('(no se muestra): ', 'clave-x\u007fsecreta\r');
    expect(await lectura).toEqual({ ...VALORES, UAA_CONTRASENA: 'clave-secreta' });
    expect(leer()).toContain('alumno-falso');
    expect(leer()).not.toMatch(/clave|secreta|\*/);
    expect(leer()).not.toContain('Número del curso');
  });

  it('no muestra lo que sobra al pegar varias líneas ni lo usa como respuesta', async () => {
    const { terminal: interactiva, contestar, leer } = crearTerminal(true);
    const lectura = leerConfiguracion(TODAS, archivo, interactiva, {});
    await contestar('Usuario de los portales: ', 'alumno-falso\rclave-pegada\rclave-pe');
    await contestar('(no se muestra): ', 'clave-secreta\rclave-secreta\rclave-se');
    await contestar('Número del curso de eCampus: ', '987654\r');
    expect(await lectura).toEqual({ ...VALORES, UAA_CONTRASENA: 'clave-secreta' });
    expect(leer()).toContain('alumno-falso');
    expect(leer()).toContain('987654');
    expect(leer()).not.toContain('clave');
  });

  it.each([
    ['se pulsa Ctrl+C', (entrada: PassThrough) => entrada.write('\u0003')],
    ['se cierra la entrada', (entrada: PassThrough) => entrada.end()],
  ])('termina con error si %s', async (_caso, cancelar) => {
    const { terminal: interactiva, leer } = crearTerminal(true);
    const lectura = leerConfiguracion(['UAA_CONTRASENA'], archivo, interactiva, {});
    const resultado = expect(lectura).rejects.toThrow('se canceló');
    await expect.poll(leer).toContain('(no se muestra): ');
    cancelar(interactiva.entrada);
    await resultado;
  });
});

describe('.env.example', () => {
  it('nombra todas las variables y no tiene ningún valor', async () => {
    const ejemplo = await readFile(resolve(import.meta.dirname, '../.env.example'), 'utf8');
    const variables = Object.entries(parseEnv(ejemplo));
    expect(variables.map(([nombre]) => nombre).sort()).toEqual(TODAS.toSorted());
    expect(variables.filter(([, valor]) => valor).map(([nombre]) => nombre)).toEqual([]);
  });
});

describe('ocultarValores', () => {
  it('reemplaza cada valor, también codificado en una dirección', () => {
    const configuracion = { UAA_CONTRASENA: 'a b&"c"', UAA_CURSO_ID: '987654' };
    const texto = 'fill("a b&"c"") fill("a b&\\"c\\"") ?p=a%20b%26%22c%22&id=987654';
    expect(ocultarValores(texto, configuracion)).toBe(
      'fill("[UAA_CONTRASENA]") fill("[UAA_CONTRASENA]") ?p=[UAA_CONTRASENA]&id=[UAA_CURSO_ID]',
    );
  });
});
