import type { SesionDeclarada } from '../src/tipos.ts';

export const sesion = {
  portal: 'uaapp-web',
  inicio: {
    direccion: 'https://app.uaa.edu.py:8046/uaapp/login',
    usuario: { selector: 'app-login input[name=username]' },
    contrasena: { selector: 'app-login input[name=password]' },
    enviar: { rol: 'button', nombre: 'Iniciar Sesión' },
    llegada: 'app-home app-noticias ion-card img',
  },
  caducada: { direccion: 'https://app.uaa.edu.py:8046/uaapp/login' },
  cierre: {
    control: {
      selector:
        'ion-router-outlet > :not(.ion-page-hidden) app-header ion-button:has(> ion-icon[name="log-out-sharp"])',
      posicion: 1,
      motivo: 'el botón solo tiene un icono, sin nombre accesible',
    },
    direccion: 'https://app.uaa.edu.py:8046/uaapp/home',
    llegada: 'app-login input[name=username]',
  },
} satisfies SesionDeclarada;
