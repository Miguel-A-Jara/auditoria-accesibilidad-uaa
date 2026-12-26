import type { SesionDeclarada } from '../src/tipos.ts';

const SALIR_EN_LA_LISTA =
  'app-menu ion-menu ion-list > ion-item:has(> ion-icon[name="exit-outline"])';
const SALIR_EN_LA_CABECERA = 'app-menu ion-menu ion-header ion-menu-toggle > a:last-of-type';

export const sesion = {
  portal: 'portal-pagos',
  inicio: {
    direccion: 'https://pagos.uaa.edu.py/login',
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
    llegada: 'app-login ion-input[name=user]',
  },
  controlesProhibidos: [{ selector: SALIR_EN_LA_LISTA }, { selector: SALIR_EN_LA_CABECERA }],
} satisfies SesionDeclarada;
