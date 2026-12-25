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

export interface EstadoCapturado {
  idEjecucion: string;
  portal: Portal;
  flujo: string;
  paso: string;
  descripcion: string;
  direccion: string;
  requiereSesion: boolean;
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
  pasos: Paso[];
}

export interface Paso {
  id: string;
  descripcion: string;
  accion:
    | { tipo: 'navegar'; direccion: string }
    | ({ tipo: 'clic' } & Control)
    | { tipo: 'esperar'; selector: string };
  esperar: { selector: string; milisegundos?: number };
  componentes?: ComponenteDeclarado[];
  controlesProhibidos?: string[];
  ultimoPermitido?: boolean;
}

export interface Control {
  rol: 'button' | 'link';
  nombre: string;
}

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
