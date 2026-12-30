// Íconos SVG inline disponibles en Icono.astro para todo el CRM.
export type NombreIcono =
  | 'activity'
  | 'alert-triangle'
  | 'arrow-right'
  | 'bar-chart-3'
  | 'building-2'
  | 'calendar'
  | 'calculator'
  | 'check'
  | 'check-check'
  | 'check-circle'
  | 'chevron-right'
  | 'clock'
  | 'columns-3'
  | 'compass'
  | 'external-link'
  | 'eye'
  | 'grip-vertical'
  | 'home'
  | 'image-plus'
  | 'mail'
  | 'map-pin'
  | 'megaphone'
  | 'mouse-pointer-click'
  | 'pencil'
  | 'phone'
  | 'plus'
  | 'rotate-ccw'
  | 'search'
  | 'send'
  | 'smartphone'
  | 'star'
  | 'sticky-note'
  | 'trash-2'
  | 'trending-up'
  | 'user'
  | 'user-plus'
  | 'wallet'
  | 'whatsapp'
  | 'x';

export interface ToastMensaje {
  type?: 'success' | 'error';
  title: string;
  description?: string;
  duration?: number;
  actionLabel?: string;
  actionEvent?: {
    name: string;
    detail?: unknown;
  };
}

export interface OpcionSelector {
  value: string;
  label: string;
}
