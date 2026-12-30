import type { PropiedadCrm } from './propiedad';

export const CAPTACION_STAGES = [
  'Nuevo',
  'Contactado',
  'Visita de tasación',
  'Tasación entregada',
  'Captada',
] as const;

export const VENTA_STAGES = [
  'Consulta',
  'Contactado',
  'Visita',
  'Oferta',
  'Reserva',
  'Cerrada',
] as const;

export const ALQUILER_STAGES = [
  'Consulta',
  'Contactado',
  'Visita',
  'Documentación',
  'Contrato firmado',
] as const;

export const ORIGINS = [
  'Zonaprop',
  'Argenprop',
  'MercadoLibre',
  'Web propia',
  'WhatsApp',
  'Referido',
] as const;

export const AD_CHANNELS = [
  'Zonaprop Destacado',
  'Argenprop',
  'Instagram Ads',
  'Google Ads',
] as const;

export type CaptacionStage = (typeof CAPTACION_STAGES)[number];
export type VentaStage = (typeof VENTA_STAGES)[number];
export type AlquilerStage = (typeof ALQUILER_STAGES)[number];
export type Stage = CaptacionStage | VentaStage | AlquilerStage;
export type OperationType = 'venta' | 'alquiler';
export type PipelineType = 'captacion' | OperationType;
export type Origin = (typeof ORIGINS)[number];
export type Period = 7 | 30 | 90;
export type DashboardView = 'negocio' | 'propiedades' | 'web';

export interface Agent {
  id: string;
  name: string;
  initials: string;
}

export type ActivityType = 'created' | 'call' | 'message' | 'visit' | 'note' | 'stage';

export interface Activity {
  id: string;
  type: ActivityType;
  date: string;
  title: string;
  description?: string;
}

export interface WhatsAppMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  text: string;
  sentAt: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string;
  origin: Origin;
  agentId: string;
  propertyId: string;
  pipeline: PipelineType;
  stage: Stage;
  createdAt: string;
  lastContactAt: string | null;
  nextFollowUpAt: string | null;
  firstResponseMinutes: number | null;
  stageEnteredAt: string;
  visitAt: string | null;
  activities: Activity[];
  messages: WhatsAppMessage[];
  unreadMessages: number;
}

export type NewLeadInput = Pick<
  Lead,
  'name' | 'phone' | 'email' | 'origin' | 'agentId' | 'propertyId' | 'pipeline'
> & {
  stage?: Stage;
  note?: string;
};

export interface RentCharge {
  id: string;
  tenantName: string;
  phone: string;
  propertyAddress: string;
  amountArs: number;
  dueDate: string;
  paidAt: string | null;
}

export interface WebFunnelStep {
  id: string;
  label: string;
  eventName: string;
  count: number;
  rateFromPrevious: number | null;
  rateLabel?: string;
}

export interface PropertyWebMetric {
  property: PropiedadCrm;
  views: number;
  whatsappClicks: number;
  formInquiries: number;
  totalInquiries: number;
  conversionRate: number;
  lowConversionAlert: boolean;
}

export interface DemandBarItem {
  label: string;
  count: number;
  percentage: number;
}

export interface WebAnalyticsSnapshot {
  period: Period;
  source: 'demo' | 'api';
  totalSessions: number;
  propertyViews: number;
  whatsappClicks: number;
  formInquiries: number;
  totalInquiries: number;
  clickToInquiryRate: number;
  valuationRequests: number;
  mobileShare: number;
  mapInteractions: {
    pinClicks: number;
    mobileExpands: number;
  };
  funnel: WebFunnelStep[];
  properties: PropertyWebMetric[];
  demand: {
    operations: DemandBarItem[];
    types: DemandBarItem[];
    rooms: DemandBarItem[];
    filters: DemandBarItem[];
  };
  trackedEvents: {
    event: string;
    label: string;
    count: number;
  }[];
}

export interface CrmEstado {
  agentes: Agent[];
  propiedades: PropiedadCrm[];
  leads: Lead[];
  rentCharges: RentCharge[];
}
