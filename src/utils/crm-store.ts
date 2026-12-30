/**
 * Store central del CRM persistido en sessionStorage para mantener los cambios entre páginas
 * estáticas de Astro (/ -> /pipeline -> /propiedades -> /cobros -> /dashboard).
 *
 * Lee los datos iniciales desde <script type="application/json" data-crm-seed> inyectado por
 * Layout.astro, emite 'crm:state-changed' tras cada cambio y delega las llamadas HTTP en crm-api.ts.
 */
import type { ActivityType, CrmEstado, Lead, NewLeadInput, Stage } from '../types/crm';
import type { PropiedadCrm, PropiedadCrmInput, PropiedadImagen } from '../types/propiedad';
import {
  actualizarEtapaLeadApi,
  actualizarPropiedadApi,
  agregarNotaLeadApi,
  crearLeadApi,
  crearPropiedadApi,
  eliminarImagenApi,
  eliminarPropiedadApi,
  enviarMensajeWhatsAppApi,
  marcarCobroPagadoApi,
  marcarLeadHechoApi,
  marcarPortadaApi,
  registrarActividadLeadApi,
  subirImagenesPropiedadApi,
} from './crm-api';
import { buildManualLead, nextActivityTitle } from './crm-reglas';

const STORAGE_KEY = 'lh_crm_state_v1';

let estadoCache: CrmEstado | null = null;
let lastNewLeadId: string | null = null;

function leerSeedInicial(): CrmEstado {
  const el = document.querySelector<HTMLScriptElement>('[data-crm-seed]');
  if (el?.textContent) {
    return JSON.parse(el.textContent) as CrmEstado;
  }
  return { agentes: [], propiedades: [], leads: [], rentCharges: [] };
}

function guardarEstado(estado: CrmEstado) {
  estadoCache = estado;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
  } catch {
    // Si sessionStorage se llena (ej. por muchas fotos base64), mantiene el estado en memoria.
  }
  window.dispatchEvent(new CustomEvent('crm:state-changed'));
}

export function getCrmState(): CrmEstado {
  if (estadoCache) return estadoCache;

  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CrmEstado;
      if (Array.isArray(parsed.leads) && Array.isArray(parsed.propiedades)) {
        estadoCache = parsed;
        return estadoCache;
      }
    }
  } catch {
    // Si hay JSON corrupto en sessionStorage, se restaura el seed limpio.
  }

  estadoCache = leerSeedInicial();
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(estadoCache));
  } catch {
    // Sin persistencia disponible; sigue operando en memoria.
  }
  return estadoCache;
}

export function getNewLeadId(): string | null {
  return lastNewLeadId;
}

export function subscribeCrm(listener: () => void): () => void {
  window.addEventListener('crm:state-changed', listener);
  return () => window.removeEventListener('crm:state-changed', listener);
}

export function resetDemoState() {
  lastNewLeadId = null;
  const seed = leerSeedInicial();
  guardarEstado(seed);
}

export function abrirDetalleLead(leadId: string, tab: 'detalle' | 'whatsapp' = 'detalle') {
  window.dispatchEvent(new CustomEvent('crm:open-lead', { detail: { leadId, tab } }));
}

export function abrirNuevoLead() {
  window.dispatchEvent(new CustomEvent('crm:open-create-lead'));
}

export function createLead(input: NewLeadInput): Lead {
  const actual = getCrmState();
  const lead = buildManualLead(input);
  lastNewLeadId = lead.id;
  guardarEstado({
    ...actual,
    leads: [lead, ...actual.leads],
  });
  void crearLeadApi(input);
  return lead;
}

export function markMessagesRead(leadId: string) {
  const actual = getCrmState();
  let cambio = false;
  const leads = actual.leads.map((lead) => {
    if (lead.id === leadId && lead.unreadMessages > 0) {
      cambio = true;
      return { ...lead, unreadMessages: 0 };
    }
    return lead;
  });
  if (cambio) {
    guardarEstado({ ...actual, leads });
  }
}

export function updateLeadStage(leadId: string, stage: Stage) {
  const actual = getCrmState();
  const now = new Date().toISOString();
  let modificado = false;

  const leads = actual.leads.map((lead) => {
    if (lead.id !== leadId || lead.stage === stage) return lead;
    modificado = true;
    return {
      ...lead,
      stage,
      stageEnteredAt: now,
      activities: [
        {
          id: `${leadId}-stage-${Date.now()}`,
          type: 'stage' as const,
          date: now,
          title: 'Etapa actualizada',
          description: `${lead.stage} → ${stage}`,
        },
        ...lead.activities,
      ],
    };
  });

  if (modificado) {
    guardarEstado({ ...actual, leads });
    void actualizarEtapaLeadApi(leadId, stage);
  }
}

export function addNote(leadId: string, note: string) {
  const cleanNote = note.trim();
  if (!cleanNote) return;
  const actual = getCrmState();
  const now = new Date().toISOString();

  const leads = actual.leads.map((lead) =>
    lead.id === leadId
      ? {
          ...lead,
          activities: [
            {
              id: `${leadId}-note-${Date.now()}`,
              type: 'note' as const,
              date: now,
              title: 'Nota rápida',
              description: cleanNote,
            },
            ...lead.activities,
          ],
        }
      : lead,
  );

  guardarEstado({ ...actual, leads });
  void agregarNotaLeadApi(leadId, cleanNote);
}

export function logActivity(
  leadId: string,
  type: Exclude<ActivityType, 'created' | 'note' | 'stage'>,
) {
  const actual = getCrmState();
  const nowDate = new Date();
  const now = nowDate.toISOString();

  const leads = actual.leads.map((lead) => {
    if (lead.id !== leadId) return lead;
    const isFirstContact = lead.lastContactAt === null;
    const nextStage: Stage =
      lead.stage === 'Nuevo' || lead.stage === 'Consulta' ? 'Contactado' : lead.stage;
    const firstResponseMinutes =
      lead.firstResponseMinutes ??
      Math.max(1, Math.round((nowDate.getTime() - new Date(lead.createdAt).getTime()) / 60_000));

    return {
      ...lead,
      stage:
        type === 'visit'
          ? lead.pipeline === 'captacion'
            ? 'Visita de tasación'
            : 'Visita'
          : nextStage,
      stageEnteredAt: nextStage !== lead.stage || type === 'visit' ? now : lead.stageEnteredAt,
      lastContactAt: now,
      nextFollowUpAt: null,
      firstResponseMinutes,
      activities: [
        {
          id: `${leadId}-${type}-${Date.now()}`,
          type,
          date: now,
          title: nextActivityTitle(type),
          description: isFirstContact
            ? 'Primer contacto registrado'
            : 'Actividad registrada desde Hoy',
        },
        ...lead.activities,
      ],
    };
  });

  guardarEstado({ ...actual, leads });
  void registrarActividadLeadApi(leadId, type);
}

export function sendWhatsAppMessage(leadId: string, text: string) {
  const cleanText = text.trim();
  if (!cleanText) return;
  const actual = getCrmState();
  const nowDate = new Date();
  const now = nowDate.toISOString();

  const leads = actual.leads.map((lead) => {
    if (lead.id !== leadId) return lead;
    const nextStage: Stage =
      lead.stage === 'Nuevo' || lead.stage === 'Consulta' ? 'Contactado' : lead.stage;
    const firstResponseMinutes =
      lead.firstResponseMinutes ??
      Math.max(1, Math.round((nowDate.getTime() - new Date(lead.createdAt).getTime()) / 60_000));

    return {
      ...lead,
      stage: nextStage,
      stageEnteredAt: nextStage !== lead.stage ? now : lead.stageEnteredAt,
      lastContactAt: now,
      nextFollowUpAt: null,
      firstResponseMinutes,
      unreadMessages: 0,
      messages: [
        ...lead.messages,
        {
          id: `${leadId}-msg-out-${Date.now()}`,
          direction: 'outbound' as const,
          text: cleanText,
          sentAt: now,
        },
      ],
      activities: [
        {
          id: `${leadId}-wa-${Date.now()}`,
          type: 'message' as const,
          date: now,
          title: 'Mensaje de WhatsApp enviado',
          description: cleanText,
        },
        ...lead.activities,
      ],
    };
  });

  guardarEstado({ ...actual, leads });
  void enviarMensajeWhatsAppApi(leadId, cleanText);
}

export function markLeadDone(leadId: string, visit = false) {
  const actual = getCrmState();
  const now = new Date().toISOString();

  const leads = actual.leads.map((lead) => {
    if (lead.id !== leadId) return lead;
    const nextStage: Stage = visit
      ? lead.pipeline === 'captacion'
        ? 'Visita de tasación'
        : 'Visita'
      : lead.stage === 'Nuevo' || lead.stage === 'Consulta'
        ? 'Contactado'
        : lead.stage;

    return {
      ...lead,
      stage: nextStage,
      stageEnteredAt: nextStage !== lead.stage ? now : lead.stageEnteredAt,
      lastContactAt: now,
      nextFollowUpAt: null,
      firstResponseMinutes:
        lead.firstResponseMinutes ??
        Math.max(1, Math.round((Date.now() - new Date(lead.createdAt).getTime()) / 60_000)),
      visitAt: visit ? null : lead.visitAt,
      activities: [
        {
          id: `${leadId}-done-${Date.now()}`,
          type: visit ? ('visit' as const) : ('message' as const),
          date: now,
          title: visit ? 'Visita marcada como realizada' : 'Seguimiento marcado como hecho',
        },
        ...lead.activities,
      ],
    };
  });

  guardarEstado({ ...actual, leads });
  void marcarLeadHechoApi(leadId, visit);
}

export function markRentChargePaid(chargeId: string) {
  const actual = getCrmState();
  const now = new Date().toISOString();
  const rentCharges = actual.rentCharges.map((charge) =>
    charge.id === chargeId ? { ...charge, paidAt: now } : charge,
  );
  guardarEstado({ ...actual, rentCharges });
  void marcarCobroPagadoApi(chargeId);
}

export function crearPropiedad(input: PropiedadCrmInput): PropiedadCrm {
  const actual = getCrmState();
  const nueva: PropiedadCrm = {
    ...input,
    id: `p-${Date.now()}`,
    imagenes: [],
  };
  guardarEstado({
    ...actual,
    propiedades: [nueva, ...actual.propiedades],
  });
  void crearPropiedadApi(input);
  return nueva;
}

export function actualizarPropiedad(id: string, cambios: Partial<PropiedadCrmInput>) {
  const actual = getCrmState();
  const propiedades = actual.propiedades.map((p) => (p.id === id ? { ...p, ...cambios } : p));
  guardarEstado({ ...actual, propiedades });
  void actualizarPropiedadApi(id, cambios);
}

export function eliminarPropiedad(id: string) {
  const actual = getCrmState();
  const propiedades = actual.propiedades.filter((p) => p.id !== id);
  guardarEstado({ ...actual, propiedades });
  void eliminarPropiedadApi(id);
}

function leerArchivoComoDataUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : URL.createObjectURL(file));
    };
    reader.onerror = () => resolve(URL.createObjectURL(file));
    reader.readAsDataURL(file);
  });
}

// Lee las imágenes locales para que sobrevivan a navegaciones entre rutas en sessionStorage.
export async function agregarImagenesPropiedad(id: string, files: File[]) {
  const urls = await Promise.all(files.map(leerArchivoComoDataUrl));
  const actual = getCrmState();
  const propiedades = actual.propiedades.map((p) => {
    if (p.id !== id) return p;
    const nuevas: PropiedadImagen[] = urls.map((url, idx) => ({
      id: `${Date.now()}-${idx}`,
      url,
      esPrincipal: p.imagenes.length === 0 && idx === 0,
    }));
    return { ...p, imagenes: [...p.imagenes, ...nuevas] };
  });
  guardarEstado({ ...actual, propiedades });
  void subirImagenesPropiedadApi(id, files);
}

export function marcarPortadaPropiedad(id: string, imagenId: string) {
  const actual = getCrmState();
  const propiedades = actual.propiedades.map((p) =>
    p.id === id
      ? { ...p, imagenes: p.imagenes.map((img) => ({ ...img, esPrincipal: img.id === imagenId })) }
      : p,
  );
  guardarEstado({ ...actual, propiedades });
  void marcarPortadaApi(id, imagenId);
}

export function eliminarImagenPropiedad(id: string, imagenId: string) {
  const actual = getCrmState();
  const propiedades = actual.propiedades.map((p) => {
    if (p.id !== id) return p;
    const restantes = p.imagenes.filter((img) => img.id !== imagenId);
    if (restantes.length > 0 && !restantes.some((img) => img.esPrincipal)) {
      restantes[0] = { ...restantes[0]!, esPrincipal: true };
    }
    return { ...p, imagenes: restantes };
  });
  guardarEstado({ ...actual, propiedades });
  void eliminarImagenApi(id, imagenId);
}
