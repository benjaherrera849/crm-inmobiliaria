import type { Period, PropertyWebMetric, WebAnalyticsSnapshot } from '../types/crm';
import type { PropiedadCrm } from '../types/propiedad';

type PropertySeed = {
  propertyId: string;
  views30d: number;
  whatsapp30d: number;
  forms30d: number;
};

const PROPERTY_WEB_SEEDS: PropertySeed[] = [
  { propertyId: 'p2', views30d: 412, whatsapp30d: 26, forms30d: 9 },
  { propertyId: 'p1', views30d: 368, whatsapp30d: 18, forms30d: 7 },
  { propertyId: 'p6', views30d: 325, whatsapp30d: 5, forms30d: 2 },
  { propertyId: 'p5', views30d: 284, whatsapp30d: 14, forms30d: 5 },
  { propertyId: 'p3', views30d: 248, whatsapp30d: 4, forms30d: 2 },
  { propertyId: 'p9', views30d: 215, whatsapp30d: 15, forms30d: 4 },
  { propertyId: 'p7', views30d: 174, whatsapp30d: 9, forms30d: 3 },
  { propertyId: 'p10', views30d: 162, whatsapp30d: 3, forms30d: 1 },
  { propertyId: 'p12', views30d: 118, whatsapp30d: 6, forms30d: 2 },
  { propertyId: 'p4', views30d: 96, whatsapp30d: 4, forms30d: 2 },
];

const PERIOD_MULTIPLIER: Record<Period, number> = {
  7: 0.26,
  30: 1,
  90: 2.85,
};

function scale(value: number, factor: number, min = 0): number {
  return Math.max(min, Math.round(value * factor));
}

function toPercentages(items: { label: string; count: number }[]) {
  const total = Math.max(
    1,
    items.reduce((sum, item) => sum + item.count, 0),
  );
  return items.map((item) => ({
    ...item,
    percentage: Math.round((item.count / total) * 100),
  }));
}

// Arma las métricas de analítica web escaladas por período a partir de las propiedades activas en el store.
export function getWebAnalyticsSnapshot(
  period: Period,
  propiedades: PropiedadCrm[],
): WebAnalyticsSnapshot {
  const factor = PERIOD_MULTIPLIER[period];

  const propertyRows: PropertyWebMetric[] = PROPERTY_WEB_SEEDS.map((seed) => {
    const property = propiedades.find((p) => p.id === seed.propertyId);
    if (!property) return null;

    const views = scale(seed.views30d, factor, 1);
    const whatsappClicks = scale(seed.whatsapp30d, factor, 0);
    const formInquiries = scale(seed.forms30d, factor, 0);
    const totalInquiries = whatsappClicks + formInquiries;
    const conversionRate = views > 0 ? Number(((totalInquiries / views) * 100).toFixed(1)) : 0;
    const lowConversionAlert =
      views >= Math.max(30, Math.round(140 * factor)) && conversionRate < 3;

    return {
      property,
      views,
      whatsappClicks,
      formInquiries,
      totalInquiries,
      conversionRate,
      lowConversionAlert,
    };
  })
    .filter((row): row is PropertyWebMetric => row !== null)
    .sort((a, b) => b.views - a.views);

  const propertyViews = propertyRows.reduce((sum, row) => sum + row.views, 0);
  const whatsappClicks = propertyRows.reduce((sum, row) => sum + row.whatsappClicks, 0);
  const formInquiries = propertyRows.reduce((sum, row) => sum + row.formInquiries, 0);
  const totalInquiries = whatsappClicks + formInquiries;
  const clickToInquiryRate =
    propertyViews > 0 ? Number(((totalInquiries / propertyViews) * 100).toFixed(1)) : 0;

  const totalSessions = scale(4280, factor, propertyViews);
  const searchesCount = scale(1860, factor, 1);
  const mapPinClicks = scale(615, factor, 1);
  const mapMobileExpands = scale(290, factor, 1);
  const searchUsers = Math.min(totalSessions, scale(2460, factor, 1));
  const mapUsers = Math.min(totalSessions, scale(1040, factor, 1));
  const valuationRequests = scale(23, factor, 1);
  const gallerySwipes = scale(3410, factor, 1);

  const funnel = [
    {
      id: 'sessions',
      label: 'Visitas a la web',
      eventName: 'page_view',
      count: totalSessions,
      rateFromPrevious: null,
    },
    {
      id: 'search',
      label: 'Usaron el buscador',
      eventName: 'search_properties',
      count: searchUsers,
      rateFromPrevious: Math.round((searchUsers / totalSessions) * 100),
      rateLabel: 'de las visitas',
    },
    {
      id: 'map',
      label: 'Exploraron el mapa',
      eventName: 'map_pin_click',
      count: mapUsers,
      rateFromPrevious: Math.round((mapUsers / totalSessions) * 100),
      rateLabel: 'de las visitas',
    },
    {
      id: 'views',
      label: 'Entraron a ver una propiedad',
      eventName: 'view_property',
      count: propertyViews,
      rateFromPrevious: Math.round((propertyViews / totalSessions) * 100),
      rateLabel: 'de las visitas',
    },
    {
      id: 'inquiries',
      label: 'Consultas enviadas',
      eventName: 'click_whatsapp / submit_property_inquiry',
      count: totalInquiries,
      rateFromPrevious: Number(((totalInquiries / Math.max(1, propertyViews)) * 100).toFixed(1)),
      rateLabel: 'de las vistas',
    },
  ];

  const demand = {
    operations: toPercentages([
      { label: 'Alquilar', count: scale(1190, factor, 1) },
      { label: 'Comprar', count: scale(670, factor, 1) },
    ]),
    types: toPercentages([
      { label: 'Departamento', count: scale(820, factor, 1) },
      { label: 'Casa', count: scale(640, factor, 1) },
      { label: 'Terreno', count: scale(260, factor, 1) },
      { label: 'Otros', count: scale(140, factor, 1) },
    ]),
    rooms: toPercentages([
      { label: '2 amb.', count: scale(690, factor, 1) },
      { label: '3 amb.', count: scale(510, factor, 1) },
      { label: '1 amb.', count: scale(340, factor, 1) },
      { label: '4 amb.', count: scale(210, factor, 1) },
      { label: '5+ amb.', count: scale(110, factor, 1) },
    ]),
    filters: toPercentages([
      { label: 'Apto mascotas', count: scale(620, factor, 1) },
      { label: 'Balcón / Patio', count: scale(540, factor, 1) },
      { label: 'Cochera', count: scale(430, factor, 1) },
      { label: 'Parrilla', count: scale(310, factor, 1) },
      { label: 'Apto crédito', count: scale(240, factor, 1) },
    ]),
  };

  const trackedEvents = [
    { event: 'view_property', label: 'Vistas de propiedades', count: propertyViews },
    { event: 'search_properties', label: 'Búsquedas realizadas', count: searchesCount },
    { event: 'gallery_swipe', label: 'Fotos recorridas en galerías', count: gallerySwipes },
    { event: 'map_pin_click', label: 'Propiedades tocadas en el mapa', count: mapPinClicks },
    { event: 'map_expand_mobile', label: 'Mapa ampliado en celular', count: mapMobileExpands },
    { event: 'click_whatsapp', label: 'Consultas iniciadas por WhatsApp', count: whatsappClicks },
    { event: 'submit_property_inquiry', label: 'Consultas por formulario', count: formInquiries },
    { event: 'submit_valuation_form', label: 'Solicitudes de tasación', count: valuationRequests },
  ];

  return {
    period,
    source: 'demo',
    totalSessions,
    propertyViews,
    whatsappClicks,
    formInquiries,
    totalInquiries,
    clickToInquiryRate,
    valuationRequests,
    mobileShare: 74,
    mapInteractions: {
      pinClicks: mapPinClicks,
      mobileExpands: mapMobileExpands,
    },
    funnel,
    properties: propertyRows,
    demand,
    trackedEvents,
  };
}
