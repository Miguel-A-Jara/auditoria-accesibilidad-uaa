import type { AnonimizacionDeclarada, Flujo } from '../src/tipos.ts';

const MOVIL_E_INTERNO = '.uaa-faculty-schedule-item tbody td:nth-last-child(-n+2)';

export const anonimizacion = {
  portal: 'sitio-institucional',
  zonas: [
    { selector: '.uaa-page-side-panel .uaa-page-eyebrow + p.mb-2', texto: true },
    {
      selector: '.uaa-page-side-panel a[href^="mailto:"]',
      texto: true,
      atributos: ['href'],
    },
    { selector: '.uaa-contact-card__value', texto: true },
    { selector: '.uaa-contact-card__value a', atributos: ['href'] },
    { selector: '.uaa-faculty-schedule-item h4', texto: true },
    { selector: MOVIL_E_INTERNO, texto: true },
    { selector: `${MOVIL_E_INTERNO} a`, atributos: ['href'] },
  ],
} satisfies AnonimizacionDeclarada;

export const flujos = [
  {
    codigo: 'T1',
    portal: 'sitio-institucional',
    nombre: 'Informarse sobre convocatoria e inscripcion y explorar carreras',
    requiereSesion: false,
    pasos: [
      {
        id: 'T1-01',
        descripcion: 'Portada del sitio institucional',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/' },
        esperar: { selector: 'main .home-news-card', milisegundos: 2000 },
        componentes: [
          {
            tipo: 'carrusel',
            prefijo: 'C',
            zona: 'main #carouselExampleControls',
            diapositiva: '.carousel-item',
            avanzar: { rol: 'button', nombre: 'Next' },
            cantidadPrevista: 6,
          },
          { tipo: 'afiche', prefijo: 'N', zona: 'main .home-news-card', cantidadPrevista: 5 },
        ],
      },
      {
        id: 'T1-02',
        descripcion: 'Listado de carreras de grado, por facultad',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/carreras' },
        esperar: { selector: 'main .cada_carrera', milisegundos: 2000 },
      },
      {
        id: 'T1-03',
        descripcion: 'Ficha de la Licenciatura en Ciencias Informáticas, Sistemas Informáticos',
        accion: {
          tipo: 'navegar',
          direccion:
            'https://www.uaa.edu.py/carreras/licenciatura-informatica-sistemas-informaticos',
        },
        esperar: { selector: 'main #tabYear_1 li', milisegundos: 2000 },
        controlesProhibidos: ['Solicitar más información'],
      },
      {
        id: 'T1-04',
        descripcion: 'Ventana «Inscríbete ahora» abierta y vacía sobre la ficha de la carrera',
        accion: { tipo: 'clic', rol: 'link', nombre: 'Inscríbete ahora' },
        esperar: {
          selector: '.modal_inscripcion.show .formulario_inscripcion input[name="nombre"]',
          milisegundos: 1000,
        },
        controlesProhibidos: ['Solicitar más información'],
        ultimoPermitido: true,
      },
    ],
  },
  {
    codigo: 'T2',
    portal: 'sitio-institucional',
    nombre: 'Encontrar como hacer un tramite y los canales de atencion',
    requiereSesion: false,
    pasos: [
      {
        id: 'T2-01',
        descripcion: 'Servicios en línea',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/servicios-online' },
        esperar: { selector: 'main .uaa-resource-card__title', milisegundos: 2000 },
      },
      {
        id: 'T2-02',
        descripcion: 'Centro de Información y Atención al Estudiante',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/atencion-alumnos' },
        esperar: { selector: 'main .uaa-contact-card__label', milisegundos: 2000 },
      },
      {
        id: 'T2-03',
        descripcion: 'Instructivos de la UAApp',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/instructivos-uaapp' },
        esperar: { selector: 'main .uaa-document-list .doc-item', milisegundos: 2000 },
      },
      {
        id: 'T2-04',
        descripcion: 'Formularios y solicitudes',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/formularios-solicitudes' },
        esperar: { selector: 'main .uaa-document-list .doc-item', milisegundos: 2000 },
      },
      {
        id: 'T2-05',
        descripcion: 'Medios de pago',
        accion: { tipo: 'navegar', direccion: 'https://www.uaa.edu.py/medios-pago' },
        esperar: { selector: 'main a[href*="pagos.uaa.edu.py"]', milisegundos: 2000 },
      },
    ],
  },
] satisfies Flujo[];
