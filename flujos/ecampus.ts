import type { SesionDeclarada } from '../src/tipos.ts';

export const sesion = {
  portal: 'ecampus',
  inicio: {
    direccion: 'https://e.uaa.edu.py/login/index.php',
    usuario: { selector: 'form#login input#username' },
    contrasena: { nombre: 'Contraseña' },
    enviar: { rol: 'button', nombre: 'Acceder' },
    llegada: '[data-region=courses-view] [data-region=course-content] a.coursename',
  },
  caducada: { direccion: 'https://e.uaa.edu.py/principal.html?errorcode=4' },
  cierre: {
    control: { rol: 'link', nombre: 'Cerrar sesión' },
    direccion: 'https://e.uaa.edu.py/my/courses.php',
    llegada: '#carousel-indicators .carousel-item.active img',
  },
} satisfies SesionDeclarada;
