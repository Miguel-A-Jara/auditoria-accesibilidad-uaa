import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import * as pagos from '../flujos/portal-pagos.ts';
import { esLecturaPermitida } from '../src/red.ts';
import type { Control, Flujo } from '../src/tipos.ts';
import { CREDENCIALES } from './portal-falso.ts';
import {
  NUMERO_PRIVADO,
  PRIVADO,
  type RecorridoLocal,
  recorrerEnLocal,
} from './recorrido-local.ts';

const PERSONA = {
  username: 'Perengano, Zutano',
  id_alumno: '48213',
  token: 'cLaVeFaLsA',
  nro_documento: '4821937',
  email: 'zutano@correo.test',
};
const MONTO = `Gs. ${NUMERO_PRIVADO}`;
const API = 'https://pagos.uaa.edu.py:8043/api/alumno';
const CELDAS = `<ion-col class="col">${PRIVADO}</ion-col><ion-col class="col">${MONTO}</ion-col>`;
const TOTAL =
  '<ion-row class="row row_total"><p class="parrafo_total">Total <b class="total-importe">0</b></p></ion-row>';
const icono = (nombre: string) =>
  `<ion-icon name="${nombre}" role="img" aria-label="${nombre}"></ion-icon>`;
const DETALLE_VACIO = '<ion-row><ion-col>No se registran transacciones</ion-col></ion-row>';
const DETALLE = `<ion-row class="row">${CELDAS}<ion-col class="col"><ion-button class="boton-eliminar" onclick="preguntar(this)">${icono('trash')}</ion-button></ion-col></ion-row>`;
const PREGUNTA = '<button class="secondary">No</button><button onclick="quitarCuota()">Si</button>';
const FILA = `<ion-row class="row"><ion-col class="col"><ion-checkbox role="checkbox" aria-checked="false" onclick="marcar(this)"></ion-checkbox></ion-col>${CELDAS}</ion-row>`;
const AVISO_VACIO = '<ion-row><ion-col>No se registran vencimientos</ion-col></ion-row>';
const TITULO = '<ion-row class="title"><ion-col>Descripción</ion-col></ion-row>';
const pie = (alAceptar: string, atributos = '') => `<ion-footer>
  <ion-button ${atributos} onclick="${alAceptar}">${icono('checkmark-outline')}<button>Aceptar</button></ion-button>
  <ion-button onclick="this.closest('ion-modal').remove()">${icono('close-outline')}<button>Cancelar</button></ion-button></ion-footer>`;
const pago = (nombre: string, posicion: number) => `<div class="opcion-pago-${posicion}">
  <ion-button class="boton-realizar-pago" data-prohibido="pago-${posicion}" onclick="pagar()"><button>${nombre}</button></ion-button></div>`;
const CON_SESION = `<app-menu><ion-menu>
    <ion-header><h6><strong>${PERSONA.username}</strong></h6>
      <ion-menu-toggle><a>Perfil</a> <a data-prohibido="salir-cabecera">Salir</a></ion-menu-toggle></ion-header>
    <ion-list><ion-item data-prohibido="salir-lista" onclick="salir()"><ion-icon name="exit-outline"></ion-icon>Salir</ion-item></ion-list>
  </ion-menu></app-menu>
  <app-procesar-pago>${TITULO}<div id="detalle">${DETALLE_VACIO}</div>${TOTAL}
    <button onclick="abrirCuotas()">${icono('add outline')} Vencimientos de cuotas</button>
    <button onclick="agregar('ion-modal', otros)">${icono('add outline')} Otros pagos</button>
    ${pago('Realizar pago con tarjeta', 1)}${pago('Realizar pago con ZIMPLE', 2)}</app-procesar-pago>`;
const VENTANA = `<ion-backdrop style="pointer-events: none"></ion-backdrop><app-details>${TITULO}
  ${FILA}${TOTAL}${pie('aceptar()', 'aria-disabled="true"')}</app-details>`;
const OTROS = `<app-otros-pagos><input>${pie('pagar()')}</app-otros-pagos>`;

const armarAplicacion = (ventana: string, alAceptar: string) => {
  const datos = Buffer.from(
    JSON.stringify({
      persona: PERSONA,
      conSesion: CON_SESION,
      ventana,
      otros: OTROS,
      fila: FILA,
      detalleVacio: DETALLE_VACIO,
      conCuota: DETALLE,
      pregunta: PREGUNTA,
      monto: MONTO,
    }),
  ).toString('base64');
  return `<title>Pagos</title><style>
    .ion-page-hidden { display: none !important }
    ion-modal, ion-alert { position: fixed; inset: 0; background: white; z-index: 9 }
    ion-item, ion-row, ion-list, ion-header { display: block }
    ion-checkbox, ion-button { display: inline-block; min-width: 20px; min-height: 20px }
  </style>
  <app-login><ion-input name="user"><input></ion-input><ion-input name="password"><input type="password"></ion-input>
    <button onclick="entrar()">Ingresar</button><button data-prohibido="sin-contrasena">Pagos sin contraseña</button></app-login>
  <div id="contenido"></div>
  <script>
    const { persona, conSesion, ventana, otros, fila, detalleVacio, conCuota, pregunta, monto } =
      JSON.parse(new TextDecoder().decode(
        Uint8Array.from(atob('${datos}'), (letra) => letra.charCodeAt(0))));
    const formulario = document.querySelector('app-login');
    const agregar = (etiqueta, html) => {
      const elemento = document.createElement(etiqueta);
      elemento.innerHTML = html;
      document.body.append(elemento);
      return elemento;
    };
    const pedir = (direccion, opciones) =>
      fetch(direccion, { mode: 'no-cors', ...opciones }).catch(() => {});
    const pagar = () => pedir('${API}/Pagar?id=' + persona.id_alumno, { method: 'POST' });
    const mostrarDetalle = (html, total) => {
      detalle.innerHTML = html;
      document.querySelector('app-procesar-pago .total-importe').textContent = total;
    };
    function entrar() {
      Object.assign(localStorage, persona);
      const aviso = agregar('ion-loading', 'Cargando');
      contenido.innerHTML = conSesion;
      setTimeout(() => formulario.classList.add('ion-page-hidden'), 200);
      setTimeout(() => aviso.remove(), 400);
    }
    function abrirCuotas() {
      pedir('${API}/GetVencimientosPendientes?moneda=1&id=' + persona.id_alumno);
      const abierta = agregar('ion-modal', ventana);
      setTimeout(() => abierta.querySelector('ion-backdrop').removeAttribute('style'), 300);
      setTimeout(() => abierta.querySelector('[data-tarda]')?.insertAdjacentHTML('afterend', fila), 900);
    }
    function marcar(casilla) {
      casilla.setAttribute('aria-checked', 'true');
      document.querySelector('ion-modal .total-importe').textContent = monto;
      document.querySelector('ion-modal [aria-disabled]').removeAttribute('aria-disabled');
    }
    function aceptar() {
      if (!document.querySelector('ion-modal [aria-checked="true"]')) return;
      ${alAceptar};
      const marcadas = document.querySelectorAll('ion-modal [aria-checked="true"]').length;
      document.querySelector('ion-modal').remove();
      mostrarDetalle(conCuota.repeat(marcadas), monto);
    }
    let elegida;
    const preguntar = (boton) => {
      elegida = boton.closest('ion-row');
      agregar('ion-alert', pregunta);
    };
    function quitarCuota() {
      document.querySelector('ion-alert').remove();
      if (elegida.nextElementSibling) return;
      elegida.remove();
      if (!detalle.children.length) mostrarDetalle(detalleVacio, '0');
    }
    function salir() {
      document.title = document.querySelector('.boton-eliminar') ? 'con cuota' : 'sin cuota';
      localStorage.clear();
      contenido.innerHTML = '';
      formulario.classList.remove('ion-page-hidden');
    }
  </script>`;
};

describe('flujo del portal de pagos, con una aplicación local que lo imita', () => {
  let navegador: Browser;
  let recorrido: RecorridoLocal;

  const recorrer = (
    ventana: string,
    {
      mensajes,
      alAceptar = '',
      flujos = pagos.flujos,
    }: { mensajes?: string[]; alAceptar?: string; flujos?: Flujo[] } = {},
  ) => {
    const aplicacion = armarAplicacion(ventana, alAceptar);
    return recorrerEnLocal(
      navegador,
      { ...pagos, flujos },
      ({ pathname }) =>
        pathname === '/login' ? aplicacion : pathname.startsWith('/api/') ? '[]' : undefined,
      mensajes,
    );
  };

  const recorrerHastaLaPagina = (accion: Control, anterior?: Control) => {
    const [t11] = pagos.flujos;
    const paso = {
      id: 'T11-99',
      descripcion: 'Paso de prueba',
      ...(anterior && { accionesSinAuditar: [{ tipo: 'clic' as const, ...anterior }] }),
      accion: { tipo: 'clic' as const, ...accion },
      esperar: { selector: 'body' },
    };
    return recorrer(VENTANA, { flujos: [{ ...t11!, pasos: [...t11!.pasos.slice(0, 2), paso] }] });
  };

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
    recorrido = await recorrer(VENTANA);
  }, 60_000);

  afterAll(async () => {
    await navegador.close();
  });

  it('recorre T11 en orden, deshace la selección y después cierra la sesión', () => {
    expect(recorrido.estados.map(({ paso, conSesion }) => [paso, conSesion])).toEqual([
      ['T11-01', false],
      ['T11-02', true],
      ['T11-03', true],
      ['T11-04', true],
    ]);
    expect(recorrido.mensajes.slice(-4)).toEqual([
      expect.stringContaining('ion-button.boton-eliminar» en la última posición'),
      'Acción sin auditar, antes de cerrar la sesión: clic en el control «Si»',
      'La selección se deshizo en el portal «portal-pagos»',
      'Sesión cerrada en el portal «portal-pagos»',
    ]);
  });

  it('audita la cuota seleccionada, con el botón de eliminar y sin la ventana', () => {
    const { html } = recorrido.estados[3]!;
    expect(html).toContain('<ion-col class="col">Xxxxxxx</ion-col><ion-col class="col">Xx. 0000');
    expect(html).toContain('<ion-button class="boton-eliminar"');
    expect(html).toContain('aria-label="trash"');
    expect(html).not.toContain('<ion-modal');
  });

  it('no enmascara la casilla de T11-03', () => {
    expect(recorrido.estados[2]!.html).toContain(
      '<ion-checkbox role="checkbox" aria-checked="false"',
    );
  });

  it('solo hace lecturas después de iniciar sesión', () => {
    expect(recorrido.pedidos.filter((pedido) => !pedido.startsWith('GET '))).toEqual([]);
    expect(recorrido.pedidos.some((pedido) => pedido.includes('GetVencimientos'))).toBe(true);
  });

  it.concurrent.each<[string, Control]>([
    ['por nombre', { rol: 'button', nombre: 'Realizar pago con tarjeta' }],
    ['por nombre, el otro', { rol: 'button', nombre: 'Realizar pago con ZIMPLE' }],
    ['por patrón', { rol: 'button', patron: 'Realizar .+ tarjeta' }],
    ['por selector', { selector: '.boton-realizar-pago', posicion: 1, motivo: 'prueba' }],
    ['por otro selector', { selector: '.opcion-pago-2 button', posicion: 1, motivo: 'prueba' }],
  ])(
    'falla si un paso intenta pagar %s',
    async (_caso, control) => {
      await expect(recorrerHastaLaPagina(control)).rejects.toThrow(
        'está prohibido y no se acciona',
      );
    },
    30_000,
  );

  it.concurrent('mantiene prohibido «Aceptar» en la ventana de «Otros pagos»', async () => {
    const aceptar = { selector: 'ion-modal ion-footer ion-button', posicion: 1, motivo: 'prueba' };
    const abrir: Control = { rol: 'button', patron: '(?:.+ )?Otros pagos' };
    await expect(recorrerHastaLaPagina(aceptar, abrir)).rejects.toThrow(
      'está prohibido y no se acciona',
    );
  }, 30_000);

  it.concurrent.each([
    ['un envío al portal', 'pagar()', `POST ${API}/Pagar`],
    ['otra lectura del servidor', `pedir('${API}/Iniciar1')`, `GET ${API}/Iniciar0`],
    [
      'un medio de pago',
      "pedir('https://vpos.infonet.com.py/pagar?id=' + persona.id_alumno)",
      'GET https://vpos.infonet.com.py/pagar',
    ],
  ])(
    'corta %s, falla, y cierra la sesión',
    async (_caso, alAceptar, pedido) => {
      const mensajes: string[] = [];
      const error = await recorrer(VENTANA, { mensajes, alAceptar }).then(() => 'terminó', String);
      expect(error).toContain(`no está permitido después del inicio de sesión: ${pedido}`);
      expect(error).not.toContain(PERSONA.id_alumno);
      expect(mensajes.slice(-2)).toEqual([
        'La selección se deshizo en el portal «portal-pagos»',
        'Sesión cerrada en el portal «portal-pagos»',
      ]);
    },
    30_000,
  );

  it.each([
    ['GET', 'https://pagos.uaa.edu.py/assets/a.svg', true],
    ['GET', `${API}/GetVencimientosPendientes?id=1`, true],
    ['OPTIONS', `${API}/GetVencimientosPendientes`, true],
    ['GET', `${API}/GetVencimientosPendientes/pagar`, false],
    ['POST', `${API}/GetVencimientosPendientes`, false],
    ['POST', 'https://pagos.uaa.edu.py/login', false],
    ['GET', 'https://pagos.uaa.edu.py.otro.test/', false],
    ['GET', 'data:image/png;base64,AA', true],
  ])('%s %s: permitido %s', (metodo, direccion, permitido) => {
    expect(esLecturaPermitida(metodo, direccion, pagos.sesion.lecturasPermitidas)).toBe(permitido);
  });

  it('no recarga la página al abrir T11-02 ni T11-03', () => {
    expect(recorrido.pedidos.filter((pedido) => pedido === 'GET /login')).toHaveLength(2);
  });

  it('no deja datos personales ni las credenciales en el formulario oculto', () => {
    const datos = [
      PRIVADO,
      NUMERO_PRIVADO,
      ...Object.values(PERSONA),
      ...Object.values(CREDENCIALES),
    ];
    for (const { paso, html, camposEscritos } of recorrido.estados) {
      for (const dato of datos) expect(html.includes(dato), `${paso}: ${dato}`).toBe(false);
      expect(camposEscritos, paso).toEqual([]);
    }
    expect(recorrido.estados[1]!.html).toContain('<app-login class="ion-page-hidden">');
    expect(recorrido.estados[1]!.html).not.toContain('<ion-loading');
  });

  it('espera a que la ventana termine de abrirse', () => {
    expect(recorrido.estados[2]!.html).toContain('<ion-backdrop></ion-backdrop>');
  });

  it.concurrent('espera las cuotas si llegan después de abrirse la ventana', async () => {
    const conDemora = VENTANA.replace(FILA, '').replace(
      'class="title"',
      'class="title" data-tarda',
    );
    const { estados } = await recorrer(conDemora);
    const { html } = estados[2]!;
    expect(html.slice(html.indexOf('<app-details>'))).toContain(
      '<ion-col class="col">Xxxxxxx</ion-col>',
    );
  }, 30_000);

  it.concurrent('con varias cuotas selecciona solo la primera', async () => {
    const { estados } = await recorrer(VENTANA.replace(FILA, FILA.repeat(3)));
    expect(estados.at(-1)!.paso).toBe('T11-04');
    expect(estados.at(-1)!.html.match(/<ion-button class="boton-eliminar"/g)).toHaveLength(1);
  }, 30_000);

  it.concurrent('falla si queda más de una cuota en el detalle, y las quita todas', async () => {
    const mensajes: string[] = [];
    const alAceptar =
      "document.querySelectorAll('ion-modal ion-checkbox').forEach((casilla) => casilla.setAttribute('aria-checked', 'true'))";
    const dosCuotas = VENTANA.replace(FILA, FILA.repeat(2));
    await expect(recorrer(dosCuotas, { mensajes, alAceptar })).rejects.toThrow(
      'el paso T11-04 muestra 2 elementos',
    );
    expect(mensajes.filter((mensaje) => mensaje.includes('«Si»'))).toHaveLength(2);
    expect(mensajes.slice(-2)).toEqual([
      'La selección se deshizo en el portal «portal-pagos»',
      'Sesión cerrada en el portal «portal-pagos»',
    ]);
  }, 30_000);

  it.concurrent('sin cuotas audita la ventana vacía y omite T11-04', async () => {
    const { estados, mensajes, omitidos, pedidos } = await recorrer(
      VENTANA.replace(FILA, AVISO_VACIO),
    );
    expect(estados.map(({ paso }) => paso)).toEqual(['T11-01', 'T11-02', 'T11-03']);
    expect(estados[2]!.html).toContain('No se registran vencimientos');
    expect(omitidos).toEqual([{ flujo: 'T11', paso: 'T11-04', motivo: 'sin cuota pendiente' }]);
    expect(mensajes).toContain('Paso T11-04 no alcanzado: sin cuota pendiente');
    expect(mensajes.at(-1)).toBe('Sesión cerrada en el portal «portal-pagos»');
    expect(pedidos.filter((pedido) => !pedido.startsWith('GET '))).toEqual([]);
  }, 30_000);

  it.concurrent('no da la ventana por vacía si la cuota llega después del aviso', async () => {
    const conAviso = VENTANA.replace(FILA, AVISO_VACIO.replace('<ion-row', '<ion-row data-tarda'));
    const { estados, omitidos } = await recorrer(conAviso);
    expect(estados.at(-1)!.paso).toBe('T11-04');
    expect(omitidos).toEqual([]);
  }, 30_000);

  it.concurrent('cierra la ventana y la sesión aunque las cuotas no lleguen a mostrarse', async () => {
    const mensajes: string[] = [];
    const sinCuotas = VENTANA.replace(FILA, '');
    expect(sinCuotas).not.toBe(VENTANA);
    await expect(recorrer(sinCuotas, { mensajes })).rejects.toThrow('ion-checkbox');
    expect(mensajes.slice(-2)).toEqual([
      'Acción sin auditar, antes de cerrar la sesión: clic en el control con el patrón «(?:.+ )?Cancelar»',
      'Sesión cerrada en el portal «portal-pagos»',
    ]);
  }, 30_000);

  it('usa todas las zonas declaradas', () => {
    expect(recorrido.zonasSinCoincidencias).toEqual([]);
  });

  it('se niega a accionar los controles prohibidos', () => {
    expect(recorrido.estados.flatMap(({ prohibidosAccionados }) => prohibidosAccionados)).toEqual(
      [],
    );
    expect(recorrido.estados.map(({ prohibidosPresentes }) => prohibidosPresentes)).toEqual([
      1, 4, 4, 4,
    ]);
  });
});
