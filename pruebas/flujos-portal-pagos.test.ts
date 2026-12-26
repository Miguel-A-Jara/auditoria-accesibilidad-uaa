import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import * as pagos from '../flujos/portal-pagos.ts';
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
const tabla = `<ion-row class="title"><ion-col>Descripción</ion-col></ion-row>
  <ion-row><ion-col>${PRIVADO}</ion-col></ion-row>
  <ion-row class="row_total"><p class="parrafo_total">Total <b class="total-importe">${MONTO}</b></p></ion-row>`;
const CON_SESION = `<app-menu><ion-menu>
    <ion-header><h6><strong>${PERSONA.username}</strong></h6>
      <ion-menu-toggle><a>Perfil</a> <a data-prohibido="salir-cabecera">Salir</a></ion-menu-toggle></ion-header>
    <ion-list><ion-item data-prohibido="salir-lista" onclick="salir()"><ion-icon name="exit-outline"></ion-icon>Salir</ion-item></ion-list>
  </ion-menu></app-menu>
  <app-procesar-pago>${tabla}
    <button onclick="abrirCuotas()"><ion-icon role="img" aria-label="add outline"></ion-icon> Vencimientos de cuotas</button>
    <button data-prohibido="tarjeta">Realizar pago con tarjeta</button>
    <button data-prohibido="zimple">Realizar pago con ZIMPLE</button></app-procesar-pago>`;
const VENTANA = `<ion-backdrop style="pointer-events: none"></ion-backdrop><app-details>${tabla}<button data-prohibido="aceptar">Aceptar</button>
  <button onclick="this.closest('ion-modal').remove()"><ion-icon role="img" aria-label="close"></ion-icon> Cancelar</button></app-details>`;

const armarAplicacion = (ventana: string) => {
  const datos = Buffer.from(
    JSON.stringify({ persona: PERSONA, conSesion: CON_SESION, ventana }),
  ).toString('base64');
  return `<title>Pagos</title><style>
    .ion-page-hidden { display: none !important }
    ion-modal { position: fixed; inset: 0; background: white; z-index: 9 }
    ion-item, ion-row, ion-list, ion-header { display: block }
  </style>
  <app-login><ion-input name="user"><input></ion-input><ion-input name="password"><input type="password"></ion-input>
    <button onclick="entrar()">Ingresar</button><button data-prohibido="sin-contrasena">Pagos sin contraseña</button></app-login>
  <div id="contenido"></div>
  <script>
    const { persona, conSesion, ventana } = JSON.parse(new TextDecoder().decode(
      Uint8Array.from(atob('${datos}'), (letra) => letra.charCodeAt(0))));
    const formulario = document.querySelector('app-login');
    const agregar = (etiqueta, html) => {
      const elemento = document.createElement(etiqueta);
      elemento.innerHTML = html;
      document.body.append(elemento);
      return elemento;
    };
    function entrar() {
      Object.assign(localStorage, persona);
      const aviso = agregar('ion-loading', 'Cargando');
      contenido.innerHTML = conSesion;
      setTimeout(() => formulario.classList.add('ion-page-hidden'), 200);
      setTimeout(() => aviso.remove(), 400);
    }
    function abrirCuotas() {
      const fondo = agregar('ion-modal', ventana).querySelector('ion-backdrop');
      setTimeout(() => fondo.removeAttribute('style'), 300);
    }
    function salir() {
      localStorage.clear();
      contenido.innerHTML = '';
      formulario.classList.remove('ion-page-hidden');
    }
  </script>`;
};

describe('flujo del portal de pagos, con una aplicación local que lo imita', () => {
  let navegador: Browser;
  let recorrido: RecorridoLocal;

  const recorrer = (ventana: string, mensajes?: string[]) => {
    const aplicacion = armarAplicacion(ventana);
    return recorrerEnLocal(
      navegador,
      pagos,
      ({ pathname }) => (pathname === '/login' ? aplicacion : undefined),
      mensajes,
    );
  };

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
    recorrido = await recorrer(VENTANA);
  }, 60_000);

  afterAll(async () => {
    await navegador.close();
  });

  it('recorre T11 en orden, cierra la ventana y después la sesión', () => {
    expect(recorrido.estados.map(({ paso, conSesion }) => [paso, conSesion])).toEqual([
      ['T11-01', false],
      ['T11-02', true],
      ['T11-03', true],
    ]);
    expect(recorrido.mensajes.slice(-2)).toEqual([
      'Acción sin auditar, antes de cerrar la sesión: clic en el control con el patrón «(?:.+ )?Cancelar»',
      'Sesión cerrada en el portal «portal-pagos»',
    ]);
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

  it('cierra la ventana y la sesión aunque el total no llegue a mostrarse', async () => {
    const mensajes: string[] = [];
    const sinTotal = VENTANA.replace(/<p class="parrafo_total">.*<\/p>/, '');
    expect(sinTotal).not.toBe(VENTANA);
    await expect(recorrer(sinTotal, mensajes)).rejects.toThrow('parrafo_total');
    expect(mensajes.slice(-2)).toEqual(recorrido.mensajes.slice(-2));
  }, 30_000);

  it('usa todas las zonas declaradas', () => {
    expect(recorrido.zonasSinCoincidencias).toEqual([]);
  });

  it('se niega a accionar los controles prohibidos', () => {
    expect(recorrido.estados.flatMap(({ prohibidosAccionados }) => prohibidosAccionados)).toEqual(
      [],
    );
    expect(recorrido.estados.map(({ prohibidosPresentes }) => prohibidosPresentes)).toEqual([
      1, 4, 5,
    ]);
  });
});
