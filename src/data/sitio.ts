import type { Agent } from '../types/crm';
import type { NombreIcono } from '../types/ui';

const rawWebUrl =
  (import.meta.env.PUBLIC_WEB_URL as string | undefined) ||
  'https://inmobiliaria-landing-dun.vercel.app';

const rawApiUrl = (import.meta.env.PUBLIC_API_URL as string | undefined) || '';

const rawAnalyticsApiUrl =
  (import.meta.env.PUBLIC_ANALYTICS_API_URL as string | undefined) || '';

const rawGtmId = (import.meta.env.PUBLIC_GTM_ID as string | undefined)?.trim() || '';

export const CRM_BRAND = {
  name: 'Lucas Herrera',
  fullName: 'Lucas Herrera Negocios Inmobiliarios',
  shortTag: 'CRM Interno',
  city: 'Olavarría, Buenos Aires',
  cityShort: 'Olavarría',
  webPublicUrl: rawWebUrl.replace(/\/+$/, ''),
  apiUrl: rawApiUrl.replace(/\/+$/, ''),
  analyticsApiUrl: rawAnalyticsApiUrl.replace(/\/+$/, ''),
  gtmId: rawGtmId,
} as const;

export const CRM_NAV: {
  href: string;
  label: string;
  icon: NombreIcono;
}[] = [
  { href: '/', label: 'Hoy', icon: 'home' },
  { href: '/pipeline', label: 'Pipeline', icon: 'columns-3' },
  { href: '/propiedades', label: 'Propiedades', icon: 'building-2' },
  { href: '/cobros', label: 'Cobros', icon: 'wallet' },
  { href: '/dashboard', label: 'Dashboard', icon: 'bar-chart-3' },
];

export const AGENTES: Agent[] = [
  { id: 'a1', name: 'Lucas Herrera', initials: 'LH' },
  { id: 'a2', name: 'Sofía Gómez', initials: 'SG' },
  { id: 'a3', name: 'Martín Díaz', initials: 'MD' },
  { id: 'a4', name: 'Camila Pérez', initials: 'CP' },
];

export const AGENTE_ACTUAL_ID = 'a1';
