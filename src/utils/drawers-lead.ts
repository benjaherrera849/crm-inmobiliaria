/**
 * Controlador global de ambos drawers laterales (<dialog>):
 * - DrawerDetalleLead.astro: ficha del lead, cambio de etapa, notas, timeline y chat WhatsApp.
 * - DrawerNuevoLead.astro: alta manual de lead con etapas dinámicas y preview de propiedad.
 */
import type { ActivityType, Lead, Origin, PipelineType, Stage } from '../types/crm';
import {
  buildLeadWhatsAppUrl,
  escapeHtml,
  formatRelative,
  formatVisitTime,
  getAgent,
  getPipelineLabel,
  getProperty,
  getStages,
  obtenerPrecioReferencia,
} from './crm-reglas';
import {
  addNote,
  createLead,
  getCrmState,
  logActivity,
  markMessagesRead,
  sendWhatsAppMessage,
  subscribeCrm,
  updateLeadStage,
} from './crm-store';
import { sincronizarSelectorCampo } from './selectores-campo';
import { notifyToast } from './toast';

const ACTIVITY_SVGS: Record<ActivityType, string> = {
  created:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  call: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  message:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
  visit:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg>',
  note: '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/></svg>',
  stage:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
};

const DOUBLE_CHECK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>';

function getQuickReplies(lead: Lead): string[] {
  const { propiedades } = getCrmState();
  const firstName = lead.name.split(' ')[0] ?? lead.name;
  const property = getProperty(propiedades, lead.propertyId);
  if (lead.pipeline === 'captacion') {
    return [
      `¡Hola ${firstName}! ¿Qué día te queda cómodo para la tasación?`,
      property
        ? `Te confirmo que podemos pasar esta semana por ${property.direccion}.`
        : 'Te confirmo que podemos pasar esta semana.',
      '¿Me pasás fotos o metros aproximados así vamos adelantando?',
    ];
  }
  return [
    `¡Hola ${firstName}! Sí, sigue disponible. ¿Querés coordinar una visita?`,
    property
      ? `Te paso la ficha de ${property.tipo.toLowerCase()} en ${property.barrio}.`
      : 'Te paso los detalles de la propiedad.',
    '¿Te queda bien mañana por la tarde para visitarla?',
  ];
}

function initDrawerDetalle() {
  const dialog = document.querySelector<HTMLDialogElement>('[data-lead-drawer]');
  if (!dialog) return;

  let currentLeadId: string | null = null;
  let currentTab: 'detalle' | 'whatsapp' = 'detalle';

  const tabButtons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-lead-tab]'));
  const panelDetalle = dialog.querySelector<HTMLElement>('[data-lead-panel="detalle"]');
  const panelWa = dialog.querySelector<HTMLElement>('[data-lead-panel="whatsapp"]');
  const stageSelect = dialog.querySelector<HTMLSelectElement>('[data-lead-stage-select]');
  const noteForm = dialog.querySelector<HTMLFormElement>('[data-lead-note-form]');
  const noteInput = dialog.querySelector<HTMLTextAreaElement>('[data-lead-note-input]');
  const noteSubmit = dialog.querySelector<HTMLButtonElement>('[data-lead-note-submit]');
  const timelineEl = dialog.querySelector<HTMLElement>('[data-lead-timeline]');
  const waMessagesEl = dialog.querySelector<HTMLElement>('[data-lead-wa-messages]');
  const waRepliesEl = dialog.querySelector<HTMLElement>('[data-lead-quick-replies]');
  const waForm = dialog.querySelector<HTMLFormElement>('[data-lead-wa-form]');
  const waInput = dialog.querySelector<HTMLInputElement>('[data-lead-wa-input]');
  const waSend = dialog.querySelector<HTMLButtonElement>('[data-lead-wa-send]');

  function setTab(tab: 'detalle' | 'whatsapp') {
    currentTab = tab;
    tabButtons.forEach((btn) => {
      const activo = btn.dataset.leadTab === tab;
      btn.classList.toggle('is-active', activo);
      btn.setAttribute('aria-selected', String(activo));
      btn.tabIndex = activo ? 0 : -1;
    });
    panelDetalle?.classList.toggle('is-hidden', tab !== 'detalle');
    panelWa?.classList.toggle('is-hidden', tab !== 'whatsapp');
    if (tab === 'whatsapp' && currentLeadId) {
      markMessagesRead(currentLeadId);
      window.requestAnimationFrame(() => {
        if (waMessagesEl) waMessagesEl.scrollTop = waMessagesEl.scrollHeight;
      });
    }
  }

  function renderLead() {
    if (!currentLeadId || !dialog) return;
    const { leads, propiedades, agentes } = getCrmState();
    const lead = leads.find((l) => l.id === currentLeadId);
    if (!lead) {
      dialog.close();
      return;
    }

    const set = (sel: string, text: string) => {
      const el = dialog.querySelector(sel);
      if (el) el.textContent = text;
    };

    set('[data-lead-origin]', lead.origin);
    set('[data-lead-pipeline]', getPipelineLabel(lead.pipeline));
    set('[data-lead-name]', lead.name);
    set('[data-lead-created]', `Ingresó ${formatRelative(lead.createdAt)}`);
    set('[data-lead-phone]', lead.phone);
    set('[data-lead-email]', lead.email || 'Sin email cargado');
    set('[data-lead-wa-phone]', lead.phone);

    const unreadEl = dialog.querySelector<HTMLElement>('[data-lead-unread]');
    if (unreadEl) {
      unreadEl.textContent = String(lead.unreadMessages);
      unreadEl.classList.toggle('is-hidden', lead.unreadMessages === 0);
    }

    const digits = lead.phone.replace(/\D/g, '');
    const callBtn = dialog.querySelector<HTMLAnchorElement>('[data-lead-call]');
    const phoneLink = dialog.querySelector<HTMLAnchorElement>('[data-lead-phone-link]');
    const emailLink = dialog.querySelector<HTMLAnchorElement>('[data-lead-email-link]');
    const waExt = dialog.querySelector<HTMLAnchorElement>('[data-lead-wa-external]');
    if (callBtn) callBtn.href = `tel:${digits}`;
    if (phoneLink) phoneLink.href = `tel:${digits}`;
    if (emailLink) emailLink.href = lead.email ? `mailto:${lead.email}` : '#';
    if (waExt) waExt.href = buildLeadWhatsAppUrl(lead, propiedades);

    if (stageSelect) {
      const stages = getStages(lead.pipeline);
      stageSelect.innerHTML = '';
      stages.forEach((stage) => {
        const opt = document.createElement('option');
        opt.value = stage;
        opt.textContent = stage;
        stageSelect.appendChild(opt);
      });
      stageSelect.value = lead.stage;
      sincronizarSelectorCampo(stageSelect);
    }

    const agent = getAgent(agentes, lead.agentId);
    set('[data-lead-agent-initials]', agent.initials);
    set('[data-lead-agent-name]', `Asignado a ${agent.name}`);

    const prop = getProperty(propiedades, lead.propertyId);
    set('[data-lead-prop-title]', prop ? `${prop.tipo} en ${prop.barrio}` : 'Sin propiedad');
    set('[data-lead-prop-address]', prop?.direccion ?? '');
    const specsEl = dialog.querySelector('[data-lead-prop-specs]');
    if (specsEl) {
      if (prop) {
        const parts: string[] = [];
        if (prop.ambientes > 0) parts.push(`<span>${prop.ambientes} amb.</span>`);
        parts.push(`<span>${prop.metros} m²</span>`);
        parts.push(`<strong>${escapeHtml(obtenerPrecioReferencia(prop))}</strong>`);
        specsEl.innerHTML = parts.join('');
      } else {
        specsEl.innerHTML = '';
      }
    }

    if (timelineEl) {
      timelineEl.innerHTML = lead.activities
        .map(
          (act) => `
          <div class="timeline-item">
            <span class="timeline-dot">${ACTIVITY_SVGS[act.type]}</span>
            <div>
              <p class="timeline-title">${escapeHtml(act.title)}</p>
              ${act.description ? `<p class="timeline-desc">${escapeHtml(act.description)}</p>` : ''}
              <p class="timeline-date">${escapeHtml(formatRelative(act.date))}</p>
            </div>
          </div>
        `,
        )
        .join('');
    }

    if (waMessagesEl) {
      if (lead.messages.length === 0) {
        waMessagesEl.innerHTML = `<p class="wa-empty">Todavía no hay mensajes con ${escapeHtml(lead.name)}. Escribí abajo para iniciar la conversación.</p>`;
      } else {
        waMessagesEl.innerHTML = lead.messages
          .map((msg) => {
            const out = msg.direction === 'outbound';
            return `
              <div class="wa-bubble-row ${out ? 'is-outbound' : 'is-inbound'}">
                <div class="wa-bubble ${out ? 'is-outbound' : 'is-inbound'}">
                  <p>${escapeHtml(msg.text)}</p>
                  <div class="wa-bubble-meta">
                    <span class="tabular-nums">${escapeHtml(formatVisitTime(msg.sentAt))}</span>
                    ${out ? DOUBLE_CHECK_SVG : ''}
                  </div>
                </div>
              </div>
            `;
          })
          .join('');
      }
      if (currentTab === 'whatsapp') {
        waMessagesEl.scrollTop = waMessagesEl.scrollHeight;
      }
    }

    if (waRepliesEl) {
      waRepliesEl.innerHTML = '';
      getQuickReplies(lead).forEach((reply) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'wa-reply-chip';
        chip.textContent = reply;
        chip.addEventListener('click', () => {
          sendWhatsAppMessage(lead.id, reply);
        });
        waRepliesEl.appendChild(chip);
      });
    }
  }

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setTab(btn.dataset.leadTab === 'whatsapp' ? 'whatsapp' : 'detalle');
    });
  });

  dialog.querySelector('[data-lead-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    currentLeadId = null;
  });

  dialog.querySelector('[data-lead-call]')?.addEventListener('click', () => {
    if (currentLeadId) logActivity(currentLeadId, 'call');
  });

  dialog.querySelector('[data-lead-go-wa]')?.addEventListener('click', () => {
    setTab('whatsapp');
  });

  stageSelect?.addEventListener('change', () => {
    if (currentLeadId) {
      updateLeadStage(currentLeadId, stageSelect.value as Stage);
    }
  });

  noteInput?.addEventListener('input', () => {
    if (noteSubmit) noteSubmit.disabled = !noteInput.value.trim();
  });

  noteForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!currentLeadId || !noteInput) return;
    const texto = noteInput.value.trim();
    if (!texto) return;
    addNote(currentLeadId, texto);
    noteInput.value = '';
    if (noteSubmit) noteSubmit.disabled = true;
    notifyToast({ title: 'Nota agregada' });
  });

  waInput?.addEventListener('input', () => {
    if (waSend) waSend.disabled = !waInput.value.trim();
  });

  waForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!currentLeadId || !waInput) return;
    const texto = waInput.value.trim();
    if (!texto) return;
    sendWhatsAppMessage(currentLeadId, texto);
    waInput.value = '';
    if (waSend) waSend.disabled = true;
  });

  window.addEventListener('crm:open-lead', (event) => {
    const detail = (event as CustomEvent<{ leadId: string; tab?: 'detalle' | 'whatsapp' }>).detail;
    if (!detail?.leadId) return;
    currentLeadId = detail.leadId;
    setTab(detail.tab === 'whatsapp' ? 'whatsapp' : 'detalle');
    renderLead();
    if (!dialog.open) dialog.showModal();
  });

  subscribeCrm(() => {
    if (dialog.open && currentLeadId) renderLead();
  });
}

function initDrawerNuevoLead() {
  const dialog = document.querySelector<HTMLDialogElement>('[data-create-lead-drawer]');
  const form = dialog?.querySelector<HTMLFormElement>('[data-create-lead-form]');
  if (!dialog || !form) return;

  let pipelineActual: PipelineType = 'captacion';
  const pipelineBtns = Array.from(
    form.querySelectorAll<HTMLButtonElement>('[data-new-pipeline]'),
  );
  const nameInput = form.querySelector<HTMLInputElement>('[data-new-name]');
  const phoneInput = form.querySelector<HTMLInputElement>('[data-new-phone]');
  const stageSelect = form.querySelector<HTMLSelectElement>('[data-new-stage-select]');
  const propSelect = form.querySelector<HTMLSelectElement>('[data-new-property-select]');
  const submitBtn = form.querySelector<HTMLButtonElement>('[data-create-lead-submit]');

  function actualizarSubmit() {
    if (!submitBtn) return;
    const ok = Boolean(nameInput?.value.trim()) && Boolean(phoneInput?.value.trim());
    submitBtn.disabled = !ok;
  }

  function actualizarEtapas(pipeline: PipelineType) {
    pipelineActual = pipeline;
    pipelineBtns.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.newPipeline === pipeline);
    });
    if (stageSelect) {
      const stages = getStages(pipeline);
      stageSelect.innerHTML = '';
      stages.forEach((stage) => {
        const opt = document.createElement('option');
        opt.value = stage;
        opt.textContent = stage;
        stageSelect.appendChild(opt);
      });
      stageSelect.value = stages[0]!;
      sincronizarSelectorCampo(stageSelect);
    }
  }

  function actualizarPreviewPropiedad() {
    if (!propSelect || !form) return;
    const { propiedades } = getCrmState();
    const prop = getProperty(propiedades, propSelect.value);
    const titleEl = form.querySelector('[data-new-prop-title]');
    const addrEl = form.querySelector('[data-new-prop-address]');
    const specsEl = form.querySelector('[data-new-prop-specs]');

    if (titleEl) titleEl.textContent = prop ? `${prop.tipo} en ${prop.barrio}` : '';
    if (addrEl) addrEl.textContent = prop?.direccion ?? '';
    if (specsEl) {
      if (prop) {
        const parts: string[] = [];
        if (prop.ambientes > 0) parts.push(`<span>${prop.ambientes} amb.</span>`);
        parts.push(`<span>${prop.metros} m²</span>`);
        parts.push(`<strong>${escapeHtml(obtenerPrecioReferencia(prop))}</strong>`);
        specsEl.innerHTML = parts.join('');
      } else {
        specsEl.innerHTML = '';
      }
    }
  }

  function cargarPropiedades() {
    if (!propSelect) return;
    const { propiedades } = getCrmState();
    const previa = propSelect.value;
    propSelect.innerHTML = '';
    propiedades.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.tipo} · ${p.barrio} (${p.direccion})`;
      propSelect.appendChild(opt);
    });
    if (previa && propiedades.some((p) => p.id === previa)) {
      propSelect.value = previa;
    } else if (propiedades[0]) {
      propSelect.value = propiedades[0].id;
    }
    sincronizarSelectorCampo(propSelect);
    actualizarPreviewPropiedad();
  }

  pipelineBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      actualizarEtapas((btn.dataset.newPipeline as PipelineType) || 'captacion');
    });
  });

  propSelect?.addEventListener('change', actualizarPreviewPropiedad);
  nameInput?.addEventListener('input', actualizarSubmit);
  phoneInput?.addEventListener('input', actualizarSubmit);

  const cerrar = () => dialog.close();
  dialog.querySelector('[data-create-lead-close]')?.addEventListener('click', cerrar);
  dialog.querySelector('[data-create-lead-cancel]')?.addEventListener('click', cerrar);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) cerrar();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const datos = new FormData(form);
    const name = String(datos.get('name') || '').trim();
    const phone = String(datos.get('phone') || '').trim();
    if (!name || !phone) return;

    const { propiedades } = getCrmState();
    const lead = createLead({
      name,
      phone,
      email: String(datos.get('email') || '').trim(),
      origin: String(datos.get('origin') || 'WhatsApp') as Origin,
      agentId: String(datos.get('agentId') || 'a1'),
      propertyId: String(datos.get('propertyId') || propiedades[0]?.id || 'p1'),
      pipeline: pipelineActual,
      stage: String(datos.get('stage') || getStages(pipelineActual)[0]) as Stage,
      note: String(datos.get('note') || '').trim(),
    });

    const prop = getProperty(propiedades, lead.propertyId);
    notifyToast({
      title: `Lead creado: ${lead.name}`,
      description: `${getPipelineLabel(lead.pipeline)} · ${prop?.barrio ?? 'Olavarría'}`,
      duration: 4200,
    });

    form.reset();
    actualizarEtapas('captacion');
    cargarPropiedades();
    actualizarSubmit();
    dialog.close();

    // Si estamos en otra vista, llevamos al pipeline correspondiente para ver la tarjeta creada.
    if (window.location.pathname.replace(/\/$/, '') !== '/pipeline') {
      window.location.href = `/pipeline?tipo=${lead.pipeline}`;
    } else {
      window.dispatchEvent(
        new CustomEvent('crm:pipeline-focus', { detail: { pipeline: lead.pipeline } }),
      );
    }
  });

  window.addEventListener('crm:open-create-lead', () => {
    cargarPropiedades();
    actualizarEtapas('captacion');
    actualizarSubmit();
    if (!dialog.open) dialog.showModal();
    nameInput?.focus();
  });

  subscribeCrm(() => {
    if (dialog.open) cargarPropiedades();
  });
}

export function initDrawersLead() {
  initDrawerDetalle();
  initDrawerNuevoLead();
}
