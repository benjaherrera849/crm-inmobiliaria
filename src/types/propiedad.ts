export type TipoPropiedadCrm = 'Casa' | 'Departamento' | 'PH' | 'Terreno' | 'Local';
export type MonedaPropiedad = 'USD' | 'ARS';
export type CanalPauta = 'Zonaprop Destacado' | 'Argenprop' | 'Instagram Ads' | 'Google Ads';

export interface PropiedadImagen {
  id: string;
  url: string;
  esPrincipal: boolean;
}

// Modelo unificado de propiedad en el CRM, alineado con el contrato público de inmobiliaria-frontend.
export interface PropiedadCrm {
  id: string;
  titulo: string;
  tipo: TipoPropiedadCrm;
  direccion: string;
  barrio: string;
  ciudad: string;
  descripcion: string;
  enVenta: boolean;
  precioVenta: number | null;
  monedaVenta: MonedaPropiedad | null;
  enAlquiler: boolean;
  precioAlquiler: number | null;
  monedaAlquiler: MonedaPropiedad | null;
  expensas?: string;
  plazo?: string;
  actualizacion?: string;
  garantia?: string;
  metros: number;
  ambientes: number;
  habitaciones: number;
  banos: number;
  patio: boolean;
  cochera: boolean;
  aptoMascotas: boolean;
  parrilla: boolean;
  aptoCredito: boolean;
  activa: boolean;
  destacada: boolean;
  adChannels: CanalPauta[];
  imagenes: PropiedadImagen[];
}

export type PropiedadCrmInput = Omit<PropiedadCrm, 'id' | 'imagenes'>;
