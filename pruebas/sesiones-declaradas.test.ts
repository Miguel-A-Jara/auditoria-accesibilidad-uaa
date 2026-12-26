import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vite-plus/test';
import { sesion as ecampus } from '../flujos/ecampus.ts';
import { sesion as portalPagos } from '../flujos/portal-pagos.ts';
import { sesion as uaappWeb } from '../flujos/uaapp-web.ts';
import { prepararSesion, validarSesion } from '../src/sesion.ts';
import type { ControlProhibido, Paso, SesionDeclarada } from '../src/tipos.ts';
import { CREDENCIALES } from './portal-falso.ts';

const IMAGEN = '<img alt="" width="20" height="20">';
const PASO: Paso = {
  id: 'P1-01',
  descripcion: 'Estado de prueba',
  accion: { tipo: 'esperar', selector: 'body' },
  esperar: { selector: 'body' },
};

const ECAMPUS: Record<string, string> = {
  '/login/index.php': `<form id="login" action="/my/courses.php">
      <label for="username">Nombre de usuario</label><input id="username">
      <label for="clave">Contraseña</label><input id="clave" type="password">
      <button>Acceder</button></form><footer><a href="/">Acceder</a></footer>`,
  '/my/courses.php': `<nav aria-label="Menú de usuario"><a role="menuitem" href="/otra">Cerrar sesión</a></nav>
      <div data-region="courses-view"><div data-region="course-content">
        <a class="coursename" href="#">Curso</a></div></div>
      <footer><a href="/">Cerrar sesión</a></footer>`,
  '/': `<div id="carousel-indicators"><div class="carousel-item active">${IMAGEN}</div></div>`,
};
ECAMPUS['/principal.html'] = ECAMPUS['/login/index.php']!;

const ESTILO = `<style>
  .ion-page-hidden { display: none } ion-button, ion-item, a { display: inline-block; min-width: 20px; min-height: 20px }
</style>`;

const UAAPP = `${ESTILO}<ion-router-outlet>
  <app-login>
    <ion-input name="username" placeholder="Usuario"><label for="ion-input-1"></label>
      <input id="ion-input-1" name="username" placeholder="Usuario"></ion-input>
    <ion-input name="password" type="password" placeholder="Contraseña"><label for="ion-input-0"></label>
      <input id="ion-input-0" name="password" type="password" placeholder="Contraseña"></ion-input>
    <button>Iniciar Sesión</button></app-login>
  </ion-router-outlet><script>
  const salida = document.querySelector('ion-router-outlet');
  const encabezado = '<app-header><ion-button><ion-icon name="log-out-sharp"></ion-icon></ion-button></app-header>';
  const entrar = () => {
    localStorage.sesion = 1;
    document.querySelector('app-login').classList.add('ion-page-hidden');
    salida.insertAdjacentHTML('beforeend', '<app-miscursos class="ion-page-hidden">' + encabezado +
      '</app-miscursos><app-home>' + encabezado + '<app-noticias><ion-card>${IMAGEN}</ion-card></app-noticias></app-home>');
    history.pushState(null, '', '/uaapp/home');
    document.querySelector('app-home ion-button').onclick = () => {
      document.title = 'cerrada';
      localStorage.clear();
      document.querySelector('app-home').remove();
      document.querySelector('app-login').classList.remove('ion-page-hidden');
      history.pushState(null, '', '/uaapp/login');
    };
  };
  document.querySelector('button').onclick = entrar;
  if (localStorage.sesion && location.pathname === '/uaapp/home') entrar();</script>`;

const PAGOS = `${ESTILO}<app-login>
    <ion-input name="user"><input></ion-input><ion-input name="password"><input type="password"></ion-input>
    <label><input type="checkbox">Recordar Contraseña</label>
    <button>Ingresar</button><button>Pagos sin contraseña</button></app-login><script>
  document.querySelector('button').onclick = () => {
    if (document.querySelector(':checked')) throw new Error('no se marca');
    document.querySelector('app-login').classList.add('ion-page-hidden');
    document.body.insertAdjacentHTML('beforeend', '<app-menu><ion-menu>' +
      '<ion-header><ion-menu-toggle><a>Perfil</a><a>Salir</a></ion-menu-toggle></ion-header>' +
      '<ion-list><ion-item><ion-icon name="person"></ion-icon>Perfil</ion-item>' +
      '<ion-item><ion-icon name="exit-outline"></ion-icon>Salir</ion-item></ion-list></ion-menu></app-menu>' +
      '<app-procesar-pago><p class="total-importe">0</p></app-procesar-pago>');
    history.pushState(null, '', '/menu/pago-online');
    document.querySelector('ion-item:last-child').onclick = () => {
      document.title = 'cerrada';
      document.querySelector('app-menu').remove();
      document.querySelector('app-procesar-pago').remove();
      document.querySelector('app-login').classList.remove('ion-page-hidden');
      history.pushState(null, '', '/login');
    };
  };</script>`;

describe('sesiones declaradas, con páginas locales que imitan los portales', () => {
  let navegador: Browser;
  let pagina: Page;

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
  });

  afterAll(async () => {
    await navegador.close();
  });

  beforeEach(async () => {
    const contexto = await navegador.newContext();
    await contexto.route(/./, async (ruta) => {
      const { hostname, pathname } = new URL(ruta.request().url());
      const paginas: Record<string, string | undefined> = {
        'e.uaa.edu.py': ECAMPUS[pathname],
        'app.uaa.edu.py': UAAPP,
        'pagos.uaa.edu.py': PAGOS,
      };
      const body = paginas[hostname];
      await (body === undefined
        ? ruta.abort()
        : ruta.fulfill({ contentType: 'text/html; charset=utf-8', body }));
    });
    pagina = await contexto.newPage();
    pagina.setDefaultTimeout(2000);
  });

  afterEach(async () => {
    await pagina.context().close();
  });

  const CASOS: [string, SesionDeclarada, string][] = [
    ['ecampus', ecampus, 'https://e.uaa.edu.py/principal.html?errorcode=4'],
    ['uaapp-web', uaappWeb, 'https://app.uaa.edu.py:8046/uaapp/login'],
    ['portal-pagos', portalPagos, 'https://pagos.uaa.edu.py/login'],
  ];

  it.each(CASOS)('%s inicia sesión y la cierra', async (portal, declarada) => {
    expect(declarada.portal).toBe(portal);
    expect(() => validarSesion(declarada)).not.toThrow();
    const sesion = prepararSesion(pagina, declarada, CREDENCIALES);
    await sesion.iniciar([]);
    await sesion.exigirVigente(PASO);
    expect(sesion.estaAbierta()).toBe(true);
    expect(await sesion.cerrar([])).toBe('cerrada');
    if (portal !== 'ecampus') expect(await pagina.title()).toBe('cerrada');
  });

  it.each(CASOS)('%s reconoce la sesión perdida', async (portal, declarada, direccion) => {
    const sesion = prepararSesion(pagina, declarada, CREDENCIALES);
    await sesion.iniciar([]);
    await pagina.goto(direccion);
    await expect(sesion.exigirVigente(PASO)).rejects.toThrow(`«${portal}» caducó en el paso P1-01`);
    expect(await sesion.cerrar([])).toBe('sin sesión');
  });

  it.each<[string, ControlProhibido[]]>([
    ['por nombre', ['Salir', 'Pagar']],
    ['por patrón', [{ patron: 'sal.*' }, { patron: 'pagar.*' }]],
  ])('portal-pagos cierra la sesión aunque un flujo prohíba «Salir» %s', async (_caso, lista) => {
    const sesion = prepararSesion(pagina, portalPagos, CREDENCIALES);
    await sesion.iniciar([]);
    expect(await sesion.cerrar(lista)).toBe('cerrada');
    expect(await pagina.title()).toBe('cerrada');
  });

  it('portal-pagos no acciona el control de cierre si muestra otro texto', async () => {
    const sesion = prepararSesion(pagina, portalPagos, CREDENCIALES);
    await sesion.iniciar([]);
    await pagina
      .locator('ion-item')
      .last()
      .evaluate((elemento) => (elemento.textContent = 'Pagar'));
    await pagina
      .locator('ion-item')
      .last()
      .evaluate((elemento) =>
        elemento.insertAdjacentHTML('afterbegin', '<ion-icon name="exit-outline"></ion-icon>'),
      );
    await expect(sesion.cerrar(['Salir'])).rejects.toThrow('no muestra el texto «Salir»');
    expect(await pagina.title()).not.toBe('cerrada');
  });

  it('rechaza el texto del cierre si está vacío o si el control ya tiene nombre', () => {
    const { cierre } = portalPagos;
    expect(() => validarSesion({ ...portalPagos, cierre: { ...cierre, texto: ' ' } })).toThrow(
      '«texto» vacío',
    );
    expect(() =>
      validarSesion({ ...ecampus, cierre: { ...ecampus.cierre, texto: 'Cerrar sesión' } }),
    ).toThrow('solo se declara si el control se señala por selector');
  });
});
