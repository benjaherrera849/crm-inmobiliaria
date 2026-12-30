import {
  ALQUILER_STAGES,
  CAPTACION_STAGES,
  ORIGINS,
  VENTA_STAGES,
  type Activity,
  type ActivityType,
  type Agent,
  type Lead,
  type NewLeadInput,
  type Origin,
  type Period,
  type PipelineType,
  type RentCharge,
  type Stage,
} from '../types/crm';
import type { PropiedadCrm } from '../types/propiedad';

export const TIME_ZONE = 'America/Argentina/Buenos_Aires';

export function escapeHtml(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getProperty(propiedades: PropiedadCrm[], propertyId: string): PropiedadCrm | undefined {
  return propiedades.find((property) => property.id === propertyId) ?? propiedades[0];
}

export function getAgent(agentes: Agent[], agentId: string): Agent {
  return agentes.find((agent) => agent.id === agentId) ?? agentes[0]!;
}

export function getStages(pipeline: PipelineType): readonly Stage[] {
  if (pipeline === 'captacion') return CAPTACION_STAGES;
  if (pipeline === 'alquiler') return ALQUILER_STAGES;
  return VENTA_STAGES;
}

export function getPipelineLabel(pipeline: PipelineType): string {
  if (pipeline === 'captacion') return 'Captación';
  if (pipeline === 'alquiler') return 'Alquiler';
  return 'Venta';
}

export function formatRelative(isoDate: string, now = Date.now()): string {
  const elapsedMinutes = Math.max(0, Math.floor((now - new Date(isoDate).getTime()) / 60_000));
  if (elapsedMinutes < 1) return 'recién';
  if (elapsedMinutes < 60) return `hace ${elapsedMinutes} min`;
  const hours = Math.floor(elapsedMinutes / 60);
  if (hours < 24) return `hace ${hours} hs`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

export function daysInStage(lead: Lead, now = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(lead.stageEnteredAt).getTime()) / 86_400_000));
}

export function formatUsd(priceUsd: number): string {
  return `USD ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(priceUsd)}`;
}

export function formatArs(amountArs: number): string {
  return `$ ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(amountArs)}`;
}

export function formatPrecioPropiedad(valor: number | null, moneda: string | null): string {
  if (valor == null) return '—';
  return moneda === 'ARS' ? formatArs(valor) : formatUsd(valor);
}

// Devuelve el precio de referencia para resúmenes y tablas de métricas.
export function obtenerPrecioReferencia(property: PropiedadCrm | undefined): string {
  if (!property) return '—';
  if (property.enVenta && property.precioVenta != null) {
    return formatPrecioPropiedad(property.precioVenta, property.monedaVenta);
  }
  if (property.enAlquiler && property.precioAlquiler != null) {
    return `${formatPrecioPropiedad(property.precioAlquiler, property.monedaAlquiler)} / mes`;
  }
  return 'Consultar';
}

export function formatDueDate(dueDate: string): string {
  const [year, month, day] = dueDate.split('-').map(Number);
  const date = new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1, 12));
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
  }).format(date);
}

function localDateKey(isoDate: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(isoDate));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

function localMonthKey(isoDate: string): string {
  return localDateKey(isoDate).slice(0, 7);
}

export function isRentChargeOverdue(charge: RentCharge, now = new Date()): boolean {
  if (charge.paidAt !== null) return false;
  return charge.dueDate < localDateKey(now.toISOString());
}

export function getRentChargesSummary(charges: RentCharge[], now = new Date()) {
  const pending = charges.filter((charge) => charge.paidAt === null);
  const paidCount = charges.length - pending.length;
  const overdueCount = pending.filter((charge) => isRentChargeOverdue(charge, now)).length;
  const pendingAmountArs = pending.reduce((sum, charge) => sum + charge.amountArs, 0);
  return {
    totalCount: charges.length,
    paidCount,
    pendingCount: pending.length,
    overdueCount,
    pendingAmountArs,
  };
}

export function getOverdueRentSummary(charges: RentCharge[], now = new Date()) {
  const overdue = charges.filter((charge) => isRentChargeOverdue(charge, now));
  return {
    count: overdue.length,
    amountArs: overdue.reduce((sum, charge) => sum + charge.amountArs, 0),
  };
}

export function buildRentWhatsAppUrl(charge: RentCharge): string {
  const digits = charge.phone.replace(/\D/g, '');
  const message = `Hola ${charge.tenantName}, ¿cómo estás? Te escribimos de Lucas Herrera Negocios Inmobiliarios para recordarte el alquiler de ${charge.propertyAddress} por ${formatArs(charge.amountArs)}. Cuando puedas, envianos el comprobante. ¡Muchas gracias!`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildLeadWhatsAppUrl(lead: Lead, propiedades: PropiedadCrm[]): string {
  const digits = lead.phone.replace(/\D/g, '');
  const property = getProperty(propiedades, lead.propertyId);
  const ref = property
    ? `${property.tipo.toLowerCase()} en ${property.barrio} (${property.direccion})`
    : 'tu propiedad';
  const message = `Hola ${lead.name}, ¿cómo estás? Te escribimos de Lucas Herrera Negocios Inmobiliarios por tu consulta sobre ${ref}.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function propertyLabel(lead: Lead, propiedades: PropiedadCrm[]): string {
  const property = getProperty(propiedades, lead.propertyId);
  return property ? `${property.tipo} · ${property.barrio}` : 'Propiedad sin asignar';
}

export function formatVisitTime(isoDate: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(isoDate));
}

export function getNewLeads(leads: Lead[], pinnedLeadId?: string | null): Lead[] {
  return leads
    .filter(
      (lead) =>
        lead.lastContactAt === null && (lead.stage === 'Nuevo' || lead.stage === 'Consulta'),
    )
    .sort((a, b) => {
      if (pinnedLeadId && a.id === pinnedLeadId) return -1;
      if (pinnedLeadId && b.id === pinnedLeadId) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
}

export function getPendingFollowUps(leads: Lead[], now = Date.now()): Lead[] {
  return leads
    .filter((lead) => lead.nextFollowUpAt && new Date(lead.nextFollowUpAt).getTime() <= now)
    .sort((a, b) => (a.nextFollowUpAt ?? '').localeCompare(b.nextFollowUpAt ?? ''));
}

export function getTodayVisits(leads: Lead[], now = new Date()): Lead[] {
  const today = localDateKey(now.toISOString());
  return leads
    .filter((lead) => lead.visitAt && localDateKey(lead.visitAt) === today)
    .sort((a, b) => (a.visitAt ?? '').localeCompare(b.visitAt ?? ''));
}

export function isUnansweredOver24Hours(lead: Lead, now = Date.now()): boolean {
  return lead.lastContactAt === null && now - new Date(lead.createdAt).getTime() > 86_400_000;
}

export function formatResponseTime(minutes: number | null): string {
  if (minutes === null) return 'Sin datos';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = Math.round(minutes % 60);
  return remainingMinutes ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
}

function isConversion(stage: Stage): boolean {
  return (
    stage === 'Captada' ||
    stage === 'Reserva' ||
    stage === 'Cerrada' ||
    stage === 'Contrato firmado'
  );
}

export function getDashboardMetrics(leads: Lead[], period: Period, now = Date.now()) {
  const cutoff = now - period * 86_400_000;
  const periodLeads = leads.filter((lead) => new Date(lead.createdAt).getTime() >= cutoff);
  const total = periodLeads.length;

  const originStats = ORIGINS.map((origin) => {
    const count = periodLeads.filter((lead) => lead.origin === origin).length;
    return { origin, count, percentage: total ? Math.round((count / total) * 100) : 0 };
  });

  const portalOrigins: Origin[] = ['Zonaprop', 'Argenprop', 'MercadoLibre'];
  const portalLeads = periodLeads.filter((lead) => portalOrigins.includes(lead.origin));
  const referralLeads = periodLeads.filter((lead) => lead.origin === 'Referido');
  const portalConversions = portalLeads.filter((lead) => isConversion(lead.stage)).length;
  const referralConversions = referralLeads.filter((lead) => isConversion(lead.stage)).length;

  const responseTimes = periodLeads
    .map((lead) => lead.firstResponseMinutes)
    .filter((minutes): minutes is number => minutes !== null);
  const averageResponseMinutes = responseTimes.length
    ? responseTimes.reduce((sum, minutes) => sum + minutes, 0) / responseTimes.length
    : null;

  const saleLeads = periodLeads.filter((lead) => lead.pipeline === 'venta');
  const funnel = VENTA_STAGES.map((stage, index) => ({
    stage,
    count: saleLeads.filter((lead) => {
      const leadIndex = VENTA_STAGES.indexOf(lead.stage as (typeof VENTA_STAGES)[number]);
      return leadIndex >= index;
    }).length,
  }));

  const month = localMonthKey(new Date(now).toISOString());
  const inCurrentMonth = leads.filter((lead) => localMonthKey(lead.stageEnteredAt) === month);

  return {
    total,
    saleCount: saleLeads.length,
    originStats,
    portalShare: total ? Math.round((portalLeads.length / total) * 100) : 0,
    portalConversion: portalLeads.length
      ? Math.round((portalConversions / portalLeads.length) * 100)
      : 0,
    referralConversion: referralLeads.length
      ? Math.round((referralConversions / referralLeads.length) * 100)
      : 0,
    averageResponseMinutes,
    staleCount: getPendingFollowUps(periodLeads, now).length,
    captured: inCurrentMonth.filter((lead) => lead.stage === 'Captada').length,
    closed: inCurrentMonth.filter((lead) => lead.stage === 'Cerrada').length,
    funnel,
  };
}

export function getPropertyPerformanceMetrics(
  leads: Lead[],
  propiedades: PropiedadCrm[],
  period: Period,
  now = Date.now(),
) {
  const cutoff = now - period * 86_400_000;
  const periodLeads = leads.filter((lead) => new Date(lead.createdAt).getTime() >= cutoff);

  const rows = propiedades
    .map((property) => {
      const propertyLeads = periodLeads.filter((lead) => lead.propertyId === property.id);
      const visits = propertyLeads.filter(
        (lead) =>
          lead.stage === 'Visita' ||
          lead.stage === 'Visita de tasación' ||
          lead.activities.some((activity) => activity.type === 'visit'),
      ).length;
      const adCount = property.adChannels.length;
      return {
        property,
        adCount,
        isAdvertised: adCount > 0,
        inquiries: propertyLeads.length,
        visits,
      };
    })
    .sort((a, b) => b.inquiries - a.inquiries || b.adCount - a.adCount);

  const advertised = rows.filter((row) => row.isAdvertised);
  const organic = rows.filter((row) => !row.isAdvertised);
  const avgInquiriesAdvertised = advertised.length
    ? advertised.reduce((sum, row) => sum + row.inquiries, 0) / advertised.length
    : 0;
  const avgInquiriesOrganic = organic.length
    ? organic.reduce((sum, row) => sum + row.inquiries, 0) / organic.length
    : 0;
  const liftMultiplier =
    avgInquiriesOrganic > 0 ? avgInquiriesAdvertised / avgInquiriesOrganic : null;

  return {
    rows,
    advertisedCount: advertised.length,
    organicCount: organic.length,
    avgInquiriesAdvertised,
    avgInquiriesOrganic,
    liftMultiplier,
  };
}

export function buildManualLead(input: NewLeadInput, now = new Date()): Lead {
  const createdAt = now.toISOString();
  const validStages = getStages(input.pipeline);
  const stage: Stage =
    input.stage && validStages.includes(input.stage) ? input.stage : validStages[0]!;
  const id = `manual-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanNote = input.note?.trim();

  const activities: Activity[] = [
    {
      id: `${id}-created`,
      type: 'created',
      date: createdAt,
      title: `Lead de ${getPipelineLabel(input.pipeline).toLowerCase()} creado`,
      description: `Ingresó desde ${input.origin} · carga manual`,
    },
  ];

  if (cleanNote) {
    activities.unshift({
      id: `${id}-note`,
      type: 'note',
      date: createdAt,
      title: 'Nota inicial',
      description: cleanNote,
    });
  }

  return {
    id,
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email.trim(),
    origin: input.origin,
    agentId: input.agentId,
    propertyId: input.propertyId,
    pipeline: input.pipeline,
    stage,
    createdAt,
    lastContactAt: null,
    nextFollowUpAt: null,
    firstResponseMinutes: null,
    stageEnteredAt: createdAt,
    visitAt: null,
    activities,
    messages: [],
    unreadMessages: 0,
  };
}

export function nextActivityTitle(type: ActivityType): string {
  const titles: Record<ActivityType, string> = {
    created: 'Lead creado',
    call: 'Llamada iniciada',
    message: 'WhatsApp abierto',
    visit: 'Visita marcada como realizada',
    note: 'Nota agregada',
    stage: 'Etapa actualizada',
  };
  return titles[type];
}
