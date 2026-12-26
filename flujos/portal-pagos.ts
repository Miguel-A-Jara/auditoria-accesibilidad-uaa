import type { AnonimizacionDeclarada, Flujo, SesionDeclarada } from '../src/tipos.ts';

const INICIO_DE_SESION = 'https://pagos.uaa.edu.py/login';
const TOTAL_DE_CUOTAS = 'app-details .parrafo_total';
const VENTANA_DE_CUOTAS = `ion-modal ${TOTAL_DE_CUOTAS}`;
const VENTANA_YA_ABIERTA =
  'body:not(:has(ion-loading)) ion-modal:not(:has(ion-backdrop[style*="pointer-events"]))';
const SALIR_EN_LA_LISTA =
  'app-menu ion-menu ion-list > ion-item:has(> ion-icon[name="exit-outline"])';
const SALIR_EN_LA_CABECERA = 'app-menu ion-menu ion-header ion-menu-toggle > a:last-of-type';

export const sesion = {
  portal: 'portal-pagos',
  inicio: {
    direccion: INICIO_DE_SESION,
    usuario: { selector: 'app-login ion-input[name=user] input' },
    contrasena: { selector: 'app-login ion-input[name=password] input' },
    enviar: { rol: 'button', nombre: 'Ingresar' },
    llegada: 'app-procesar-pago .total-importe',
  },
  caducada: {
    visible: 'app-login:not(.ion-page-hidden) ion-input[name=password] input',
    ausente: 'app-menu',
  },
  cierre: {
    control: {
      selector: SALIR_EN_LA_LISTA,
      posicion: 1,
      motivo: '«Salir» no tiene rol de botón ni de enlace, y hay dos controles con ese texto',
    },
    texto: 'Salir',
    ventana: { visible: VENTANA_DE_CUOTAS, cerrar: { rol: 'button', patron: '(?:.+ )?Cancelar' } },
    llegada: 'app-login ion-input[name=user]',
  },
  controlesProhibidos: [{ selector: SALIR_EN_LA_LISTA }, { selector: SALIR_EN_LA_CABECERA }],
} satisfies SesionDeclarada;

export const anonimizacion = {
  portal: 'portal-pagos',
  zonas: [
    { selector: 'app-menu ion-menu ion-header h6 strong', texto: true },
    { selector: 'app-procesar-pago .total-importe', texto: true },
    {
      selector: 'app-procesar-pago ion-row.title ~ ion-row:not(.row_total) ion-col',
      texto: true,
    },
    { selector: 'ion-modal app-details .total-importe', texto: true },
    {
      selector: 'ion-modal app-details ion-row.title ~ ion-row:not(.row_total) ion-col',
      texto: true,
    },
  ],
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
    codigo: 'T11',
    portal: 'portal-pagos',
    nombre: 'Pagar una cuota, hasta antes de pagar',
    requiereSesion: true,
    controlesProhibidos: [
      'Pagos sin contraseña',
      'Realizar pago con tarjeta',
      'Realizar pago con ZIMPLE',
      'Aceptar',
    ],
    pasos: [
      {
        id: 'T11-01',
        descripcion: 'Inicio de sesión del portal de pagos, con el formulario sin enviar',
        accion: { tipo: 'navegar', direccion: INICIO_DE_SESION },
        esperar: { selector: 'app-login ion-input[name=user]' },
      },
      {
        id: 'T11-02',
        descripcion: 'Página de pago, la pantalla que se abre al iniciar sesión',
        accion: { tipo: 'iniciarSesion' },
        esperar: {
          selector:
            'body:not(:has(ion-loading)):has(app-login.ion-page-hidden) app-procesar-pago .total-importe',
        },
      },
      {
        id: 'T11-03',
        descripcion: 'Ventana «Selección de cuotas a abonar», sin aceptar',
        accion: { tipo: 'clic', rol: 'button', patron: '(?:add outline )?Vencimientos de cuotas' },
        esperar: { selector: `${VENTANA_YA_ABIERTA} ${TOTAL_DE_CUOTAS}` },
        ultimoPermitido: true,
      },
    ],
  },
] satisfies Flujo[];
