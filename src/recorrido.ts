import { setTimeout as pausar } from 'node:timers/promises';
import type { ElementHandle, JSHandle, Locator, Page } from 'playwright';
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
const SELECTOR_ACCIONABLE = [
  'a[href]',
  'button',
  'input',
  'select',
  'summary',
  'textarea',
  ...ROLES_ACCIONABLES.map((rol) => `[role="${rol}"]`),
].join();
const LIMITE_PARA_FIJAR_EL_CONTROL = 30_000;
const FORMAS_DE_CONTROL = [
  ['rol', 'nombre'],
  ['rol', 'patron'],
  ['selector', 'posicion', 'motivo'],
];
const FORMAS_DE_PROHIBIDO = [['patron'], ['selector']];

type Hallazgo = 'prohibido' | 'marco' | null;

interface Vigilancia {
  alEmpezar: Hallazgo;
  terminar: () => Hallazgo;
}

type NombreProhibido = Exclude<ControlProhibido, { selector: string }>;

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
  const elemento = await fijarElemento(ubicarControl(ambito, control));
  const vigilancia = await vigilarElemento(pagina, elemento, controlesProhibidos);
  let hallazgo = await vigilancia.evaluate(({ alEmpezar }) => alEmpezar);
  try {
    if (!hallazgo) await elemento.click();
  } finally {
    hallazgo ??= await vigilancia.evaluate(({ terminar }) => terminar()).catch(() => null);
  }
  if (hallazgo === 'prohibido') throw errorDeProhibido(control);
  if (hallazgo === 'marco') {
    throw new Error(
      `el control ${describirControl(control)} contiene un marco, que no se puede comprobar, y no se acciona`,
    );
  }
}

async function fijarElemento(ubicado: Locator): Promise<ElementHandle<Element>> {
  const limite = Date.now() + LIMITE_PARA_FIJAR_EL_CONTROL;
  while (true) {
    await ubicado.waitFor({ state: 'visible' });
    const elemento = (await ubicado.elementHandle())!;
    try {
      await elemento.waitForElementState('enabled');
      await elemento.waitForElementState('stable');
      return elemento;
    } catch (error) {
      const sigueEnLaPagina = await elemento.evaluate(({ isConnected }) => isConnected);
      if (sigueEnLaPagina || Date.now() > limite) throw error;
    }
  }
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

async function vigilarElemento(
  pagina: Page,
  objetivo: ElementHandle<Element>,
  controlesProhibidos: ControlProhibido[],
): Promise<JSHandle<Vigilancia>> {
  const nombres = controlesProhibidos.filter(
    (prohibido): prohibido is NombreProhibido => !esPorSelector(prohibido),
  );
  const selectores = controlesProhibidos.filter(esPorSelector);
  const buscar = (localizadores: Locator[]) =>
    localizadores
      .reduce((unidos, otro) => unidos.or(otro), pagina.locator(':not(*)'))
      .elementHandles() as Promise<ElementHandle<Element>[]>;
  const porRol = await buscar(ubicarPorRol(pagina, nombres));
  const porSelector = await buscar(selectores.map(({ selector }) => pagina.locator(selector)));
  return pagina.evaluateHandle(vigilarEnLaPagina, {
    objetivo,
    candidatos: [...porRol, ...porSelector],
    nombres: nombres.map(expresionDeProhibido),
    accionables: SELECTOR_ACCIONABLE,
  });
}

function ubicarPorRol(pagina: Page, nombres: NombreProhibido[]): Locator[] {
  const exactos = nombres.filter((nombre) => typeof nombre === 'string').map(patronDeProhibido);
  const patrones = nombres.filter((nombre) => typeof nombre === 'object').map(patronDeProhibido);
  return [...(exactos.length > 0 ? [exactos.join('|')] : []), ...patrones].flatMap((patron) =>
    ROLES_ACCIONABLES.flatMap((rol) =>
      [false, true].map((includeHidden) =>
        pagina.getByRole(rol, { name: anclarProhibido(patron), includeHidden }),
      ),
    ),
  );
}

function vigilarEnLaPagina({
  objetivo: elegido,
  candidatos,
  nombres,
  accionables,
}: {
  objetivo: Element;
  candidatos: Element[];
  nombres: RegExp[];
  accionables: string;
}): Vigilancia {
  const eventos = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'];

  const subir = (elemento: Element): Element[] => {
    const cadena: Element[] = [];
    let actual: Node | null = elemento;
    while (actual) {
      if (actual instanceof Element) {
        cadena.push(actual);
        actual = actual.assignedSlot ?? actual.parentNode;
      } else {
        actual = actual instanceof ShadowRoot ? actual.host : null;
      }
    }
    return cadena;
  };

  const bajar = (elemento: Element): Element[] => {
    const vistos = new Set([elemento]);
    for (const visto of vistos) {
      const hijos = [
        ...(visto.shadowRoot?.children ?? []),
        ...visto.children,
        ...(visto instanceof HTMLSlotElement ? visto.assignedElements() : []),
      ];
      for (const hijo of hijos) vistos.add(hijo);
    }
    return [...vistos];
  };

  const leerTexto = (elemento: Element | null): string | null =>
    elemento instanceof HTMLElement ? elemento.innerText : (elemento?.textContent ?? null);

  const leerNombres = (elemento: Element): string[] => {
    const raiz = elemento.getRootNode() as Document | ShadowRoot;
    const referencias = elemento.getAttribute('aria-labelledby')?.trim().split(/\s+/) ?? [];
    const esBoton =
      elemento instanceof HTMLInputElement && /^(button|submit|reset)$/.test(elemento.type);
    return [
      leerTexto(elemento),
      ...['aria-label', 'title', 'alt'].map((atributo) => elemento.getAttribute(atributo)),
      referencias.map((id) => leerTexto(raiz.querySelector(`#${CSS.escape(id)}`))).join(' '),
      ...(elemento instanceof HTMLInputElement ? [...(elemento.labels ?? [])].map(leerTexto) : []),
      esBoton ? elemento.value : null,
    ].flatMap((nombre) => {
      const normalizado = nombre
        ?.replace(/[\u200b\u00ad]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return normalizado ? [normalizado] : [];
    });
  };

  const esAccionable = (elemento: Element): boolean =>
    elemento.matches(accionables) || Boolean(elemento.shadowRoot?.querySelector(accionables));

  const tieneNombrePropio = (elemento: Element): boolean =>
    bajar(elemento).some((parte) =>
      leerNombres(parte).some((nombre) => /[\p{L}\p{N}]/u.test(nombre)),
    );

  const contenedoresQueLoNombran = (elemento: Element): Element[] => {
    const relacionados = new Set([...subir(elemento), ...bajar(elemento)]);
    const contenedores: Element[] = [];
    let control: Element | null = null;
    for (const contenedor of subir(elemento)) {
      const esAnfitrion: boolean =
        control !== null && contenedor.shadowRoot === control.getRootNode();
      if (control && !esAnfitrion) continue;
      const tieneOtroControl = bajar(contenedor).some(
        (parte) => !relacionados.has(parte) && esAccionable(parte),
      );
      if (tieneOtroControl) break;
      contenedores.push(contenedor);
      if (esAccionable(contenedor) && tieneNombrePropio(contenedor)) control = contenedor;
    }
    return contenedores;
  };

  const examinar = (): Hallazgo => {
    const objetivos = new Set([elegido]);
    const relacionados = new Set<Element>();
    for (const objetivo of objetivos) {
      for (const elemento of [...subir(objetivo), ...bajar(objetivo)]) {
        relacionados.add(elemento);
        if (elemento instanceof HTMLLabelElement && elemento.control)
          objetivos.add(elemento.control);
      }
    }
    if (candidatos.some((candidato) => relacionados.has(candidato))) return 'prohibido';

    const partes = [...objetivos].flatMap(bajar);
    const nombrados = new Set([...partes, ...[...objetivos].flatMap(contenedoresQueLoNombran)]);
    const esProhibido = (elemento: Element) =>
      leerNombres(elemento).some((nombre) => nombres.some((expresion) => expresion.test(nombre)));
    if ([...nombrados].some(esProhibido)) return 'prohibido';
    return partes.some((parte) => parte.matches('iframe, frame, object, embed')) ? 'marco' : null;
  };

  let bloqueado: Hallazgo = null;
  const bloquear = (evento: Event) => {
    bloqueado ??= examinar();
    if (!bloqueado) return;
    evento.preventDefault();
    evento.stopImmediatePropagation();
  };
  const terminar = () => {
    for (const evento of eventos) removeEventListener(evento, bloquear, true);
    return bloqueado;
  };

  const alEmpezar = examinar();
  if (!alEmpezar) for (const evento of eventos) addEventListener(evento, bloquear, true);
  return { alEmpezar, terminar };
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
  if (esPorSelector(prohibido)) {
    return 'selector' in control && control.selector.trim() === prohibido.selector.trim();
  }
  if ('nombre' in control)
    return expresionDeProhibido(prohibido).test(normalizarNombre(control.nombre));
  if ('selector' in control) return false;
  return typeof prohibido === 'string'
    ? new RegExp(`^(?:${control.patron})$`, 'i').test(normalizarNombre(prohibido))
    : control.patron === prohibido.patron;
}

function errorDeProhibido(control: Control): Error {
  return new Error(`el control ${describirControl(control)} está prohibido y no se acciona`);
}

function esPorSelector(prohibido: ControlProhibido): prohibido is { selector: string } {
  return typeof prohibido === 'object' && 'selector' in prohibido;
}

function expresionDeProhibido(prohibido: NombreProhibido): RegExp {
  return anclarProhibido(patronDeProhibido(prohibido));
}

function anclarProhibido(patron: string): RegExp {
  return new RegExp(`^(?:${patron})$`, 'i');
}

function patronDeProhibido(prohibido: NombreProhibido): string {
  return typeof prohibido === 'string'
    ? normalizarNombre(prohibido).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    : normalizarNombre(prohibido.patron);
}

function normalizarNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ');
}

function exigirControlBienDeclarado(paso: Paso, control: Control): void {
  if (!tieneUnaSolaForma(control, FORMAS_DE_CONTROL)) {
    throw new Error(
      `el paso ${paso.id} debe señalar cada control de una sola forma: rol y nombre, rol y patrón, o selector, posición y motivo`,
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
  if (typeof prohibido === 'string') return exigirTexto(paso, 'nombre', prohibido);
  if (!tieneUnaSolaForma(prohibido, FORMAS_DE_PROHIBIDO)) {
    throw new Error(
      `el paso ${paso.id} debe declarar cada control prohibido de una sola forma: nombre, patrón o selector`,
    );
  }
  if ('patron' in prohibido) exigirPatron(paso, prohibido.patron);
  else exigirTexto(paso, 'selector', prohibido.selector);
}

function tieneUnaSolaForma(declarado: object, formas: string[][]): boolean {
  const campos = Object.keys(declarado)
    .filter((campo) => campo !== 'tipo')
    .sort()
    .join();
  return formas.some((forma) => forma.toSorted().join() === campos);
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
