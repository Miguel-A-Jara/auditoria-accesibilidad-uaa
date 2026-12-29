import { setTimeout as pausar } from 'node:timers/promises';
import { type ElementHandle, errors, type JSHandle, type Locator, type Page } from 'playwright';
import type {
  Accion,
  CarruselDeclarado,
  Control,
  ControlProhibido,
  Flujo,
  Paso,
  PasoNoAlcanzado,
} from './tipos.ts';

const MARCADOR_DE_CURSO = '{curso}';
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
const MARGEN_ANTES_DE_DARLO_POR_VACIO = 5_000;
const LIMITE_DE_LA_VIGILANCIA = 2_000;
const FORMAS_DE_CONTROL = [
  ['rol', 'nombre'],
  ['rol', 'patron'],
  ['selector', 'posicion', 'motivo'],
];
const FORMAS_DE_PROHIBIDO = [['patron'], ['selector'], ['nombre', 'salvo']];

type Hallazgo = 'prohibido' | 'marco' | null;

interface Vigilancia {
  alEmpezar: Hallazgo;
  terminar: () => Hallazgo;
}

type NombreProhibido = Exclude<ControlProhibido, { selector: string }>;

export type PasoPreparado = Paso & Required<Pick<Paso, 'controlesProhibidos'>>;

export interface SesionDelRecorrido {
  iniciar: (controlesProhibidos: ControlProhibido[]) => Promise<void>;
  exigirVigente: (paso: Paso) => Promise<void>;
  exigirSoloLecturas: () => void;
  comprobarTrasLaEspera: () => Promise<void>;
}

export interface RecursosDelRecorrido {
  informar?: (mensaje: string) => void;
  alOmitir?: (omitido: PasoNoAlcanzado) => void;
  curso?: string;
  sesion?: SesionDelRecorrido;
}

export function validarFlujo(flujo: Flujo): void {
  for (const indice of flujo.pasos.keys()) {
    const paso = reunirProhibidos(flujo, indice);
    exigirSelectorDeRenderizado(paso);
    exigirSinDatosBienDeclarado(flujo, indice);
    exigirPrefijosDistintos(paso);
    exigirMarcadoresConocidos(paso);
    const origen = `el paso ${paso.id}`;
    for (const prohibido of paso.controlesProhibidos) {
      exigirProhibidoBienDeclarado(origen, prohibido);
    }
    for (const control of controlesQueAcciona(paso)) {
      exigirControlBienDeclarado(origen, control);
      exigirControlPermitido(control, paso.controlesProhibidos);
    }
  }
  exigirInicioDeSesionBienDeclarado(flujo);
}

export function iniciaSesion(flujo: Flujo): boolean {
  return flujo.pasos.some(({ accion }) => accion.tipo === 'iniciarSesion');
}

export function usaCurso(flujo: Flujo): boolean {
  return flujo.pasos.some((paso) =>
    direccionesDe(paso).some((direccion) => direccion.includes(MARCADOR_DE_CURSO)),
  );
}

export async function* recorrerFlujo(
  pagina: Page,
  flujo: Flujo,
  pausaMilisegundos: number,
  recursos: RecursosDelRecorrido = {},
): AsyncGenerator<PasoPreparado> {
  validarFlujo(flujo);
  const vacios = new Map<string, string>();
  for (const indice of flujo.pasos.keys()) {
    const paso = reunirProhibidos(flujo, indice);
    const faltante = paso.requiereDatosDe && vacios.get(paso.requiereDatosDe);
    if (faltante) {
      vacios.set(paso.id, faltante);
      recursos.informar?.(`Paso ${paso.id} no alcanzado: ${faltante}`);
      recursos.alOmitir?.({ flujo: flujo.codigo, paso: paso.id, motivo: faltante });
      if (paso.ultimoPermitido) return;
      continue;
    }
    if (indice > 0) await pausar(pausaMilisegundos);
    try {
      const motivo = await ejecutarPaso(pagina, paso, pausaMilisegundos, recursos);
      if (motivo) {
        vacios.set(paso.id, motivo);
        recursos.informar?.(`Paso ${paso.id} sin datos: ${motivo}`);
      }
    } catch (error) {
      if (error instanceof errors.TimeoutError) await recursos.sesion?.comprobarTrasLaEspera();
      throw error;
    } finally {
      await recursos.sesion?.exigirVigente(paso);
    }
    yield paso;
    if (paso.ultimoPermitido) return;
  }
}

export async function ejecutarPaso(
  pagina: Page,
  paso: Paso,
  pausaMilisegundos = 0,
  recursos: RecursosDelRecorrido = {},
): Promise<string | undefined> {
  const selectorDeRenderizado = exigirSelectorDeRenderizado(paso);

  for (const accion of paso.accionesSinAuditar ?? []) {
    await realizarAccion(pagina, paso, accion, recursos);
    await pausar(pausaMilisegundos);
    recursos.sesion?.exigirSoloLecturas();
  }
  await realizarAccion(pagina, paso, paso.accion, recursos);

  const { sinDatos, milisegundos, unico } = paso.esperar;
  let motivo: string | undefined;
  if (sinDatos) motivo = await esperarDatosOVacio(pagina, selectorDeRenderizado, sinDatos);
  else await esperarVisible(pagina, selectorDeRenderizado);
  if (milisegundos) await pausar(milisegundos);
  if (unico && !motivo) await exigirUnico(pagina, paso.id, selectorDeRenderizado);
  return motivo;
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

async function realizarAccion(
  pagina: Page,
  paso: Paso,
  accion: Accion,
  { curso, sesion }: RecursosDelRecorrido,
): Promise<void> {
  switch (accion.tipo) {
    case 'navegar': {
      const direccion = completarDireccion(paso, accion.direccion, curso);
      const respuesta = await pagina.goto(direccion, { waitUntil: 'load' });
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
    case 'iniciarSesion':
      if (!sesion)
        throw new Error(`el paso ${paso.id} inicia sesión y no recibió las credenciales`);
      await sesion.iniciar(paso.controlesProhibidos ?? []);
      break;
  }
}

function completarDireccion(paso: Paso, direccion: string, curso: string | undefined): string {
  if (!direccion.includes(MARCADOR_DE_CURSO)) return direccion;
  if (!curso) throw new Error(`el paso ${paso.id} necesita el identificador del curso`);
  return direccion.replaceAll(MARCADOR_DE_CURSO, encodeURIComponent(curso));
}

export async function accionarControl(
  pagina: Page,
  control: Control,
  controlesProhibidos: ControlProhibido[] = [],
  ambito: Page | Locator = pagina,
): Promise<void> {
  exigirControlPermitido(control, controlesProhibidos);
  const elemento = await fijarElemento(ubicarControl(ambito, control));
  const vigentes = await quitarExceptuados(elemento, controlesProhibidos);
  const vigilancia = await vigilarElemento(pagina, elemento, vigentes);
  let hallazgo = await vigilancia.evaluate(({ alEmpezar }) => alEmpezar);
  try {
    if (!hallazgo) await elemento.click();
  } finally {
    hallazgo ??= await conLimite(
      vigilancia.evaluate(({ terminar }) => terminar()),
      LIMITE_DE_LA_VIGILANCIA,
    ).catch(() => null);
  }
  if (hallazgo === 'prohibido') throw errorDeProhibido(control);
  if (hallazgo === 'marco') {
    throw new Error(
      `el control ${describirControl(control)} contiene un marco, que no se puede comprobar, y no se acciona`,
    );
  }
}

async function quitarExceptuados(
  elemento: ElementHandle<Element>,
  controlesProhibidos: ControlProhibido[],
): Promise<ControlProhibido[]> {
  const vigentes: ControlProhibido[] = [];
  for (const prohibido of controlesProhibidos) {
    const exceptuado =
      typeof prohibido === 'object' &&
      'salvo' in prohibido &&
      (await elemento.evaluate((elegido, salvo) => elegido.matches(salvo), prohibido.salvo));
    if (!exceptuado) vigentes.push(prohibido);
  }
  return vigentes;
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

export async function conLimite<T>(consulta: Promise<T>, milisegundos: number): Promise<T> {
  const cancelacion = new AbortController();
  const limite = pausar(milisegundos, undefined, { signal: cancelacion.signal }).then(() => {
    throw new Error('la página no respondió');
  });
  try {
    return await Promise.race([consulta, limite]);
  } finally {
    cancelacion.abort();
  }
}

export function ubicarControl(ambito: Page | Locator, control: Control): Locator {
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
  const exactos = nombres.filter((nombre) => !esPorPatron(nombre)).map(patronDeProhibido);
  const patrones = nombres.filter(esPorPatron).map(patronDeProhibido);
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
  await pagina.locator(selector).filter({ visible: true }).first().waitFor();
}

async function exigirUnico(pagina: Page, paso: string, selector: string): Promise<void> {
  const cantidad = await pagina.locator(selector).filter({ visible: true }).count();
  if (cantidad === 1) return;
  throw new Error(
    `el paso ${paso} muestra ${cantidad} elementos «${selector}» y tenía que ser uno`,
  );
}

async function esperarDatosOVacio(
  pagina: Page,
  selector: string,
  sinDatos: { selector: string; motivo: string },
): Promise<string | undefined> {
  const datos = pagina.locator(selector).filter({ visible: true });
  const vacio = pagina.locator(sinDatos.selector).filter({ visible: true });
  await datos.or(vacio).first().waitFor();
  try {
    await datos.first().waitFor({ timeout: MARGEN_ANTES_DE_DARLO_POR_VACIO });
    return undefined;
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
  }
  await vacio.first().waitFor();
  return (await datos.count()) > 0 ? undefined : sinDatos.motivo;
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

function direccionesDe(paso: Paso): string[] {
  return [...(paso.accionesSinAuditar ?? []), paso.accion].flatMap((accion) =>
    accion.tipo === 'navegar' ? [accion.direccion] : [],
  );
}

export function reunirProhibidos(flujo: Flujo, indice: number): PasoPreparado {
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

export function exigirControlPermitido(
  control: Control,
  controlesProhibidos: ControlProhibido[],
): void {
  if (controlesProhibidos.some((prohibido) => declaraLoMismo(control, prohibido))) {
    throw errorDeProhibido(control);
  }
}

export function declaraLoMismo(control: Control, prohibido: ControlProhibido): boolean {
  if (esPorSelector(prohibido)) {
    return 'selector' in control && control.selector.trim() === prohibido.selector.trim();
  }
  if ('nombre' in control)
    return expresionDeProhibido(prohibido).test(normalizarNombre(control.nombre));
  if ('selector' in control) return false;
  return esPorPatron(prohibido)
    ? control.patron === prohibido.patron
    : new RegExp(`^(?:${control.patron})$`, 'i').test(normalizarNombre(nombreExacto(prohibido)));
}

function errorDeProhibido(control: Control): Error {
  return new Error(`el control ${describirControl(control)} está prohibido y no se acciona`);
}

function esPorSelector(prohibido: ControlProhibido): prohibido is { selector: string } {
  return typeof prohibido === 'object' && 'selector' in prohibido;
}

function esPorPatron(prohibido: NombreProhibido): prohibido is { patron: string } {
  return typeof prohibido === 'object' && 'patron' in prohibido;
}

function nombreExacto(prohibido: Exclude<NombreProhibido, { patron: string }>): string {
  return typeof prohibido === 'string' ? prohibido : prohibido.nombre;
}

function expresionDeProhibido(prohibido: NombreProhibido): RegExp {
  return anclarProhibido(patronDeProhibido(prohibido));
}

function anclarProhibido(patron: string): RegExp {
  return new RegExp(`^(?:${patron})$`, 'i');
}

function patronDeProhibido(prohibido: NombreProhibido): string {
  return esPorPatron(prohibido)
    ? normalizarNombre(prohibido.patron)
    : normalizarNombre(nombreExacto(prohibido)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizarNombre(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ');
}

export function exigirControlBienDeclarado(origen: string, control: Control): void {
  if (!tieneUnaSolaForma(control, FORMAS_DE_CONTROL)) {
    throw new Error(
      `${origen} debe señalar cada control de una sola forma: rol y nombre, rol y patrón, o selector, posición y motivo`,
    );
  }
  if ('nombre' in control) return exigirTexto(origen, 'nombre', control.nombre);
  if ('patron' in control) return exigirPatron(origen, control.patron);
  exigirTexto(origen, 'selector', control.selector);
  exigirTexto(origen, 'motivo', control.motivo);
  const { posicion } = control;
  if (posicion !== 'ultimo' && !(Number.isInteger(posicion) && posicion >= 1)) {
    throw new Error(`${origen} declara una posición que no es «ultimo» ni un entero desde 1`);
  }
}

export function exigirProhibidoBienDeclarado(origen: string, prohibido: ControlProhibido): void {
  if (typeof prohibido === 'string') return exigirTexto(origen, 'nombre', prohibido);
  if (!tieneUnaSolaForma(prohibido, FORMAS_DE_PROHIBIDO)) {
    throw new Error(
      `${origen} debe declarar cada control prohibido de una sola forma: nombre, patrón, selector, o nombre y excepción`,
    );
  }
  if ('salvo' in prohibido) {
    exigirTexto(origen, 'nombre', prohibido.nombre);
    exigirTexto(origen, 'salvo', prohibido.salvo);
  } else if ('patron' in prohibido) exigirPatron(origen, prohibido.patron);
  else exigirTexto(origen, 'selector', prohibido.selector);
}

function tieneUnaSolaForma(declarado: object, formas: string[][]): boolean {
  const campos = Object.keys(declarado)
    .filter((campo) => campo !== 'tipo')
    .sort()
    .join();
  return formas.some((forma) => forma.toSorted().join() === campos);
}

function exigirPatron(origen: string, patron: string): void {
  exigirTexto(origen, 'patron', patron);
  try {
    new RegExp(patron);
  } catch {
    throw new Error(`${origen} declara un patrón que no es válido: «${patron}»`);
  }
}

export function exigirTexto(origen: string, campo: string, texto: string): void {
  if (!texto?.trim()) throw new Error(`${origen} declara un control con «${campo}» vacío`);
}

function exigirSinDatosBienDeclarado(flujo: Flujo, indice: number): void {
  const { id, esperar, requiereDatosDe } = flujo.pasos[indice]!;
  const { sinDatos } = esperar;
  if (sinDatos && !(sinDatos.selector.trim() && sinDatos.motivo.trim())) {
    throw new Error(`el paso ${id} declara «sinDatos» sin selector o sin motivo`);
  }
  if (requiereDatosDe === undefined) return;
  const anterior = flujo.pasos.slice(0, indice).find((paso) => paso.id === requiereDatosDe);
  if (!anterior?.esperar.sinDatos) {
    throw new Error(
      `el paso ${id} requiere los datos de «${requiereDatosDe}», que no es un paso anterior con «sinDatos»`,
    );
  }
}

function exigirPrefijosDistintos(paso: Paso): void {
  const prefijos = (paso.componentes ?? []).map((componente) => componente.prefijo);
  if (new Set(prefijos).size < prefijos.length) {
    throw new Error(`el paso ${paso.id} repite un prefijo de componente`);
  }
}

function exigirMarcadoresConocidos(paso: Paso): void {
  for (const direccion of direccionesDe(paso)) {
    const [desconocido] = direccion.replaceAll(MARCADOR_DE_CURSO, '').match(/\{[^}]*\}/) ?? [];
    if (desconocido) {
      throw new Error(`el paso ${paso.id} usa el marcador «${desconocido}», que no existe`);
    }
  }
}

function exigirInicioDeSesionBienDeclarado(flujo: Flujo): void {
  const inicios = flujo.pasos.filter(({ accion }) => accion.tipo === 'iniciarSesion');
  if (inicios.length > 1) {
    throw new Error(`el flujo ${flujo.codigo} inicia sesión en más de un paso`);
  }
  if (inicios.length === 1 && !flujo.requiereSesion) {
    throw new Error(`el flujo ${flujo.codigo} inicia sesión y no declara «requiereSesion»`);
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
