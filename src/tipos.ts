export type Portal = 'sitio-institucional' | 'ecampus' | 'uaapp-web' | 'portal-pagos';
export type Severidad = 'critica' | 'grave' | 'moderada' | 'menor';
export type Nivel = 'A' | 'AA';
export type TemaColor = 'claro' | 'oscuro';
export type TipoComponente = 'carrusel' | 'afiche';

export interface Ejecucion {
  id: string;
  iniciadaEn: string;
  finalizadaEn: string | null;
  flujos: string[];
  pasosNoAlcanzados: PasoNoAlcanzado[];
  etiquetasAxe: string[];
  versiones: {
    herramienta: string;
    node: string;
    playwright: string;
    axeCore: string;
    navegador: string;
  };
  entorno: {
    sistemaOperativo: string;
    agenteUsuario: string;
    anchoVentana: number;
    altoVentana: number;
    temaColor: TemaColor;
  };
}

export interface PasoNoAlcanzado {
  flujo: string;
  paso: string;
  motivo: string;
}

export interface EstadoCapturado {
  idEjecucion: string;
  portal: Portal;
  flujo: string;
  paso: string;
  descripcion: string;
  direccion: string;
  requiereSesion: boolean;
  accionesSinAuditar: AccionSinAuditar[];
  capturadoEn: string;
  archivos: {
    html: string;
    captura: string;
    axeCrudo: string;
  };
  componentes: ComponenteCapturado[];
  documentos: DocumentoDetectado[];
  violaciones: Violacion[];
}

export interface ComponenteCapturado {
  id: string;
  tipo: TipoComponente;
  zona: string;
  textosAlternativos: (string | null)[];
  archivos: {
    html: string;
    captura: string;
    axeCrudo: string;
  };
}

export interface DocumentoDetectado {
  texto: string;
  direccion: string;
}

export interface Violacion {
  regla: string;
  criterios: string[];
  nivel: Nivel | null;
  severidad: Severidad;
  selector: string;
  fragmentoHtml: string;
  resumenFalla: string;
  componente?: string;
}

export interface Flujo {
  codigo: string;
  portal: Portal;
  nombre: string;
  requiereSesion: boolean;
  provisional?: boolean;
  controlesProhibidos?: ControlProhibido[];
  pasos: Paso[];
}

export interface Paso {
  id: string;
  descripcion: string;
  accionesSinAuditar?: AccionSinAuditar[];
  accion: Accion;
  requiereDatosDe?: string;
  esperar: {
    selector: string;
    milisegundos?: number;
    unico?: boolean;
    sinDatos?: { selector: string; motivo: string };
  };
  componentes?: ComponenteDeclarado[];
  controlesProhibidos?: ControlProhibido[];
  ultimoPermitido?: boolean;
}

export type AccionSinAuditar =
  | { tipo: 'navegar'; direccion: string }
  | ({ tipo: 'clic' } & Control)
  | { tipo: 'esperar'; selector: string };

export type Accion = AccionSinAuditar | { tipo: 'iniciarSesion' };

export type Rol = 'button' | 'link' | 'radio';

export type Control =
  | { rol: Rol; nombre: string }
  | { rol: Rol; patron: string }
  | { selector: string; posicion: number | 'ultimo'; motivo: string };

export type ControlProhibido =
  | string
  | { patron: string }
  | { selector: string }
  | { nombre: string; salvo: string };

export type ComponenteDeclarado = CarruselDeclarado | AficheDeclarado;

export interface CarruselDeclarado {
  tipo: 'carrusel';
  prefijo: string;
  zona: string;
  diapositiva: string;
  avanzar: Control;
  cantidadPrevista?: number;
}

export interface AficheDeclarado {
  tipo: 'afiche';
  prefijo: string;
  zona: string;
  cantidadPrevista?: number;
}

export interface SesionDeclarada {
  portal: Portal;
  inicio: {
    direccion: string;
    usuario: Campo;
    contrasena: Campo;
    enviar: Control;
    llegada: string;
  };
  caducada: SenalDeCaducidad;
  cierre: {
    control: Control;
    texto?: string;
    direccion?: string;
    ventana?: { visible: string; cerrar: Control };
    deshacer?: { visible: string; controles: Control[] };
    llegada: string;
  };
  lecturasPermitidas?: string[];
  controlesProhibidos?: ControlProhibido[];
}

export type SenalDeCaducidad =
  | { direccion: string; comprobarEn?: string }
  | { visible: string; ausente: string };

export type Campo = { nombre: string } | { selector: string };

export interface AnonimizacionDeclarada {
  portal: Portal;
  zonas: ZonaPersonal[];
  pantallasSinDatos?: PantallaSinDatos[];
  valores?: ValorDeclarado[];
}

export interface PantallaSinDatos {
  selector: string;
  elementos: string[];
  textos: string;
}

export interface ZonaPersonal {
  selector: string;
  texto?: boolean;
  atributos?: string[];
  imagen?: boolean;
}

export type DatoDeSesion = 'nombre' | 'identificador' | 'claveDeSesion' | 'documento' | 'correo';

export type ValorDeclarado = { dato: DatoDeSesion } & OrigenDelValor;

export type OrigenDelValor =
  | { selector: string; atributo?: string }
  | { variable: string }
  | { almacenamiento: string };
