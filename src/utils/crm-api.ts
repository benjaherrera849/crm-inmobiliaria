/**
 * Punto único de integración HTTP con el backend del CRM.
 *
 * Mientras PUBLIC_API_URL esté vacía en .env, cada función resuelve sin hacer llamadas de red
 * para que la demo funcione 100% en sessionStorage. Al conectar un backend real solo hay que
 * completar los fetch acá sin tocar la UI ni las vistas.
 */
import type {
  ActivityType,
  CrmEstado,
  NewLeadInput,
  Period,
  Stage,
  WebAnalyticsSnapshot,
} from '../types/crm';
import type { PropiedadCrmInput } from '../types/propiedad';

const API_URL = ((import.meta.env.PUBLIC_API_URL as string | undefined) || '').replace(/\/+$/, '');
const ANALYTICS_API_URL = (
  (import.meta.env.PUBLIC_ANALYTICS_API_URL as string | undefined) || ''
).replace(/\/+$/, '');

async function requestJson<T>(ruta: string, opciones?: RequestInit): Promise<T | null> {
  if (!API_URL) return null;
  try {
    const respuesta = await fetch(`${API_URL}${ruta}`, {
      headers: {
        Accept: 'application/json',
        ...(opciones?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      },
      ...opciones,
    });
    if (!respuesta.ok) return null;
    if (respuesta.status === 204) return null;
    return (await respuesta.json()) as T;
  } catch {
    return null;
  }
}

export function apiActiva(): boolean {
  return Boolean(API_URL);
}

export function analiticaWebActiva(): boolean {
  return Boolean(ANALYTICS_API_URL || API_URL);
}

export function obtenerEstadoInicialApi() {
  return requestJson<Partial<CrmEstado>>('/api/crm/estado');
}

export function crearLeadApi(input: NewLeadInput) {
  return requestJson('/api/crm/leads', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function actualizarEtapaLeadApi(leadId: string, stage: Stage) {
  return requestJson(`/api/crm/leads/${encodeURIComponent(leadId)}/etapa`, {
    method: 'PATCH',
    body: JSON.stringify({ stage }),
  });
}

export function agregarNotaLeadApi(leadId: string, note: string) {
  return requestJson(`/api/crm/leads/${encodeURIComponent(leadId)}/notas`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export function registrarActividadLeadApi(
  leadId: string,
  type: Exclude<ActivityType, 'created' | 'note' | 'stage'>,
) {
  return requestJson(`/api/crm/leads/${encodeURIComponent(leadId)}/actividades`, {
    method: 'POST',
    body: JSON.stringify({ type }),
  });
}

export function enviarMensajeWhatsAppApi(leadId: string, text: string) {
  return requestJson(`/api/crm/leads/${encodeURIComponent(leadId)}/whatsapp`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export function marcarLeadHechoApi(leadId: string, visit: boolean) {
  return requestJson(`/api/crm/leads/${encodeURIComponent(leadId)}/hecho`, {
    method: 'POST',
    body: JSON.stringify({ visit }),
  });
}

export function marcarCobroPagadoApi(chargeId: string) {
  return requestJson(`/api/crm/cobros/${encodeURIComponent(chargeId)}/pagar`, {
    method: 'POST',
  });
}

export function crearPropiedadApi(input: PropiedadCrmInput) {
  return requestJson('/api/crm/propiedades', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function actualizarPropiedadApi(id: string, cambios: Partial<PropiedadCrmInput>) {
  return requestJson(`/api/crm/propiedades/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(cambios),
  });
}

export function eliminarPropiedadApi(id: string) {
  return requestJson(`/api/crm/propiedades/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function subirImagenesPropiedadApi(id: string, files: File[]) {
  if (!API_URL) return Promise.resolve(null);
  const body = new FormData();
  files.forEach((file) => body.append('imagenes', file));
  return requestJson(`/api/crm/propiedades/${encodeURIComponent(id)}/imagenes`, {
    method: 'POST',
    body,
  });
}

export function marcarPortadaApi(propiedadId: string, imagenId: string) {
  return requestJson(
    `/api/crm/propiedades/${encodeURIComponent(propiedadId)}/imagenes/${encodeURIComponent(imagenId)}/portada`,
    { method: 'PATCH' },
  );
}

export function eliminarImagenApi(propiedadId: string, imagenId: string) {
  return requestJson(
    `/api/crm/propiedades/${encodeURIComponent(propiedadId)}/imagenes/${encodeURIComponent(imagenId)}`,
    { method: 'DELETE' },
  );
}

export async function obtenerAnaliticaWebApi(period: Period): Promise<WebAnalyticsSnapshot | null> {
  // Si existe un endpoint dedicado para métricas GTM/GA4 (PUBLIC_ANALYTICS_API_URL),
  // se consulta directo antes de caer al backend general del CRM.
  if (ANALYTICS_API_URL) {
    try {
      const separador = ANALYTICS_API_URL.includes('?') ? '&' : '?';
      const respuesta = await fetch(`${ANALYTICS_API_URL}${separador}periodo=${period}`, {
        headers: { Accept: 'application/json' },
      });
      if (!respuesta.ok) return null;
      const data = (await respuesta.json()) as WebAnalyticsSnapshot | null;
      if (!data || !Array.isArray(data.properties)) return null;
      return { ...data, source: 'api' };
    } catch {
      return null;
    }
  }

  const data = await requestJson<WebAnalyticsSnapshot>(`/api/crm/analitica/web?periodo=${period}`);
  if (!data || !Array.isArray(data.properties)) return null;
  return { ...data, source: 'api' };
}
