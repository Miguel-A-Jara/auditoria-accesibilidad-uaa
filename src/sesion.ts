import { errors, type Locator, type Page, type Request } from 'playwright';
import {
  accionarControl,
  conLimite,
  declaraLoMismo,
  describirControl,
  exigirControlBienDeclarado,
  exigirControlPermitido,
  exigirProhibidoBienDeclarado,
  exigirTexto,
  normalizarNombre,
  type SesionDelRecorrido,
  ubicarControl,
} from './recorrido.ts';
import { permitirSoloLecturas } from './red.ts';
import type { Campo, Control, ControlProhibido, SesionDeclarada } from './tipos.ts';

const SELECTOR_DE_VERIFICACION = [
  'iframe[src*="recaptcha/"]',
  'iframe[src*="hcaptcha.com"]',
  'iframe[src*="challenges.cloudflare.com"]',
  '.g-recaptcha',
  '.h-captcha',
  '.cf-turnstile',
  'input[autocomplete="one-time-code"]',
].join();

const LIMITE_DE_CONSULTA = 5_000;
const LIMITE_ANTES_DE_CERRAR = 1_000;

export interface Credenciales {
  usuario: string;
  contrasena: string;
}

export type Cierre = 'cerrada' | 'perdida' | 'dudosa' | 'sin sesión';

export interface SesionDelPortal extends SesionDelRecorrido {
  estaAbierta: () => boolean;
  cerrar: (controlesProhibidos: ControlProhibido[]) => Promise<Cierre>;
}

export function validarSesion(sesion: SesionDeclarada): void {
  const { portal, inicio, caducada, cierre, controlesProhibidos = [] } = sesion;
  const { lecturasPermitidas = [] } = sesion;
  const origen = `la sesión del portal «${portal}»`;
  for (const campo of [inicio.usuario, inicio.contrasena]) {
    if ('nombre' in campo) exigirTexto(origen, 'nombre', campo.nombre);
    else exigirTexto(origen, 'selector', campo.selector);
  }
  if ('visible' in caducada) {
    exigirTexto(origen, 'visible', caducada.visible);
    exigirTexto(origen, 'ausente', caducada.ausente);
  }
  const direcciones = [
    inicio.direccion,
    ...('direccion' in caducada ? [caducada.direccion] : []),
    ...('comprobarEn' in caducada && caducada.comprobarEn !== undefined
      ? [caducada.comprobarEn]
      : []),
    ...lecturasPermitidas,
    ...(cierre.direccion === undefined ? [] : [cierre.direccion]),
  ];
  for (const direccion of direcciones) {
    if (!URL.canParse(direccion))
      throw new Error(`${origen} declara una dirección que no es válida`);
  }
  for (const llegada of [inicio.llegada, cierre.llegada]) exigirTexto(origen, 'llegada', llegada);
  for (const prohibido of controlesProhibidos) exigirProhibidoBienDeclarado(origen, prohibido);
  if (cierre.ventana) exigirTexto(origen, 'visible', cierre.ventana.visible);
  if (cierre.deshacer) exigirTexto(origen, 'visible', cierre.deshacer.visible);
  const controles = [
    inicio.enviar,
    cierre.control,
    ...(cierre.ventana ? [cierre.ventana.cerrar] : []),
    ...(cierre.deshacer?.controles ?? []),
  ];
  for (const control of controles) {
    exigirControlBienDeclarado(origen, control);
  }
  if (cierre.texto !== undefined) {
    exigirTexto(origen, 'texto', cierre.texto);
    if (!('selector' in cierre.control)) {
      throw new Error(
        `${origen} declara el «texto» del cierre, que solo se declara si el control se señala por selector`,
      );
    }
  }
  exigirControlPermitido(inicio.enviar, controlesProhibidos);
}

export function prepararSesion(
  pagina: Page,
  declarada: SesionDeclarada,
  credenciales: Credenciales,
  informar: (mensaje: string) => void = () => {},
): SesionDelPortal {
  const { portal, inicio, caducada, cierre } = declarada;
  let estado: 'sin iniciar' | 'enviada' | 'abierta' | 'cerrada' = 'sin iniciar';
  let exigirSoloLecturas = () => {};
  const enviosSinRespuesta = new Set<Request>();
  const codigosDelEnvio = new Set<number>();
  pagina.on('request', (pedido) => {
    if (estado === 'enviada' && pedido.method() !== 'GET') enviosSinRespuesta.add(pedido);
  });
  pagina.on('response', (respuesta) => {
    if (enviosSinRespuesta.delete(respuesta.request())) codigosDelEnvio.add(respuesta.status());
  });

  const reunir = (prohibidos: ControlProhibido[]) => [
    ...(declarada.controlesProhibidos ?? []),
    ...prohibidos,
  ];

  const consultarInicio = async () => {
    if ('visible' in caducada) {
      const hayFormulario = await estaVisible(pagina.locator(caducada.visible));
      return hayFormulario && (await pagina.locator(caducada.ausente).count()) === 0;
    }
    return (
      coincideLaDireccion(pagina.url(), caducada.direccion) ||
      (await estaVisible(ubicarCampo(pagina, inicio.usuario)))
    );
  };

  const describirEnvio = () => {
    if (codigosDelEnvio.size > 0) {
      return `El portal respondió al envío con el código HTTP ${[...codigosDelEnvio].join(', ')}`;
    }
    return enviosSinRespuesta.size > 0
      ? 'El portal no respondió al envío'
      : 'No se registró ningún envío del formulario';
  };

  const muestraElInicio = (milisegundos = LIMITE_DE_CONSULTA) =>
    conLimite(consultarInicio(), milisegundos);

  const vuelveAlInicio = async () => {
    if (await muestraElInicio()) return true;
    const formulario =
      'visible' in caducada
        ? pagina.locator(caducada.visible)
        : ubicarCampo(pagina, inicio.usuario);
    await ubicarControl(pagina, cierre.control)
      .or(formulario)
      .filter({ visible: true })
      .first()
      .waitFor();
    return muestraElInicio();
  };

  const cerrarVentana = async (prohibidos: ControlProhibido[]) => {
    if (!cierre.ventana) return;
    const { visible, cerrar } = cierre.ventana;
    const abierta = visibles(pagina, visible);
    if ((await abierta.count()) === 0) return;
    informar(
      `Acción sin auditar, antes de cerrar la sesión: clic en el control ${describirControl(cerrar)}`,
    );
    await accionarControl(pagina, cerrar, prohibidos);
    await abierta.first().waitFor({ state: 'hidden' });
  };

  const deshacerSeleccion = async (prohibidos: ControlProhibido[]) => {
    if (!cierre.deshacer) return;
    const { visible, controles } = cierre.deshacer;
    const seleccion = visibles(pagina, visible);
    const cantidad = await seleccion.count();
    if (cantidad === 0) return;
    try {
      for (let quedan = cantidad; quedan > 0; quedan -= 1) {
        for (const control of controles) {
          informar(
            `Acción sin auditar, antes de cerrar la sesión: clic en el control ${describirControl(control)}`,
          );
          await accionarControl(pagina, control, prohibidos);
        }
        await seleccion.nth(quedan - 1).waitFor({ state: 'hidden' });
      }
      informar(`La selección se deshizo en el portal «${portal}»`);
    } catch {
      informar(`Aviso: no se pudo deshacer la selección en el portal «${portal}». Revísala a mano`);
    }
  };

  const accionarCierre = async (controlesProhibidos: ControlProhibido[]) => {
    const prohibidos = reunir(controlesProhibidos).filter(
      (prohibido) => !declaraElCierre(declarada, prohibido),
    );
    await cerrarVentana(prohibidos);
    await deshacerSeleccion(prohibidos);
    await exigirTextoDelCierre(pagina, declarada);
    await accionarControlUnico(pagina, cierre.control, prohibidos);
    await visibles(pagina, cierre.llegada).first().waitFor();
  };

  return {
    estaAbierta: () => estado === 'abierta',
    exigirSoloLecturas: () => exigirSoloLecturas(),

    async comprobarTrasLaEspera() {
      if (estado !== 'abierta' || !('direccion' in caducada) || !caducada.comprobarEn) return;
      await pagina.goto(caducada.comprobarEn, { waitUntil: 'load' }).catch(() => {});
      await visibles(pagina, inicio.llegada)
        .or(ubicarCampo(pagina, inicio.usuario).filter({ visible: true }))
        .first()
        .waitFor()
        .catch(() => {});
    },

    async iniciar(controlesProhibidos) {
      if (estado !== 'sin iniciar') {
        throw new Error(`la sesión del portal «${portal}» ya se inició una vez en esta ejecución`);
      }
      await abrirFormulario(pagina, declarada);
      await completarCampo(pagina, declarada, 'usuario', credenciales.usuario);
      await completarCampo(pagina, declarada, 'contrasena', credenciales.contrasena);
      estado = 'enviada';
      try {
        await accionarControlUnico(pagina, inicio.enviar, reunir(controlesProhibidos));
      } catch (error) {
        const esperaRespuesta = error instanceof errors.TimeoutError && enviosSinRespuesta.size > 0;
        if (!esperaRespuesta) throw error;
      }
      await esperarLlegada(pagina, declarada, describirEnvio);
      estado = 'abierta';
      if (declarada.lecturasPermitidas) {
        exigirSoloLecturas = await permitirSoloLecturas(
          pagina.context(),
          declarada.lecturasPermitidas,
        );
      }
    },

    async exigirVigente(paso) {
      exigirSoloLecturas();
      if (estado !== 'abierta') return;
      const seMuestra = await muestraElInicio().catch(() => {
        throw new Error(
          `el portal «${portal}» no respondió en el paso ${paso.id} y no se pudo comprobar si la sesión seguía abierta`,
        );
      });
      if (!seMuestra) return;
      estado = 'cerrada';
      throw new Error(
        `la sesión del portal «${portal}» caducó en el paso ${paso.id}: el portal volvió al inicio de sesión`,
      );
    },

    async cerrar(controlesProhibidos) {
      const anterior = estado;
      estado = 'cerrada';
      if (anterior !== 'enviada' && anterior !== 'abierta') return 'sin sesión';
      if (anterior === 'abierta') {
        const seMuestra = await muestraElInicio(LIMITE_ANTES_DE_CERRAR).catch(() => false);
        if (seMuestra) return 'perdida';
      }
      if (cierre.direccion) await pagina.goto(cierre.direccion, { waitUntil: 'load' });
      if (!(await vuelveAlInicio())) {
        try {
          await accionarCierre(controlesProhibidos);
          return 'cerrada';
        } catch (error) {
          if (!(await muestraElInicio().catch(() => false))) throw error;
        }
      }
      if (anterior === 'abierta') return 'perdida';
      return cierre.direccion && enviosSinRespuesta.size === 0 ? 'sin sesión' : 'dudosa';
    },
  };
}

function declaraElCierre({ cierre }: SesionDeclarada, prohibido: ControlProhibido): boolean {
  if (declaraLoMismo(cierre.control, prohibido)) return true;
  return (
    cierre.texto !== undefined && declaraLoMismo({ rol: 'button', nombre: cierre.texto }, prohibido)
  );
}

async function exigirTextoDelCierre(
  pagina: Page,
  { portal, cierre }: SesionDeclarada,
): Promise<void> {
  if (cierre.texto === undefined) return;
  const texto = await ubicarControl(pagina, cierre.control).innerText();
  if (normalizarNombre(texto) === normalizarNombre(cierre.texto)) return;
  throw new Error(
    `el control de cierre de sesión del portal «${portal}» no muestra el texto «${cierre.texto}» y no se acciona`,
  );
}

async function accionarControlUnico(
  pagina: Page,
  control: Control,
  controlesProhibidos: ControlProhibido[],
): Promise<void> {
  if ('selector' in control) await pagina.locator(control.selector).waitFor();
  await accionarControl(pagina, control, controlesProhibidos);
}

async function abrirFormulario(pagina: Page, { portal, inicio }: SesionDeclarada): Promise<void> {
  const respuesta = await pagina.goto(inicio.direccion, { waitUntil: 'load' });
  if (respuesta && !respuesta.ok()) {
    throw new Error(
      `el inicio de sesión del portal «${portal}» respondió con el código HTTP ${respuesta.status()}`,
    );
  }
  await visibles(pagina, SELECTOR_DE_VERIFICACION)
    .or(ubicarCampo(pagina, inicio.usuario).filter({ visible: true }))
    .first()
    .waitFor();
  if (new URL(pagina.url()).origin !== new URL(inicio.direccion).origin) {
    throw new Error(`el inicio de sesión del portal «${portal}» llevó a otro sitio`);
  }
  await exigirSinVerificacion(pagina, portal);
}

async function completarCampo(
  pagina: Page,
  { portal, inicio }: SesionDeclarada,
  campo: 'usuario' | 'contrasena',
  valor: string,
): Promise<void> {
  try {
    await ubicarCampo(pagina, inicio[campo]).fill(valor);
  } catch {
    throw new Error(
      `no se pudo completar el campo «${campo}» del inicio de sesión del portal «${portal}»`,
    );
  }
}

async function esperarLlegada(
  pagina: Page,
  { portal, inicio }: SesionDeclarada,
  describirEnvio: () => string,
): Promise<void> {
  try {
    await visibles(pagina, inicio.llegada)
      .or(visibles(pagina, SELECTOR_DE_VERIFICACION))
      .first()
      .waitFor();
  } catch {
    throw new Error(
      `el portal «${portal}» no llegó a la pantalla que sigue al inicio de sesión. No se reintenta: revisa el usuario y la contraseña, y si el portal muestra un aviso. ${describirEnvio()}`,
    );
  }
  await exigirSinVerificacion(pagina, portal);
}

async function exigirSinVerificacion(pagina: Page, portal: string): Promise<void> {
  if (!(await estaVisible(pagina.locator(SELECTOR_DE_VERIFICACION)))) return;
  throw new Error(
    `el portal «${portal}» pide una verificación contra robots o un código adicional. La herramienta no la resuelve`,
  );
}

function ubicarCampo(pagina: Page, campo: Campo): Locator {
  if ('selector' in campo) return pagina.locator(campo.selector);
  return pagina
    .getByLabel(campo.nombre, { exact: true })
    .or(pagina.getByPlaceholder(campo.nombre, { exact: true }));
}

function visibles(pagina: Page, selector: string): Locator {
  return pagina.locator(selector).filter({ visible: true });
}

async function estaVisible(elementos: Locator): Promise<boolean> {
  return (await elementos.filter({ visible: true }).count()) > 0;
}

function coincideLaDireccion(actual: string, senal: string): boolean {
  const [direccion, esperada] = [new URL(actual), new URL(senal)];
  return (
    direccion.origin === esperada.origin &&
    direccion.pathname === esperada.pathname &&
    [...esperada.searchParams].every(
      ([nombre, valor]) => direccion.searchParams.get(nombre) === valor,
    )
  );
}
