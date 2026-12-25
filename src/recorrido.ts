import { setTimeout as pausar } from 'node:timers/promises';
import type { Locator, Page } from 'playwright';
import type { CarruselDeclarado, Control, Flujo, Paso } from './tipos.ts';

const INTENTOS_POR_DIAPOSITIVA = 5;
const LIMITE_CAMBIO_DE_DIAPOSITIVA = 10_000;
const INTERVALO_DE_CONSULTA = 50;

export function validarFlujo(flujo: Flujo): void {
  for (const [indice, paso] of flujo.pasos.entries()) {
    exigirSelectorDeRenderizado(paso);
    exigirPrefijosDistintos(paso);
    const prohibidos = [
      ...(flujo.pasos[indice - 1]?.controlesProhibidos ?? []),
      ...(paso.controlesProhibidos ?? []),
    ];
    for (const control of controlesQueAcciona(paso)) exigirControlPermitido(control, prohibidos);
  }
}

export async function* recorrerFlujo(
  pagina: Page,
  flujo: Flujo,
  pausaMilisegundos: number,
): AsyncGenerator<Paso> {
  validarFlujo(flujo);
  for (const [indice, paso] of flujo.pasos.entries()) {
    if (indice > 0) await pausar(pausaMilisegundos);
    await ejecutarPaso(pagina, paso);
    yield paso;
    if (paso.ultimoPermitido) return;
  }
}

export async function ejecutarPaso(pagina: Page, paso: Paso): Promise<void> {
  const { accion } = paso;
  const selectorDeRenderizado = exigirSelectorDeRenderizado(paso);

  switch (accion.tipo) {
    case 'navegar': {
      const respuesta = await pagina.goto(accion.direccion, { waitUntil: 'load' });
      if (respuesta && !respuesta.ok()) {
        throw new Error(`el paso ${paso.id} respondió con el código HTTP ${respuesta.status()}`);
      }
      break;
    }
    case 'clic':
      await accionarControl(pagina, accion, paso.controlesProhibidos);
      break;
    case 'esperar':
      await esperarVisible(pagina, accion.selector);
      break;
  }

  await esperarVisible(pagina, selectorDeRenderizado);
  if (paso.esperar.milisegundos) await pausar(paso.esperar.milisegundos);
}

export async function recorrerCarrusel<T>(
  pagina: Page,
  carrusel: CarruselDeclarado,
  controlesProhibidos: string[] | undefined,
  procesar: (diapositiva: Locator, indice: number) => Promise<T>,
): Promise<T[]> {
  const zona = pagina.locator(carrusel.zona);
  const diapositivas = zona.locator(carrusel.diapositiva);
  const cantidad = await diapositivas.count();
  const procesadas = new Map<number, T>();
  const intentosPermitidos = cantidad * INTENTOS_POR_DIAPOSITIVA;

  for (let intento = 0; procesadas.size < cantidad; intento += 1) {
    if (intento === intentosPermitidos) {
      throw new Error(
        `el carrusel «${carrusel.zona}» no se pudo recorrer completo: ${procesadas.size} de ${cantidad} diapositivas`,
      );
    }
    const indice = await esperarDiapositiva(diapositivas);
    if (procesadas.has(indice)) {
      await accionarControl(zona, carrusel.avanzar, controlesProhibidos);
      await esperarDiapositiva(diapositivas, indice);
      continue;
    }
    const [proceso] = await Promise.allSettled([procesar(diapositivas.nth(indice), indice)]);
    const visibles = await indicesVisibles(diapositivas);
    if (visibles.length !== 1 || visibles[0] !== indice) continue;
    if (proceso.status === 'rejected') throw proceso.reason;
    procesadas.set(indice, proceso.value);
  }

  return [...procesadas].sort(([a], [b]) => a - b).map(([, resultado]) => resultado);
}

async function accionarControl(
  ambito: Page | Locator,
  control: Control,
  controlesProhibidos: string[] = [],
): Promise<void> {
  exigirControlPermitido(control, controlesProhibidos);
  await ambito.getByRole(control.rol, { name: control.nombre, exact: true }).click();
}

async function esperarVisible(pagina: Page, selector: string): Promise<void> {
  await pagina.locator(selector).first().waitFor({ state: 'visible' });
}

async function esperarDiapositiva(diapositivas: Locator, anterior?: number): Promise<number> {
  const limite = Date.now() + LIMITE_CAMBIO_DE_DIAPOSITIVA;
  let visibles: number[] = [];
  while (Date.now() < limite) {
    visibles = await indicesVisibles(diapositivas);
    const [indice] = visibles;
    if (indice !== undefined && visibles.length === 1 && indice !== anterior) {
      if (!(await estaEnTransicion(diapositivas.nth(indice)))) return indice;
    }
    await pausar(INTERVALO_DE_CONSULTA);
  }
  const posiciones = visibles.map((indice) => indice + 1).join(', ') || 'ninguna';
  throw new Error(
    `el carrusel no llegó a mostrar una única diapositiva nueva (visibles al final: ${posiciones})`,
  );
}

async function indicesVisibles(diapositivas: Locator): Promise<number[]> {
  return diapositivas.evaluateAll((elementos) =>
    elementos.flatMap((elemento, indice) =>
      elemento.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? [indice] : [],
    ),
  );
}

async function estaEnTransicion(diapositiva: Locator): Promise<boolean> {
  return diapositiva.evaluate((elemento) =>
    elemento.getAnimations().some((animacion) => animacion instanceof CSSTransition),
  );
}

function controlesQueAcciona(paso: Paso): Control[] {
  const avances = (paso.componentes ?? []).flatMap((componente) =>
    componente.tipo === 'carrusel' ? [componente.avanzar] : [],
  );
  return paso.accion.tipo === 'clic' ? [paso.accion, ...avances] : avances;
}

function exigirControlPermitido(control: Control, controlesProhibidos: string[]): void {
  if (controlesProhibidos.map(normalizarNombre).includes(normalizarNombre(control.nombre))) {
    throw new Error(`el control «${control.nombre}» está prohibido y no se acciona`);
  }
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
}

function exigirPrefijosDistintos(paso: Paso): void {
  const prefijos = (paso.componentes ?? []).map((componente) => componente.prefijo);
  if (new Set(prefijos).size < prefijos.length) {
    throw new Error(`el paso ${paso.id} repite un prefijo de componente`);
  }
}

function exigirSelectorDeRenderizado(paso: Paso): string {
  const selector = paso.esperar?.selector?.trim();
  if (!selector) {
    throw new Error(
      `el paso ${paso.id} no declara «esperar.selector», la condición que prueba que el estado está renderizado`,
    );
  }
  return selector;
}
