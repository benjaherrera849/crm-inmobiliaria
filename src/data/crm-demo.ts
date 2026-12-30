import type { Activity, Lead, RentCharge, WhatsAppMessage } from '../types/crm';
import type { PropiedadCrm } from '../types/propiedad';

export const DEMO_NOW = '2026-12-17T01:34:00.000Z';
const DEMO_NOW_MS = new Date(DEMO_NOW).getTime();
const hoursAgo = (hours: number) => new Date(DEMO_NOW_MS - hours * 3_600_000).toISOString();
const daysAgo = (days: number) => hoursAgo(days * 24);

function todayAtBuenosAires(hour: number, minute: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${values['year']}-${values['month']}-${values['day']}T${hh}:${mm}:00-03:00`;
}

type LeadSeed = Omit<
  Lead,
  'nextFollowUpAt' | 'visitAt' | 'activities' | 'messages' | 'unreadMessages'
> & {
  nextFollowUpAt?: string;
  visitAt?: string;
  contactChannel?: 'call' | 'message';
};

function makeLead(seed: LeadSeed, propiedades: PropiedadCrm[]): Lead {
  const { nextFollowUpAt, visitAt, contactChannel = 'message', ...lead } = seed;
  const property = propiedades.find((item) => item.id === lead.propertyId) ?? propiedades[0]!;

  const activities: Activity[] = [
    {
      id: `${lead.id}-created`,
      type: 'created',
      date: lead.createdAt,
      title:
        lead.pipeline === 'captacion'
          ? 'Consulta de tasación recibida'
          : lead.pipeline === 'alquiler'
            ? 'Consulta de alquiler recibida'
            : 'Consulta recibida',
      description: `Ingresó desde ${lead.origin}`,
    },
  ];

  const inboundText =
    lead.pipeline === 'captacion'
      ? `Hola Lucas, quisiera coordinar una tasación para mi ${property.tipo.toLowerCase()} en ${property.barrio} (${property.direccion}).`
      : lead.pipeline === 'alquiler'
        ? `Hola! ¿Sigue disponible para alquilar el ${property.tipo.toLowerCase()} en ${property.barrio}? ¿Qué requisitos piden?`
        : `Hola, vi el aviso de ${property.tipo.toLowerCase()} en ${property.barrio} (${property.direccion}). ¿Podemos coordinar una visita?`;

  const messages: WhatsAppMessage[] = [
    {
      id: `${lead.id}-msg-in`,
      direction: 'inbound',
      text: inboundText,
      sentAt: lead.createdAt,
    },
  ];

  if (lead.lastContactAt) {
    activities.push({
      id: `${lead.id}-contact`,
      type: contactChannel,
      date: lead.lastContactAt,
      title: contactChannel === 'call' ? 'Llamada con el lead' : 'Intercambio de mensajes',
      description:
        lead.stage === 'Contactado'
          ? 'Se retomó el contacto y quedó pendiente el próximo paso.'
          : 'Se avanzó con la oportunidad comercial.',
    });
    messages.push({
      id: `${lead.id}-msg-out`,
      direction: 'outbound',
      text:
        lead.pipeline === 'captacion'
          ? `¡Hola ${lead.name.split(' ')[0]}! Sí, claro. ¿Qué día y horario te queda cómodo para pasar a ver la propiedad?`
          : `¡Hola ${lead.name.split(' ')[0]}! Sí, está disponible. Te paso los detalles y coordinamos cuando puedas.`,
      sentAt: lead.lastContactAt,
    });
  }

  if (visitAt) {
    activities.push({
      id: `${lead.id}-visit`,
      type: 'visit',
      date: visitAt,
      title: lead.pipeline === 'captacion' ? 'Visita de tasación programada' : 'Visita programada',
      description: 'Coordinada por el agente asignado',
    });
  }

  const isUnanswered =
    lead.lastContactAt === null && (lead.stage === 'Nuevo' || lead.stage === 'Consulta');

  return {
    ...lead,
    nextFollowUpAt: nextFollowUpAt ?? null,
    visitAt: visitAt ?? null,
    activities: activities.sort((a, b) => b.date.localeCompare(a.date)),
    messages,
    unreadMessages: isUnanswered ? 1 : 0,
  };
}

export function construirLeadsIniciales(propiedades: PropiedadCrm[]): Lead[] {
  const seeds: LeadSeed[] = [
    { id: 'l1', name: 'Jorge Méndez', phone: '+54 9 2284 46-2781', email: 'jorge.mendez@gmail.com', origin: 'Web propia', agentId: 'a1', propertyId: 'p1', pipeline: 'captacion', stage: 'Nuevo', createdAt: hoursAgo(2), lastContactAt: null, firstResponseMinutes: null, stageEnteredAt: hoursAgo(2) },
    { id: 'l2', name: 'Ana Peralta', phone: '+54 9 2284 45-5093', email: 'ana.peralta@gmail.com', origin: 'Zonaprop', agentId: 'a2', propertyId: 'p2', pipeline: 'captacion', stage: 'Contactado', createdAt: daysAgo(4), lastContactAt: daysAgo(4), nextFollowUpAt: hoursAgo(3), firstResponseMinutes: 180, stageEnteredAt: daysAgo(4), contactChannel: 'call' },
    { id: 'l3', name: 'Ricardo Luna', phone: '+54 9 2284 46-1550', email: 'ricardo.luna@hotmail.com', origin: 'Referido', agentId: 'a1', propertyId: 'p3', pipeline: 'captacion', stage: 'Visita de tasación', createdAt: daysAgo(6), lastContactAt: hoursAgo(20), firstResponseMinutes: 35, stageEnteredAt: hoursAgo(20), visitAt: todayAtBuenosAires(11, 30), contactChannel: 'call' },
    { id: 'l4', name: 'Lucía Fernández', phone: '+54 9 2284 44-4128', email: 'lu.fernandez@gmail.com', origin: 'Argenprop', agentId: 'a3', propertyId: 'p4', pipeline: 'captacion', stage: 'Tasación entregada', createdAt: daysAgo(12), lastContactAt: daysAgo(6), firstResponseMinutes: 240, stageEnteredAt: daysAgo(5) },
    { id: 'l5', name: 'Martín Suárez', phone: '+54 9 2284 46-9834', email: 'martin.suarez@gmail.com', origin: 'Referido', agentId: 'a2', propertyId: 'p5', pipeline: 'captacion', stage: 'Captada', createdAt: daysAgo(9), lastContactAt: daysAgo(2), firstResponseMinutes: 20, stageEnteredAt: daysAgo(2), contactChannel: 'call' },
    { id: 'l6', name: 'Carolina Pinto', phone: '+54 9 2284 45-0672', email: 'caro.pinto@gmail.com', origin: 'MercadoLibre', agentId: 'a4', propertyId: 'p6', pipeline: 'captacion', stage: 'Nuevo', createdAt: hoursAgo(30), lastContactAt: null, firstResponseMinutes: null, stageEnteredAt: hoursAgo(30) },
    { id: 'l7', name: 'Diego Sosa', phone: '+54 9 2284 45-8318', email: 'diego.sosa@gmail.com', origin: 'WhatsApp', agentId: 'a1', propertyId: 'p7', pipeline: 'captacion', stage: 'Contactado', createdAt: daysAgo(15), lastContactAt: daysAgo(5), nextFollowUpAt: daysAgo(1), firstResponseMinutes: 90, stageEnteredAt: daysAgo(5), contactChannel: 'call' },
    { id: 'l8', name: 'Elena Quiroga', phone: '+54 9 2284 46-5904', email: 'elena.quiroga@gmail.com', origin: 'Web propia', agentId: 'a3', propertyId: 'p8', pipeline: 'captacion', stage: 'Captada', createdAt: daysAgo(60), lastContactAt: daysAgo(4), firstResponseMinutes: 45, stageEnteredAt: daysAgo(4) },
    { id: 'l9', name: 'María José Costa', phone: '+54 9 2284 44-0291', email: 'majocosta@gmail.com', origin: 'Zonaprop', agentId: 'a1', propertyId: 'p5', pipeline: 'venta', stage: 'Consulta', createdAt: hoursAgo(2), lastContactAt: null, firstResponseMinutes: null, stageEnteredAt: hoursAgo(2) },
    { id: 'l10', name: 'Pablo Giménez', phone: '+54 9 2284 46-8047', email: 'pablo.gimenez@gmail.com', origin: 'Argenprop', agentId: 'a2', propertyId: 'p2', pipeline: 'venta', stage: 'Contactado', createdAt: daysAgo(3), lastContactAt: daysAgo(2), firstResponseMinutes: 90, stageEnteredAt: daysAgo(2) },
    { id: 'l11', name: 'Sofía Martínez', phone: '+54 9 2284 44-2765', email: 'sofia.martinez@gmail.com', origin: 'MercadoLibre', agentId: 'a3', propertyId: 'p9', pipeline: 'venta', stage: 'Contactado', createdAt: daysAgo(4), lastContactAt: daysAgo(4), nextFollowUpAt: hoursAgo(6), firstResponseMinutes: 75, stageEnteredAt: daysAgo(4) },
    { id: 'l12', name: 'Nicolás Vera', phone: '+54 9 2284 46-3119', email: 'nico.vera@gmail.com', origin: 'Zonaprop', agentId: 'a4', propertyId: 'p1', pipeline: 'venta', stage: 'Visita', createdAt: daysAgo(8), lastContactAt: hoursAgo(22), firstResponseMinutes: 130, stageEnteredAt: hoursAgo(22), visitAt: todayAtBuenosAires(16, 30), contactChannel: 'call' },
    { id: 'l13', name: 'Florencia Duarte', phone: '+54 9 2284 45-9620', email: 'flor.duarte@gmail.com', origin: 'Referido', agentId: 'a1', propertyId: 'p6', pipeline: 'venta', stage: 'Oferta', createdAt: daysAgo(6), lastContactAt: hoursAgo(8), firstResponseMinutes: 25, stageEnteredAt: hoursAgo(8), contactChannel: 'call' },
    { id: 'l14', name: 'Andrés Cáceres', phone: '+54 9 2284 46-7384', email: 'andres.caceres@gmail.com', origin: 'Referido', agentId: 'a2', propertyId: 'p3', pipeline: 'venta', stage: 'Reserva', createdAt: daysAgo(20), lastContactAt: hoursAgo(12), firstResponseMinutes: 15, stageEnteredAt: daysAgo(1), contactChannel: 'call' },
    { id: 'l15', name: 'Valeria Campos', phone: '+54 9 2284 45-1936', email: 'vale.campos@gmail.com', origin: 'Referido', agentId: 'a3', propertyId: 'p8', pipeline: 'venta', stage: 'Cerrada', createdAt: daysAgo(28), lastContactAt: daysAgo(1), firstResponseMinutes: 30, stageEnteredAt: daysAgo(1), contactChannel: 'call' },
    { id: 'l16', name: 'Tomás Aguirre', phone: '+54 9 2284 46-0578', email: 'tomas.aguirre@gmail.com', origin: 'Web propia', agentId: 'a4', propertyId: 'p10', pipeline: 'alquiler', stage: 'Consulta', createdAt: hoursAgo(4), lastContactAt: null, firstResponseMinutes: null, stageEnteredAt: hoursAgo(4) },
    { id: 'l17', name: 'Micaela Roldán', phone: '+54 9 2284 45-3842', email: 'mica.roldan@gmail.com', origin: 'WhatsApp', agentId: 'a1', propertyId: 'p7', pipeline: 'alquiler', stage: 'Contactado', createdAt: daysAgo(5), lastContactAt: daysAgo(5), firstResponseMinutes: 300, stageEnteredAt: daysAgo(5) },
    { id: 'l18', name: 'Sebastián Luna', phone: '+54 9 2284 46-6207', email: 'seba.luna@gmail.com', origin: 'Zonaprop', agentId: 'a2', propertyId: 'p10', pipeline: 'alquiler', stage: 'Visita', createdAt: daysAgo(14), lastContactAt: hoursAgo(10), firstResponseMinutes: 95, stageEnteredAt: hoursAgo(10), contactChannel: 'call' },
    { id: 'l19', name: 'Agustina Paz', phone: '+54 9 2284 44-5790', email: 'agus.paz@gmail.com', origin: 'Argenprop', agentId: 'a3', propertyId: 'p5', pipeline: 'venta', stage: 'Oferta', createdAt: daysAgo(22), lastContactAt: hoursAgo(16), firstResponseMinutes: 60, stageEnteredAt: daysAgo(2) },
    { id: 'l20', name: 'Federico Maldonado', phone: '+54 9 2284 46-4325', email: 'fede.maldonado@gmail.com', origin: 'MercadoLibre', agentId: 'a4', propertyId: 'p1', pipeline: 'venta', stage: 'Reserva', createdAt: daysAgo(26), lastContactAt: hoursAgo(30), firstResponseMinutes: 110, stageEnteredAt: daysAgo(3), contactChannel: 'call' },
    { id: 'l21', name: 'Carmen Ruiz', phone: '+54 9 2284 44-9168', email: 'carmen.ruiz@gmail.com', origin: 'Zonaprop', agentId: 'a1', propertyId: 'p2', pipeline: 'venta', stage: 'Cerrada', createdAt: daysAgo(75), lastContactAt: daysAgo(3), firstResponseMinutes: 150, stageEnteredAt: daysAgo(3), contactChannel: 'call' },
    { id: 'l22', name: 'Julián Bravo', phone: '+54 9 2284 45-7601', email: 'julian.bravo@gmail.com', origin: 'Zonaprop', agentId: 'a2', propertyId: 'p9', pipeline: 'alquiler', stage: 'Contactado', createdAt: daysAgo(2), lastContactAt: daysAgo(1), firstResponseMinutes: 65, stageEnteredAt: daysAgo(1) },
    { id: 'l23', name: 'Brenda Morales', phone: '+54 9 2284 44-1285', email: 'brenda.morales@gmail.com', origin: 'Web propia', agentId: 'a3', propertyId: 'p3', pipeline: 'alquiler', stage: 'Documentación', createdAt: daysAgo(45), lastContactAt: daysAgo(1), firstResponseMinutes: 40, stageEnteredAt: daysAgo(20) },
    { id: 'l24', name: 'Gustavo Silva', phone: '+54 9 2284 46-2913', email: 'gustavo.silva@gmail.com', origin: 'MercadoLibre', agentId: 'a4', propertyId: 'p6', pipeline: 'alquiler', stage: 'Contrato firmado', createdAt: daysAgo(40), lastContactAt: daysAgo(2), firstResponseMinutes: 85, stageEnteredAt: daysAgo(6), contactChannel: 'call' },
  ];

  return seeds.map((seed) => makeLead(seed, propiedades));
}

export function construirCobrosIniciales(): RentCharge[] {
  return [
    { id: 'rc1', tenantName: 'Marcos Villalba', phone: '+54 9 2284 46-1330', propertyAddress: 'Vicente López 2640, 5º B', amountArs: 540000, dueDate: '2026-12-10', paidAt: null },
    { id: 'rc2', tenantName: 'Romina Cabrera', phone: '+54 9 2284 45-4881', propertyAddress: 'Av. Colón 2410', amountArs: 490000, dueDate: '2026-12-12', paidAt: null },
    { id: 'rc3', tenantName: 'Esteban Pereyra', phone: '+54 9 2284 46-7102', propertyAddress: 'Maipú 2290, 2º C', amountArs: 560000, dueDate: '2026-12-18', paidAt: null },
    { id: 'rc4', tenantName: 'Natalia Domínguez', phone: '+54 9 2284 44-8773', propertyAddress: 'General Paz 2815, 4º A', amountArs: 360000, dueDate: '2026-12-19', paidAt: null },
    { id: 'rc5', tenantName: 'Gabriel Ibáñez', phone: '+54 9 2284 45-9219', propertyAddress: 'Av. Pringles 3480', amountArs: 760000, dueDate: '2026-12-20', paidAt: null },
    { id: 'rc6', tenantName: 'Celeste Navarro', phone: '+54 9 2284 44-2650', propertyAddress: 'Rivadavia 2910', amountArs: 890000, dueDate: '2026-12-22', paidAt: null },
    { id: 'rc7', tenantName: 'Facundo Ríos', phone: '+54 9 2284 46-3441', propertyAddress: 'Grimaldi 1880', amountArs: 520000, dueDate: '2026-12-24', paidAt: null },
    { id: 'rc8', tenantName: 'Daniela Acosta', phone: '+54 9 2284 45-1094', propertyAddress: 'Av. Del Valle 3950', amountArs: 540000, dueDate: '2026-12-10', paidAt: '2026-12-08T14:20:00.000Z' },
    { id: 'rc9', tenantName: 'Matías Rojas', phone: '+54 9 2284 46-8557', propertyAddress: 'Av. Brown 2750', amountArs: 780000, dueDate: '2026-12-10', paidAt: '2026-12-09T11:05:00.000Z' },
    { id: 'rc10', tenantName: 'Laura Benítez', phone: '+54 9 2284 44-6918', propertyAddress: 'Av. Sarmiento 2140', amountArs: 630000, dueDate: '2026-12-12', paidAt: '2026-12-11T16:40:00.000Z' },
    { id: 'rc11', tenantName: 'Ignacio Torres', phone: '+54 9 2284 45-7320', propertyAddress: 'Necochea 2940, 2º A', amountArs: 395000, dueDate: '2026-12-15', paidAt: '2026-12-14T10:15:00.000Z' },
    { id: 'rc12', tenantName: 'Julieta Méndez', phone: '+54 9 2284 46-2084', propertyAddress: 'Dorrego 2418, 1º C', amountArs: 450000, dueDate: '2026-12-15', paidAt: '2026-12-15T18:30:00.000Z' },
  ];
}
