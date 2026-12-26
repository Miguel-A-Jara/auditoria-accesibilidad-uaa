import type { AnonimizacionDeclarada, Flujo, SesionDeclarada } from '../src/tipos.ts';

const TARJETAS_DE_CURSOS = '[data-region=courses-view] [data-region=course-content] a.coursename';
const LINEA_DE_TIEMPO_CARGANDO =
  '.block_timeline .tab-pane.active [data-region="event-list-loading-placeholder"]:not(.hidden)';
const ACTIVIDADES_DE_LA_LINEA = '.block_timeline [data-region="event-list-content"]';
const RELLENO_DEL_INDICE = '#courseindex [data-region="loading-placeholder-content"]';
const ENLACE_SIN_COMPLETAR = '#courseindex a[data-anchor="true"][href^="#"]';
const INDICE_DEL_CURSO_CARGADO = `body:not(:has(${RELLENO_DEL_INDICE}))`;
const INDICE_DEL_CURSO_COMPLETO = `body:not(:has(${RELLENO_DEL_INDICE}, ${ENLACE_SIN_COMPLETAR}))`;
const CAMBIAN_EL_AVANCE = [
  { selector: '[data-action=toggle-manual-completion]' },
  { patron: String.raw`.*Presione para deshacer\.` },
];

const enmascararContenido = (selector: string) => [
  { selector, texto: true },
  { selector: `${selector} a`, atributos: ['href', 'title'] },
  { selector: `${selector} img`, imagen: true, atributos: ['alt', 'title'] },
];

export const sesion = {
  portal: 'ecampus',
  inicio: {
    direccion: 'https://e.uaa.edu.py/login/index.php',
    usuario: { selector: 'form#login input#username' },
    contrasena: { nombre: 'Contraseña' },
    enviar: { rol: 'button', nombre: 'Acceder' },
    llegada: TARJETAS_DE_CURSOS,
  },
  caducada: { direccion: 'https://e.uaa.edu.py/principal.html?errorcode=4' },
  cierre: {
    control: { rol: 'link', nombre: 'Cerrar sesión' },
    direccion: 'https://e.uaa.edu.py/my/courses.php',
    llegada: '#carousel-indicators .carousel-item.active img',
  },
} satisfies SesionDeclarada;

export const anonimizacion = {
  portal: 'ecampus',
  zonas: [
    { selector: '.logininfo a[href*="/user/profile.php"]', texto: true },
    { selector: 'img.userpicture', imagen: true, atributos: ['alt', 'title'] },
    { selector: 'select.cal_courses_flt option:not([value="1"])', texto: true },
    {
      selector: 'a[data-action="view-event"]',
      texto: true,
      atributos: ['title', 'aria-label'],
    },
    { selector: '[data-region="day-content"] .hidden > div', texto: true },
    { selector: '.page-context-header h1', texto: true },
    { selector: '.headerandnav h2', texto: true },
    { selector: 'title', texto: true },
    { selector: 'meta[name="keywords"]', atributos: ['content'] },
    {
      selector: '[data-region="course-content"] .multiline',
      texto: true,
      atributos: ['title', 'aria-label'],
    },
    {
      selector: '[data-region="course-content"] .sr-only:not(.coursename .sr-only)',
      texto: true,
    },
    {
      selector: '[data-region="course-content"] button [title]',
      atributos: ['title', 'aria-label'],
    },
    { selector: '[data-region="course-content"] .course-category', texto: true },
    {
      selector: '[data-region="course-content"] .progress-bar',
      atributos: ['aria-valuenow', 'style'],
    },
    { selector: '[data-region="course-content"] .card-footer p', texto: true },
    {
      selector: '.block_recentlyaccesseditems a',
      texto: true,
      atributos: ['title', 'aria-label'],
    },
    { selector: ACTIVIDADES_DE_LA_LINEA, texto: true },
    { selector: `${ACTIVIDADES_DE_LA_LINEA} a`, atributos: ['title', 'aria-label'] },
    { selector: '#course-header-banner-text', texto: true },
    {
      selector: '.breadcrumb a[href*="/course/view.php"]',
      texto: true,
      atributos: ['title'],
    },
    { selector: '.discussion-list .author-info .text-truncate', texto: true },
    { selector: '[data-initialuserid]', atributos: ['data-initialuserid'] },
    {
      selector: 'article header a[href*="/user/view.php"]',
      texto: true,
      atributos: ['href'],
    },
    { selector: 'article header img', imagen: true, atributos: ['alt', 'title'] },
    {
      selector: 'article [aria-label]:not([data-region="post-action"])',
      atributos: ['aria-label'],
    },
    ...enmascararContenido('article .post-content-container'),
    { selector: '#overview-grade tbody td.c0 a', texto: true },
    { selector: '#overview-grade tbody td.c1', texto: true },
    { selector: '.user-heading h2', texto: true },
    { selector: 'table.user-grade th.category .category-content > span', texto: true },
    { selector: 'table.user-grade td.column-grade', texto: true },
    { selector: 'table.user-grade td.column-percentage', texto: true },
    { selector: 'table.user-grade td.column-weight', texto: true },
    { selector: 'table.user-grade td.column-contributiontocoursetotal', texto: true },
    ...enmascararContenido('table.user-grade td.column-feedback'),
  ],
  valores: [
    { dato: 'nombre', selector: '.logininfo a[href*="/user/profile.php"]' },
    { dato: 'identificador', variable: 'M.cfg.userId' },
    { dato: 'claveDeSesion', variable: 'M.cfg.sesskey' },
  ],
} satisfies AnonimizacionDeclarada;

export const flujos = [
  {
    codigo: 'T3',
    portal: 'ecampus',
    nombre: 'Iniciar sesión y recuperar contraseña',
    requiereSesion: false,
    pasos: [
      {
        id: 'T3-01',
        descripcion: 'Portada pública de eCampus',
        accion: { tipo: 'navegar', direccion: 'https://e.uaa.edu.py/' },
        esperar: { selector: '#carousel-indicators .carousel-item.active img' },
        componentes: [
          {
            tipo: 'carrusel',
            prefijo: 'E',
            zona: '#carousel-indicators',
            diapositiva: '.carousel-item',
            avanzar: { rol: 'button', nombre: 'Siguiente' },
            cantidadPrevista: 2,
          },
        ],
      },
      {
        id: 'T3-02',
        descripcion: 'Inicio de sesión de eCampus, con el formulario vacío',
        accion: { tipo: 'navegar', direccion: 'https://e.uaa.edu.py/login/index.php' },
        esperar: { selector: 'form#login input#username' },
      },
      {
        id: 'T3-03',
        descripcion: 'Recuperación de la contraseña, con el formulario vacío',
        accion: {
          tipo: 'navegar',
          direccion: 'https://e.uaa.edu.py/recuperar_pass/recuperar_pass_form.php',
        },
        esperar: { selector: 'form#res input#username' },
        controlesProhibidos: ['Enviar'],
      },
    ],
  },
  {
    codigo: 'T4',
    portal: 'ecampus',
    nombre: 'Entrar a un curso, ver avisos y descargar un material',
    requiereSesion: true,
    pasos: [
      {
        id: 'T4-01',
        descripcion: 'Mis cursos, la pantalla que se abre al iniciar sesión',
        accion: { tipo: 'iniciarSesion' },
        esperar: { selector: TARJETAS_DE_CURSOS },
        controlesProhibidos: [{ selector: '[data-region="course-content"] button' }],
      },
      {
        id: 'T4-02',
        descripcion: 'Área personal, con la línea de tiempo y el calendario del mes',
        accion: { tipo: 'navegar', direccion: 'https://e.uaa.edu.py/my/' },
        esperar: {
          selector: `body:has(.block_recentlyaccesseditems a):not(:has(${LINEA_DE_TIEMPO_CARGANDO})) #block-region-content .block_calendar_month td.day`,
        },
        controlesProhibidos: ['Nuevo evento'],
      },
      {
        id: 'T4-03',
        descripcion: 'Página del curso, con el enlace al programa de la materia',
        accion: { tipo: 'navegar', direccion: 'https://e.uaa.edu.py/course/view.php?id={curso}' },
        esperar: { selector: `${INDICE_DEL_CURSO_CARGADO} #section-0 li.activity a.aalink` },
        controlesProhibidos: [...CAMBIAN_EL_AVANCE, 'Programa de la Materia Archivo'],
      },
      {
        id: 'T4-04',
        descripcion: 'Listado de avisos del curso',
        accion: { tipo: 'clic', rol: 'link', nombre: 'Avisos Foro' },
        esperar: {
          selector: `${INDICE_DEL_CURSO_COMPLETO} table.discussion-list tr.discussion .topic a`,
        },
        controlesProhibidos: ['Marcar como favorita esta discusión'],
      },
      {
        id: 'T4-05',
        descripcion: 'Texto del aviso más antiguo del curso',
        accion: {
          tipo: 'clic',
          selector: 'table.discussion-list tbody tr.discussion:last-child .topic a',
          posicion: 1,
          motivo: 'el nombre del enlace es el título del aviso, que cambia con cada curso',
        },
        esperar: {
          selector: `${INDICE_DEL_CURSO_COMPLETO} article.forum-post-container .post-content-container`,
        },
        controlesProhibidos: ['Activar el menú de discusión'],
      },
    ],
  },
  {
    codigo: 'T5',
    portal: 'ecampus',
    nombre: 'Ver calificaciones y calendario',
    requiereSesion: true,
    pasos: [
      {
        id: 'T5-01',
        descripcion: 'Resumen de calificaciones',
        accion: {
          tipo: 'navegar',
          direccion: 'https://e.uaa.edu.py/grade/report/overview/index.php',
        },
        esperar: { selector: '#overview-grade tbody tr:not(.emptyrow) a' },
      },
      {
        id: 'T5-02',
        descripcion: 'Detalle de calificaciones de un curso',
        accion: {
          tipo: 'navegar',
          direccion: 'https://e.uaa.edu.py/grade/report/user/index.php?id={curso}',
        },
        esperar: { selector: `${INDICE_DEL_CURSO_COMPLETO} table.user-grade .rowtitle` },
      },
      {
        id: 'T5-03',
        descripcion: 'Calendario mensual',
        accion: {
          tipo: 'navegar',
          direccion: 'https://e.uaa.edu.py/calendar/view.php?view=month',
        },
        esperar: { selector: '#region-main .maincalendar td.day' },
        controlesProhibidos: ['Nuevo evento'],
      },
    ],
  },
] satisfies Flujo[];
