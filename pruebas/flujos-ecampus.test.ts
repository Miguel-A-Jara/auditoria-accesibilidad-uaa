import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import * as ecampus from '../flujos/ecampus.ts';
import { CREDENCIALES, CURSO } from './portal-falso.ts';
import {
  NUMERO_PRIVADO,
  PRIVADO,
  type RecorridoLocal,
  recorrerEnLocal,
} from './recorrido-local.ts';

const PERSONA = { nombre: 'Zutano Perengano', identificador: '48213', clave: 'cLaVeFaLsA' };
const AUTOR = '60917';
const FOTO = `<img src="data:," width="9" height="9" alt="${PRIVADO}" title="${PRIVADO}"`;
const PEGADA = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><text>${PRIVADO}</text></svg>`)}`;
const ADJUNTOS = `<a href="mailto:${PRIVADO}@portal.test" title="${PRIVADO}">${PRIVADO}</a>
  <img src="${PEGADA}" alt="${PRIVADO}" title="${PRIVADO}">`;
const EVENTO = `<a data-action="view-event" href="#" title="${PRIVADO}">${PRIVADO}</a>`;
const CALENDARIO = `<select class="cal_courses_flt"><option value="1">Todos</option>
    <option value="2">${PRIVADO}</option></select>
  <table><tr><td class="day" data-region="day-content">1 ${EVENTO}
    <div class="hidden"><div>${PRIVADO}</div></div></td></tr></table>`;

function conSesion(titulo: string, contenido: string): string {
  return `<title>${titulo}</title><meta name="keywords" content="moodle, ${titulo}">
    <script>var M = { cfg: { userId: ${PERSONA.identificador}, sesskey: '${PERSONA.clave}' } };</script>
    <style>.hidden { display: none } a, button { display: inline-block; min-width: 9px; min-height: 9px }</style>
    ${FOTO} class="userpicture">${contenido}
    <aside>${CALENDARIO}</aside>
    <footer class="logininfo">
      <a href="/user/profile.php?id=${PERSONA.identificador}">${PERSONA.nombre}</a>
      <a href="/login/logout.php?sesskey=${PERSONA.clave}">Cerrar sesión</a></footer>`;
}

const ACCESO = `<form id="login" action="/my/courses.php">
  <label for="username">Nombre de usuario</label><input id="username">
  <label for="clave">Contraseña</label><input id="clave" type="password"><button>Acceder</button></form>`;

const PORTADA = `<div id="carousel-indicators">
      <div class="carousel-item active"><img alt="" src="data:," width="9" height="9"></div>
      <div class="carousel-item" hidden><img alt="" src="data:," width="9" height="9"></div>
      <a role="button" href="#">Siguiente</a></div>
    <a href="/login/index.php">Acceder</a><footer><a href="/login/index.php">Acceder</a></footer>
    <script>document.querySelector('[role=button]').onclick = () => {
      for (const item of document.querySelectorAll('.carousel-item')) item.hidden = !item.hidden;
    };</script>`;

const indiceDelCurso = (completaLosEnlaces: boolean) => `
  <nav id="courseindex"><div data-region="loading-placeholder-content">…</div></nav>
  <script>setTimeout(() => {
    const indice = document.querySelector('#courseindex');
    indice.innerHTML = '<a href="/course/view.php?id=${CURSO}#sectionid-1">Unidad</a><a data-anchor="true" href="#module-7">Guía</a>';
    if (${completaLosEnlaces}) setTimeout(() => {
      indice.querySelector('[data-anchor]').setAttribute('href', '/course/view.php?id=${CURSO}#module-7');
    }, 400);
  }, 600);</script>`;

const PAGINAS: Record<string, string> = {
  '/': PORTADA,
  '/login/logout.php': PORTADA,
  '/login/index.php': ACCESO,
  '/recuperar_pass/recuperar_pass_form.php':
    '<form id="res"><input id="username"><button data-prohibido="enviar">Enviar</button></form>',
  '/my/courses.php': conSesion(
    'Mis cursos',
    `<div class="headerandnav"><h2>¡Hola, ${PRIVADO}!</h2></div>
    <div data-region="courses-view"><div data-region="course-content">
      <a class="coursename" href="#"><span class="sr-only">Nombre del curso</span>
        <span class="multiline" title="${PRIVADO}">${PRIVADO}</span></a>
      <span class="sr-only">${PRIVADO}</span><span class="course-category">${PRIVADO}</span>
      <button data-prohibido="acciones"><i title="Acciones para curso actual ${PRIVADO}" aria-label="Acciones para curso actual ${PRIVADO}">…</i></button>
      <div class="card-footer"><div class="progress-bar" role="progressbar" aria-valuenow="${NUMERO_PRIVADO}" style="width: ${NUMERO_PRIVADO}%"></div>
        <p>${NUMERO_PRIVADO} % completado</p></div></div></div>`,
  ),
  '/my/': conSesion(
    'Área personal',
    `<div id="block-region-content">
      <div class="block_recentlyaccesseditems" hidden></div>
      <script>setTimeout(() => {
        document.querySelector('.block_recentlyaccesseditems').innerHTML = '<a href="#" title="PRIVADO">PRIVADO</a>'.replaceAll('PRIVADO', atob('${btoa(PRIVADO)}'));
      }, 300);</script>
      <div class="block_timeline"><div class="tab-pane active"><div data-region="event-list-loading-placeholder">…</div>
        <div data-region="event-list-content"></div></div></div>
      <script>setTimeout(() => {
        document.querySelector('[data-region="event-list-content"]').innerHTML = '<a href="/mod/assign/view.php" title="PRIVADO" aria-label="PRIVADO de PRIVADO">PRIVADO</a>'.replaceAll('PRIVADO', atob('${btoa(PRIVADO)}'));
        document.querySelector('[data-region="event-list-loading-placeholder"]').classList.add('hidden');
      }, 900);</script>
      <div class="block_calendar_month">${CALENDARIO}<button data-prohibido="evento">Nuevo evento</button></div></div>`,
  ),
  [`/course/view.php?id=${CURSO}`]: conSesion(
    `Curso: ${PRIVADO}`,
    `${indiceDelCurso(false)}<div id="course-header-banner-text">${PRIVADO}</div>
    <ul id="section-0"><li class="activity"><a class="aalink" href="/mod/forum/view.php?id=5">Avisos<span> Foro</span></a></li>
      <li class="activity"><a class="aalink" data-prohibido="programa" href="/mod/resource/view.php?id=6">Programa de la Materia<span> Archivo</span></a>
        <button data-prohibido="avance" aria-label="Programa de la Materia esta marcado como completado. Presione para deshacer.">Hecho</button>
        <button data-prohibido="pendiente" data-action="toggle-manual-completion">Marcar</button></li></ul>`,
  ),
  '/mod/forum/view.php?id=5': conSesion(
    'Avisos',
    `${indiceDelCurso(true)}<nav class="breadcrumb"><a href="/course/view.php?id=${CURSO}" title="${PRIVADO}">${PRIVADO}</a></nav>
    <div data-initialuserid="${AUTOR}"><table class="discussion-list"><tbody>${[2, 1]
      .map(
        (aviso) => `<tr class="discussion">
        <td><button data-prohibido="favorita-${aviso}">Marcar como favorita esta discusión</button></td>
        <th class="topic"><a href="/mod/forum/discuss.php?d=${aviso}">Aviso ${aviso}</a></th>
        <td class="author-info">${FOTO} class="userpicture"><span class="text-truncate">${PRIVADO}</span></td></tr>`,
      )
      .join('')}</tbody></table></div>`,
  ),
  '/mod/forum/discuss.php?d=1': conSesion(
    'Aviso',
    `${indiceDelCurso(true)}<button data-prohibido="menu">Activar el menú de discusión</button>
    <article class="forum-post-container"><header>${FOTO}>
      <a href="https://e.uaa.edu.py/user/view.php?id=${AUTOR}&amp;course=${CURSO}">${PRIVADO}</a></header>
      <div aria-label="Aviso de ${PRIVADO}"><div class="post-content-container">Para ${PRIVADO} ${ADJUNTOS}</div></div>
      <a data-region="post-action" href="#" aria-label="Enlace permanente a esta publicación">Enlace permanente</a></article>`,
  ),
  '/grade/report/overview/index.php': conSesion(
    PERSONA.nombre,
    `<div class="page-context-header">${FOTO} class="userpicture"><h1>${PERSONA.nombre}</h1></div>
    <table id="overview-grade"><tbody><tr id="grade_${PERSONA.identificador}"><td class="c0"><a href="#">${PRIVADO}</a></td>
      <td class="c1">${NUMERO_PRIVADO}</td></tr></tbody></table>`,
  ),
  [`/grade/report/user/index.php?id=${CURSO}`]: conSesion(
    `Curso: ${PRIVADO}`,
    `${indiceDelCurso(true)}<div class="user-heading"><h2>${PERSONA.nombre}</h2></div>
    <table class="user-grade"><tr><th class="category"><div class="category-content"><a href="#">Colapsar</a>
      <span>${PRIVADO}</span></div></th></tr><tr><th class="rowtitle" id="row_${PERSONA.identificador}">Parcial</th>
      ${['grade', 'percentage', 'weight', 'contributiontocoursetotal', 'feedback']
        .map(
          (columna) =>
            `<td class="column-${columna}" headers="row_${PERSONA.identificador}">${NUMERO_PRIVADO} ${PRIVADO} ${columna === 'feedback' ? ADJUNTOS : ''}</td>`,
        )
        .join('')}</tr></table>`,
  ),
  '/calendar/view.php?view=month': conSesion(
    'Calendario',
    `<div id="region-main"><div class="maincalendar">${CALENDARIO}</div>
      <button data-prohibido="evento">Nuevo evento</button></div>`,
  ),
};

describe('flujos de eCampus, con páginas locales que imitan el portal', { timeout: 60_000 }, () => {
  let navegador: Browser;
  let recorrido: RecorridoLocal;

  beforeAll(async () => {
    navegador = await chromium.launch({ channel: 'chromium' });
    recorrido = await recorrerEnLocal(
      navegador,
      ecampus,
      ({ pathname, search }) => PAGINAS[pathname + search] ?? PAGINAS[pathname],
    );
  }, 60_000);

  afterAll(async () => {
    await navegador.close();
  });

  it('recorre T3 a T5 en orden, y T3 antes de iniciar sesión', () => {
    expect(recorrido.estados.map(({ paso, conSesion: abierta }) => [paso, abierta])).toEqual([
      ['T3-01', false],
      ['T3-02', false],
      ['T3-03', false],
      ['T4-01', true],
      ['T4-02', true],
      ['T4-03', true],
      ['T4-04', true],
      ['T4-05', true],
      ['T5-01', true],
      ['T5-02', true],
      ['T5-03', true],
    ]);
    expect(recorrido.mensajes.at(-1)).toBe('Sesión cerrada en el portal «ecampus»');
  });

  it('abre el aviso más antiguo y no pide el recurso', () => {
    expect(recorrido.pedidos).toContain('GET /mod/forum/discuss.php?d=1');
    expect(recorrido.pedidos.filter((pedido) => pedido.includes('d=2'))).toEqual([]);
    expect(recorrido.pedidos.filter((pedido) => pedido.includes('/mod/resource/'))).toEqual([]);
  });

  it('recorre las dos diapositivas de la portada', () => {
    expect(recorrido.estados[0]!.componentes).toBe(2);
  });

  it('no deja datos personales en ninguna pantalla', () => {
    const datos = [
      PRIVADO,
      NUMERO_PRIVADO,
      AUTOR,
      ...Object.values(PERSONA),
      ...Object.values(CREDENCIALES),
      CURSO,
    ];
    for (const { paso, html } of recorrido.estados) {
      for (const dato of datos) expect(html.includes(dato), `${paso}: ${dato}`).toBe(false);
    }
  });

  it('espera a que cargue la línea de tiempo', () => {
    const area = recorrido.estados.find(({ paso }) => paso === 'T4-02')!.html;
    expect(area).toContain('title="Xxxxxxx" aria-label="Xxxxxxx xx Xxxxxxx">Xxxxxxx</a></div>');
  });

  it.each(['T4-03', 'T4-04', 'T4-05', 'T5-02'])(
    'espera a que cargue el índice del curso en %s',
    (id) => {
      const { html } = recorrido.estados.find(({ paso }) => paso === id)!;
      expect(html).toMatch(
        /<nav id="courseindex"><a href="\/course\/view\.php\?id=0+#sectionid-1">/,
      );
      expect(html).not.toContain('loading-placeholder-content');
    },
  );

  it.each([
    ['T4-03', /<a data-anchor="true" href="#module-7">/],
    ['T4-04', /<a data-anchor="true" href="\/course\/view\.php\?id=0+#module-7">/],
    ['T4-05', /<a data-anchor="true" href="\/course\/view\.php\?id=0+#module-7">/],
    ['T5-02', /<a data-anchor="true" href="\/course\/view\.php\?id=0+#module-7">/],
  ])('espera los enlaces definitivos del índice del curso en %s', (id, enlace) => {
    expect(recorrido.estados.find(({ paso }) => paso === id)!.html).toMatch(enlace);
  });

  it.each(['T4-05', 'T5-02'])('enmascara los enlaces y las imágenes del contenido de %s', (id) => {
    const { html } = recorrido.estados.find(({ paso }) => paso === id)!;
    expect(html).toContain('<a href="mailto:Xxxxxxx@xxxxxx.xxxx" title="Xxxxxxx">');
    expect(html).not.toContain(PEGADA);
    expect(html).toMatch(
      /<img src="data:image\/svg\+xml,[^"]*%23ccc[^"]*" alt="Xxxxxxx" title="Xxxxxxx">/,
    );
  });

  it('enmascara el número de usuario del autor del aviso en el listado y en su enlace', () => {
    const buscar = (id: string) => recorrido.estados.find(({ paso }) => paso === id)!.html;
    expect(buscar('T4-04')).toContain('data-initialuserid="00000"');
    expect(buscar('T4-05')).toMatch(
      /<a href="https:\/\/e\.uaa\.edu\.py\/xxxx\/xxxx\.xxx\?xx=00000&amp;xxxxxx=0+">Xxxxxxx<\/a>/,
    );
  });

  it('espera los elementos recientes y conserva la etiqueta del enlace permanente', () => {
    const buscar = (id: string) => recorrido.estados.find(({ paso }) => paso === id)!.html;
    expect(buscar('T4-02')).toContain('title="Xxxxxxx"');
    expect(buscar('T4-05')).toContain('aria-label="Enlace permanente a esta publicación"');
  });

  it('usa todas las zonas declaradas', () => {
    expect(recorrido.zonasSinCoincidencias).toEqual([]);
  });

  it('se niega a accionar los controles prohibidos después de anonimizar', () => {
    expect(recorrido.estados.flatMap(({ prohibidosAccionados }) => prohibidosAccionados)).toEqual(
      [],
    );
    expect(
      recorrido.estados.map(({ paso, prohibidosPresentes }) => [paso, prohibidosPresentes]),
    ).toEqual([
      ['T3-01', 0],
      ['T3-02', 0],
      ['T3-03', 1],
      ['T4-01', 1],
      ['T4-02', 1],
      ['T4-03', 3],
      ['T4-04', 2],
      ['T4-05', 1],
      ['T5-01', 0],
      ['T5-02', 0],
      ['T5-03', 1],
    ]);
  });
});
