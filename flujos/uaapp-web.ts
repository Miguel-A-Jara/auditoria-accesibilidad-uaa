import type { AnonimizacionDeclarada, Flujo, SesionDeclarada } from '../src/tipos.ts';

const UAAPP = 'https://app.uaa.edu.py:8046/uaapp';
const NOTICIAS_DEL_INICIO = 'app-home app-noticias ion-card img';
const TARJETA_DE_LA_CARRERA = 'app-carrera ion-card.booking-form';
const PANTALLA_LISTA = [
  'body:not(:has(ion-loading))',
  'ion-router-outlet:not([aria-hidden="true"])' +
    ':not(:has(> .ion-page:not(.ion-page-hidden) ~ .ion-page:not(.ion-page-hidden)))',
].join(' ');
const CERRAR_SESION =
  'ion-router-outlet > :not(.ion-page-hidden) app-header ion-button:has(> ion-icon[name="log-out-sharp"])';

const sinRelleno = (pantalla: string) => `${pantalla}:not(:has(ion-skeleton-text))`;
const enPantallaLista = (selector: string) => `${PANTALLA_LISTA} ${selector}`;

export const sesion = {
  portal: 'uaapp-web',
  inicio: {
    direccion: `${UAAPP}/login`,
    usuario: { selector: 'app-login input[name=username]' },
    contrasena: { selector: 'app-login input[name=password]' },
    enviar: { rol: 'button', nombre: 'Iniciar Sesión' },
    llegada: NOTICIAS_DEL_INICIO,
  },
  caducada: { direccion: `${UAAPP}/login`, comprobarEn: `${UAAPP}/home` },
  cierre: {
    control: {
      selector: CERRAR_SESION,
      posicion: 1,
      motivo: 'el botón solo tiene un icono, sin nombre accesible',
    },
    direccion: `${UAAPP}/home`,
    llegada: 'app-login input[name=username]',
  },
  controlesProhibidos: [{ selector: CERRAR_SESION }],
} satisfies SesionDeclarada;

const SIN_CUOTA = 'sin cuota pendiente';
const CELDAS_DE_CUOTAS = 'app-vencimientocuota .main-content ion-row.header ~ ion-row ion-col';

const ZONAS_DE_TEXTO = [
  'app-home ion-label.texto-usuario',
  'app-home ion-label.custom-label',
  'app-horarioclases .main-content h2 b',
  'app-horarioclases .main-content span b',
  'app-horarioclases .main-content ion-col:first-child ion-text > span:not(:has(b))',
  'app-horarioclases .main-content h5 b',
  'app-miscursos .content-container ion-card-header ion-label',
  'app-miscursos .content-container ion-card-content ion-item > ion-label:not(:has(strong)):not(:has(ion-item))',
  'app-carrera ion-card.booking-form ion-card-title',
  'app-carrera ion-card.booking-form ion-card-subtitle',
  'app-carrera ion-card.booking-form ion-col.adult span',
  'app-mallacurricular ion-card-title',
  'app-mallacurricular ion-card-subtitle',
  'app-mallacurricular ion-card-content ion-text',
  'app-mallacurricular ion-row.title ~ ion-row ion-col:nth-child(4)',
  'app-convocatoriacursos .content-container ion-card-content ion-item:first-child ion-label',
  'app-convocatoriacursos .content-container ion-card-title',
  'app-detalleconvocatoriacurso .main-content ion-item > ion-text',
  'app-detalleconvocatoriacurso .main-content ion-item ion-label.ion-text-end',
  'app-estadocuenta ion-row.row:not(.title) ion-col.col',
  CELDAS_DE_CUOTAS,
  'app-examenes-extraordinario .main-content > * > :not(:has(.label_sin_registro))',
  'app-examen-extraordinario ion-card-subtitle ion-label',
  'app-examen-extraordinario ion-card-content .label-horarios p',
  'app-examen-extraordinario ion-card-content ion-label.lista:not(.label-horarios)',
  'app-examen-extraordinario-confirmacion ion-card-subtitle ion-label',
  'app-examen-extraordinario-confirmacion ion-card-content .label-horarios p',
  'app-examen-extraordinario-confirmacion ion-card-content ion-label.lista:not(.label-horarios)',
];

const GRILLA_DE_TURNOS = '> div:first-child > ion-card:only-child';
const RESUMEN = '> ion-card:nth-child(3)';
const LISTA_DEL_RESUMEN = `${RESUMEN} > ion-card-content:only-child > ion-list:only-child`;

const PANTALLAS_SIN_DATOS = [
  {
    selector: 'app-inscripciones .main-content',
    elementos: [
      '> div:first-child',
      '> div:nth-child(2)',
      RESUMEN,
      '> app-contrato:nth-child(4)',
      GRILLA_DE_TURNOS,
      `${GRILLA_DE_TURNOS} > ion-grid:only-child`,
      `${GRILLA_DE_TURNOS} > ion-grid > ion-row:nth-child(-n+4)`,
      `${GRILLA_DE_TURNOS} > ion-grid > ion-row > ion-col:nth-child(-n+7)`,
      `${GRILLA_DE_TURNOS} > ion-grid > ion-row > ion-col > ion-badge:only-child`,
      `${RESUMEN} > ion-card-content:only-child`,
      LISTA_DEL_RESUMEN,
      `${LISTA_DEL_RESUMEN} > ion-item.section:only-child`,
      `${LISTA_DEL_RESUMEN} > ion-item > ion-icon:first-child`,
      `${LISTA_DEL_RESUMEN} > ion-item > ion-label:last-child`,
    ],
    textos: String.raw`[LMXJVSTN]|\d{1,2}|RESUMEN`,
  },
];

export const anonimizacion = {
  portal: 'uaapp-web',
  zonas: ZONAS_DE_TEXTO.map((selector) => ({ selector, texto: true })),
  pantallasSinDatos: PANTALLAS_SIN_DATOS,
  valores: [
    { dato: 'nombre', almacenamiento: 'username' },
    { dato: 'identificador', almacenamiento: 'id_alumno' },
    { dato: 'claveDeSesion', almacenamiento: 'token' },
    { dato: 'documento', almacenamiento: 'nro_documento' },
    { dato: 'correo', almacenamiento: 'email' },
  ],
} satisfies AnonimizacionDeclarada;

export const flujos = [
  {
    codigo: 'T6',
    portal: 'uaapp-web',
    nombre: 'Iniciar sesión y pedir soporte',
    requiereSesion: false,
    pasos: [
      {
        id: 'T6-01',
        descripcion: 'Inicio de sesión de la UAApp web, con el formulario sin enviar',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/login` },
        esperar: { selector: 'app-login input[name=username]' },
      },
      {
        id: 'T6-02',
        descripcion: 'Ayuda, con los instructivos',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/ayuda` },
        esperar: { selector: 'app-ayuda a[href$=".pdf"]' },
      },
      {
        id: 'T6-03',
        descripcion: 'Formulario de soporte vacío',
        accion: {
          tipo: 'navegar',
          direccion: 'https://app.uaa.edu.py:8046/infouaapp/Home/Soporte',
        },
        esperar: { selector: 'form.needs-validation input[name=nombre]' },
        controlesProhibidos: ['Enviar'],
      },
    ],
  },
  {
    codigo: 'T7',
    portal: 'uaapp-web',
    nombre: 'Consultar horario y aula, y mis cursos',
    requiereSesion: true,
    pasos: [
      {
        id: 'T7-01',
        descripcion: 'Inicio, la pantalla que se abre al iniciar sesión, con el panel de noticias',
        accion: { tipo: 'iniciarSesion' },
        esperar: { selector: enPantallaLista(NOTICIAS_DEL_INICIO) },
      },
      {
        id: 'T7-02',
        descripcion: 'Horario de clases y aula',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/horarioclases` },
        esperar: { selector: enPantallaLista('app-horarioclases .main-content span b') },
      },
      {
        id: 'T7-03',
        descripcion: 'Mis cursos',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/miscursos` },
        esperar: {
          selector: enPantallaLista('app-miscursos .content-container ion-card-header ion-label'),
        },
      },
      {
        id: 'T7-04',
        descripcion: 'Detalle de un curso, desplegado en su tarjeta',
        accion: {
          tipo: 'clic',
          selector: 'app-miscursos .content-container ion-card ion-icon',
          posicion: 1,
          motivo: 'la flecha de la tarjeta es un icono sin nombre accesible',
        },
        esperar: {
          selector: enPantallaLista('app-miscursos .content-container ion-card-content strong'),
        },
        controlesProhibidos: ['Participantes'],
      },
    ],
  },
  {
    codigo: 'T8',
    portal: 'uaapp-web',
    nombre: 'Inscribirse a una materia, hasta antes de confirmar',
    requiereSesion: true,
    controlesProhibidos: ['Aceptar'],
    pasos: [
      {
        id: 'T8-01',
        descripcion: 'Inscripciones, con la carrera del alumno',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/carrera` },
        esperar: { selector: enPantallaLista(TARJETA_DE_LA_CARRERA) },
        controlesProhibidos: [{ patron: 'Agregar Matr[ií]cula' }, 'Nueva Carrera'],
      },
      {
        id: 'T8-02',
        descripcion: 'Malla curricular',
        accion: { tipo: 'clic', rol: 'button', nombre: 'Agregar Inscripción' },
        esperar: { selector: enPantallaLista('app-mallacurricular ion-col.info ion-button') },
        controlesProhibidos: ['Otras Materias'],
      },
      {
        id: 'T8-03',
        descripcion: 'Cursos habilitados de una materia',
        accion: {
          tipo: 'clic',
          selector: 'app-mallacurricular ion-col.info ion-button',
          posicion: 1,
          motivo: 'el botón «+» de cada materia no tiene nombre accesible',
        },
        esperar: {
          selector: enPantallaLista('app-convocatoriacursos .content-container ion-card'),
        },
      },
      {
        id: 'T8-04',
        descripcion: 'Detalle de un curso, sin inscribirse',
        accion: {
          tipo: 'clic',
          selector:
            'app-convocatoriacursos .content-container ion-card ion-button:has-text("Agregar")',
          posicion: 1,
          motivo: 'cada curso tiene un botón con el mismo nombre, «Agregar»',
        },
        esperar: {
          selector: enPantallaLista('app-detalleconvocatoriacurso ion-card-content ion-text'),
        },
        controlesProhibidos: ['INSCRIBIRME'],
      },
      {
        id: 'T8-05',
        descripcion: 'Inscripciones agregadas, sin guardar',
        accionesSinAuditar: [
          { tipo: 'navegar', direccion: `${UAAPP}/carrera` },
          { tipo: 'esperar', selector: enPantallaLista(TARJETA_DE_LA_CARRERA) },
        ],
        accion: { tipo: 'clic', rol: 'button', patron: String.raw`Ver Inscripciones \d+` },
        esperar: { selector: enPantallaLista('app-inscripciones .main-content ion-row') },
        controlesProhibidos: [
          { patron: 'Agregar Matr[ií]cula' },
          'Nueva Carrera',
          'Guardar',
          'Cancelar',
          { patron: String.raw`Por Confirmar \d+` },
        ],
        ultimoPermitido: true,
      },
    ],
  },
  {
    codigo: 'T9',
    portal: 'uaapp-web',
    nombre: 'Consultar estado de cuenta y vencimientos',
    requiereSesion: true,
    pasos: [
      {
        id: 'T9-01',
        descripcion: 'Estado de cuenta',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/estadocuenta` },
        esperar: {
          selector: enPantallaLista(
            `${sinRelleno('app-estadocuenta')} ion-grid:has(> h6) ion-row.row ion-col.col`,
          ),
          sinDatos: {
            selector: enPantallaLista(
              `${sinRelleno('app-estadocuenta')} ion-row.row:not(.title) ion-col.col`,
            ),
            motivo: SIN_CUOTA,
          },
        },
      },
      {
        id: 'T9-02',
        descripcion: 'Vencimientos y cuotas',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/vencimientocuota` },
        esperar: {
          selector: enPantallaLista(CELDAS_DE_CUOTAS),
          sinDatos: {
            selector: enPantallaLista(`${sinRelleno('app-vencimientocuota')} ion-row.header`),
            motivo: SIN_CUOTA,
          },
        },
      },
    ],
  },
  {
    codigo: 'T10',
    portal: 'uaapp-web',
    nombre: 'Iniciar una solicitud, hasta antes de enviar',
    requiereSesion: true,
    controlesProhibidos: ['Confirmar'],
    pasos: [
      {
        id: 'T10-01',
        descripcion: 'Tipos de solicitud',
        accion: { tipo: 'navegar', direccion: `${UAAPP}/solicitudes` },
        esperar: { selector: enPantallaLista('app-solicitudes ion-list ion-item') },
      },
      {
        id: 'T10-02',
        descripcion: 'Solicitudes de examen extraordinario del semestre',
        accion: { tipo: 'clic', rol: 'button', nombre: 'Examen Extraordinario' },
        esperar: {
          selector: enPantallaLista(
            `${sinRelleno('app-examenes-extraordinario')} ion-button:has-text("Agregar solicitud")`,
          ),
        },
      },
      {
        id: 'T10-03',
        descripcion: 'Solicitud, paso 1 de 3: elección del curso',
        accion: { tipo: 'clic', rol: 'button', nombre: 'Agregar solicitud' },
        esperar: { selector: enPantallaLista('app-examen-extraordinario ion-radio') },
      },
      {
        id: 'T10-04',
        descripcion: 'Solicitud, paso 2 de 3: elección del parcial',
        accionesSinAuditar: [
          {
            tipo: 'clic',
            selector: 'app-examen-extraordinario ion-radio',
            posicion: 1,
            motivo: 'la opción de cada curso no tiene nombre accesible',
          },
        ],
        accion: { tipo: 'clic', rol: 'button', nombre: 'Siguiente' },
        esperar: { selector: enPantallaLista('app-examen-extraordinario-parcial ion-radio') },
      },
      {
        id: 'T10-05',
        descripcion: 'Solicitud, paso 3 de 3: resumen sin confirmar',
        accionesSinAuditar: [
          {
            tipo: 'clic',
            selector: 'app-examen-extraordinario-parcial ion-radio',
            posicion: 1,
            motivo: 'la opción de cada parcial no tiene nombre accesible',
          },
        ],
        accion: { tipo: 'clic', rol: 'button', nombre: 'Siguiente' },
        esperar: {
          selector: enPantallaLista(
            'app-examen-extraordinario-confirmacion ion-card-content ion-item',
          ),
        },
        ultimoPermitido: true,
      },
    ],
  },
] satisfies Flujo[];
