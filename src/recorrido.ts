import { setTimeout as pausar } from 'node:timers/promises';
import type { ElementHandle, Locator, Page } from 'playwright';
import type { Accion, CarruselDeclarado, Control, ControlProhibido, Flujo, Paso } from './tipos.ts';

const INTENTOS_POR_DIAPOSITIVA = 5;
const LIMITE_CAMBIO_DE_DIAPOSITIVA = 10_000;
const INTERVALO_DE_CONSULTA = 50;
const ROLES_ACCIONABLES = [
  'button',
  'checkbox',
  'combobox',
  'link',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'option',
  'radio',
  'switch',
  'tab',
  'treeitem',
] as const;

export function validarFlujo(flujo: Flujo): void {
  for (const indice of flujo.pasos.keys()) {
    const paso = reunirProhibidos(flujo, indice);
    exigirSelectorDeRenderizado(paso);
    exigirPrefijosDistintos(paso);
    for (const prohibido of paso.controlesProhibidos) exigirProhibidoBienDeclarado(paso, prohibido);
    for (const control of controlesQueAcciona(paso)) {
      exigirControlBienDeclarado(paso, control);
      exigirControlPermitido(control, paso.controlesProhibidos);
    }
  }
}

export async function* recorrerFlujo(
  pagina: Page,
  flujo: Flujo,
  pausaMilisegundos: number,
): AsyncGenerator<Paso> {
  validarFlujo(flujo);
  for (const indice of flujo.pasos.keys()) {
    const paso = reunirProhibidos(flujo, indice);
    if (indice > 0) await pausar(pausaMilisegundos);
    await ejecutarPaso(pagina, paso, pausaMilisegundos);
    yield paso;
    if (paso.ultimoPermitido) return;
  }
}

export async function ejecutarPaso(pagina: Page, paso: Paso, pausaMilisegundos = 0): Promise<void> {
  const selectorDeRenderizado = exigirSelectorDeRenderizado(paso);

  for (const accion of paso.accionesSinAuditar ?? []) {
    await realizarAccion(pagina, paso, accion);
    await pausar(pausaMilisegundos);
  }
  await realizarAccion(pagina, paso, paso.accion);

  await esperarVisible(pagina, selectorDeRenderizado);
  if (paso.esperar.milisegundos) await pausar(paso.esperar.milisegundos);
}

export async function recorrerCarrusel<T>(
  pagina: Page,
  carrusel: CarruselDeclarado,
  controlesProhibidos: ControlProhibido[] | undefined,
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
      await accionarControl(pagina, carrusel.avanzar, controlesProhibidos, zona);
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

export function describirControl(control: Control): string {
  if ('nombre' in control) return `«${control.nombre}»`;
  if ('patron' in control) return `con el patrón «${control.patron}»`;
  const posicion =
    control.posicion === 'ultimo' ? 'última posición' : `posición ${control.posicion}`;
  return `«${control.selector}» en la ${posicion}`;
}

async function realizarAccion(pagina: Page, paso: Paso, accion: Accion): Promise<void> {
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
}

async function accionarControl(
  pagina: Page,
  control: Control,
  controlesProhibidos: ControlProhibido[] = [],
  ambito: Page | Locator = pagina,
): Promise<void> {
  exigirControlPermitido(control, controlesProhibidos);
  const ubicado = ubicarControl(ambito, control);
  await ubicado.waitFor({ state: 'visible' });
  const elemento = await ubicado.elementHandle();
  if (!elemento) throw new Error(`el control ${describirControl(control)} ya no está en la página`);
  await elemento.waitForElementState('enabled');
  await elemento.waitForElementState('stable');
  await exigirElementoPermitido(pagina, elemento, control, controlesProhibidos);
  await elemento.click();
}

function ubicarControl(ambito: Page | Locator, control: Control): Locator {
  if ('nombre' in control) {
    return ambito.getByRole(control.rol, { name: control.nombre, exact: true });
  }
  if ('patron' in control) {
    return ambito.getByRole(control.rol, { name: new RegExp(`^(?:${control.patron})$`) });
  }
  const encontrados = ambito.locator(control.selector);
  return control.posicion === 'ultimo' ? encontrados.last() : encontrados.nth(control.posicion - 1);
}

async function exigirElementoPermitido(
  pagina: Page,
  elemento: ElementHandle<Element>,
  control: Control,
  controlesProhibidos: ControlProhibido[],
): Promise<void> {
  const coincidencias = await Promise.all(
    controlesProhibidos.map((prohibido) =>
      ubicarProhibidos(pagina, prohibido).evaluateAll((prohibidos, objetivo) => {
        const contiene = (contenedor: Node, contenido: Node): boolean => {
          let actual: Node | null = contenido;
          while (actual && actual !== contenedor) {
            if (actual instanceof ShadowRoot) actual = actual.host;
            else actual = (actual instanceof Element && actual.assignedSlot) || actual.parentNode;
          }
          return actual === contenedor;
        };
        return prohibidos.some(
          (candidato) => contiene(candidato, objetivo) || contiene(objetivo, candidato),
        );
      }, elemento),
    ),
  );
  if (coincidencias.includes(true)) throw errorDeProhibido(control);
}

function ubicarProhibidos(pagina: Page, prohibido: ControlProhibido): Locator {
  if (typeof prohibido === 'object' && 'selector' in prohibido) {
    return pagina.locator(prohibido.selector);
  }
  const nombre = expresionDeProhibido(prohibido);
  return [
    ...ROLES_ACCIONABLES.flatMap((rol) =>
      [false, true].map((includeHidden) => pagina.getByRole(rol, { name: nombre, includeHidden })),
    ),
    pagina.getByLabel(nombre),
    pagina.getByTitle(nombre),
  ].reduce((unidos, otro) => unidos.or(otro), pagina.getByText(nombre));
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

function reunirProhibidos(
  flujo: Flujo,
  indice: number,
): Paso & Required<Pick<Paso, 'controlesProhibidos'>> {
  const paso = flujo.pasos[indice]!;
  return {
    ...paso,
    controlesProhibidos: [
      ...(flujo.controlesProhibidos ?? []),
      ...(flujo.pasos[indice - 1]?.controlesProhibidos ?? []),
      ...(paso.controlesProhibidos ?? []),
    ],
  };
}

function controlesQueAcciona(paso: Paso): Control[] {
  const clics = [...(paso.accionesSinAuditar ?? []), paso.accion].filter(
    (accion) => accion.tipo === 'clic',
  );
  const avances = (paso.componentes ?? []).flatMap((componente) =>
    componente.tipo === 'carrusel' ? [componente.avanzar] : [],
  );
  return [...clics, ...avances];
}

function exigirControlPermitido(control: Control, controlesProhibidos: ControlProhibido[]): void {
  if (controlesProhibidos.some((prohibido) => declaraLoMismo(control, prohibido))) {
    throw errorDeProhibido(control);
  }
}

function declaraLoMismo(control: Control, prohibido: ControlProhibido): boolean {
  if (typeof prohibido === 'object' && 'selector' in prohibido) {
    return 'selector' in control && control.selector.trim() === prohibido.selector.trim();
  }
  if ('nombre' in control) return expresionDeProhibido(prohibido).test(control.nombre);
  if ('selector' in control) return false;
  return typeof prohibido === 'string'
    ? new RegExp(`^(?:${control.patron})$`, 'i').test(normalizarNombre(prohibido))
    : control.patron === prohibido.patron;
}

function errorDeProhibido(control: Control): Error {
  return new Error(`el control ${describirControl(control)} está prohibido y no se acciona`);
}

function expresionDeProhibido(prohibido: string | { patron: string }): RegExp {
  const patron =
    typeof prohibido === 'string'
      ? normalizarNombre(prohibido)
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          .replaceAll(' ', '\\s+')
      : prohibido.patron;
  return new RegExp(`^\\s*(?:${patron})\\s*$`, 'is');
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ');
}

function exigirControlBienDeclarado(paso: Paso, control: Control): void {
  const formas = ['nombre', 'patron', 'selector'].filter((forma) => forma in control);
  if (formas.length !== 1) {
    throw new Error(
      `el paso ${paso.id} debe señalar cada control de una sola forma: por nombre, por patrón o por selector`,
    );
  }
  if ('nombre' in control) return exigirTexto(paso, 'nombre', control.nombre);
  if ('patron' in control) return exigirPatron(paso, control.patron);
  exigirTexto(paso, 'selector', control.selector);
  exigirTexto(paso, 'motivo', control.motivo);
  const { posicion } = control;
  if (posicion !== 'ultimo' && !(Number.isInteger(posicion) && posicion >= 1)) {
    throw new Error(
      `el paso ${paso.id} declara una posición que no es «ultimo» ni un entero desde 1`,
    );
  }
}

function exigirProhibidoBienDeclarado(paso: Paso, prohibido: ControlProhibido): void {
  if (typeof prohibido === 'string') exigirTexto(paso, 'nombre', prohibido);
  else if ('patron' in prohibido) exigirPatron(paso, prohibido.patron);
  else exigirTexto(paso, 'selector', prohibido.selector);
}

function exigirPatron(paso: Paso, patron: string): void {
  exigirTexto(paso, 'patron', patron);
  try {
    new RegExp(patron);
  } catch {
    throw new Error(`el paso ${paso.id} declara un patrón que no es válido: «${patron}»`);
  }
}

function exigirTexto(paso: Paso, campo: string, texto: string): void {
  if (!texto?.trim()) throw new Error(`el paso ${paso.id} declara un control con «${campo}» vacío`);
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
