/**
 * Controlador del tablero Kanban (/pipeline) con Drag & Drop HTML5 nativo y selector de sección
 * sincronizado con ?tipo=captacion|venta|alquiler en la URL.
 */
import type { Lead, OperationType, PipelineType, Stage } from '../types/crm';
import { daysInStage, escapeHtml, getAgent, getStages, propertyLabel } from './crm-reglas';
import { abrirDetalleLead, getCrmState, subscribeCrm, updateLeadStage } from './crm-store';

const GRIP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="kanban-grip"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg>';

const WA_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 32 32" fill="currentColor"><path d="M16.01 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 29l6.78-1.78a12.74 12.74 0 0 0 6.13 1.56h.01c7.06 0 12.8-5.73 12.8-12.8 0-3.42-1.33-6.64-3.75-9.05A12.71 12.71 0 0 0 16.01 3.2zm0 23.42h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.02 1.06 1.07-3.92-.25-.4a10.58 10.58 0 0 1-1.62-5.65c0-5.86 4.77-10.63 10.64-10.63 2.84 0 5.51 1.11 7.51 3.12a10.56 10.56 0 0 1 3.11 7.52c0 5.86-4.77 10.61-10.62 10.61zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.51-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.16-1.52.27-.75.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37z"/></svg>';

function parseTipoDesdeUrl(): PipelineType {
  const tipo = new URLSearchParams(window.location.search).get('tipo');
  if (tipo === 'venta' || tipo === 'alquiler') return tipo;
  return 'captacion';
}

export function initTableroPipeline() {
  const root = document.querySelector<HTMLElement>('[data-pipeline-view]');
  if (!root) return;

  let pipelineActual: PipelineType = parseTipoDesdeUrl();
  let ultimaOperacion: OperationType = pipelineActual === 'alquiler' ? 'alquiler' : 'venta';
  let draggingLeadId: string | null = null;

  const sectionBtns = Array.from(
    root.querySelectorAll<HTMLButtonElement>('[data-pipeline-section]'),
  );
  const opBar = root.querySelector<HTMLElement>('[data-operation-bar]');
  const opBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-pipeline-op]'));
  const board = root.querySelector<HTMLElement>('[data-kanban-board]');

  function sincronizarUrl() {
    const params = new URLSearchParams(window.location.search);
    params.set('tipo', pipelineActual);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }

  function crearTarjeta(lead: Lead): HTMLElement {
    const { propiedades, agentes } = getCrmState();
    const agent = getAgent(agentes, lead.agentId);
    const dias = daysInStage(lead);

    const card = document.createElement('article');
    card.className = 'kanban-card';
    card.draggable = true;
    card.tabIndex = 0;
    card.dataset.leadId = lead.id;
    card.setAttribute(
      'aria-label',
      `${lead.name}, ${propertyLabel(lead, propiedades)}. Abrir detalle`,
    );

    const waPill =
      lead.unreadMessages > 0
        ? `<button type="button" class="kanban-wa-pill" data-card-wa aria-label="${lead.unreadMessages} mensaje sin leer de ${escapeHtml(lead.name)}. Responder">${WA_SVG}<span class="tabular-nums">${lead.unreadMessages}</span></button>`
        : '';

    card.innerHTML = `
      <div class="kanban-card-top">
        <div style="min-width:0">
          <h3 class="truncate">${escapeHtml(lead.name)}</h3>
          <p class="kanban-card-sub truncate">${escapeHtml(propertyLabel(lead, propiedades))}</p>
        </div>
        ${GRIP_SVG}
      </div>
      <div class="kanban-card-mid">
        <span class="badge badge-neutral">${escapeHtml(lead.origin)}</span>
        <span class="kanban-days tabular-nums">${dias === 0 ? 'Hoy' : `${dias} d`}</span>
      </div>
      <div class="kanban-card-foot">
        <div class="kanban-agent">
          <span class="avatar">${escapeHtml(agent.initials)}</span>
          <span class="truncate">${escapeHtml(agent.name)}</span>
        </div>
        ${waPill}
      </div>
    `;

    card.addEventListener('dragstart', (event) => {
      draggingLeadId = lead.id;
      card.classList.add('is-dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', lead.id);
      }
    });

    card.addEventListener('dragend', () => {
      draggingLeadId = null;
      card.classList.remove('is-dragging');
      board?.querySelectorAll('.kanban-col.is-over').forEach((el) => el.classList.remove('is-over'));
    });

    card.addEventListener('click', () => {
      if (draggingLeadId) return;
      abrirDetalleLead(lead.id, 'detalle');
    });

    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        abrirDetalleLead(lead.id, 'detalle');
      }
    });

    card.querySelector('[data-card-wa]')?.addEventListener('click', (event) => {
      event.stopPropagation();
      abrirDetalleLead(lead.id, 'whatsapp');
    });

    return card;
  }

  function render() {
    const { leads } = getCrmState();
    const esOperaciones = pipelineActual === 'venta' || pipelineActual === 'alquiler';

    sectionBtns.forEach((btn) => {
      const activo =
        btn.dataset.pipelineSection === (esOperaciones ? 'operaciones' : 'captacion');
      btn.classList.toggle('is-active', activo);
      btn.setAttribute('aria-pressed', String(activo));
    });

    opBar?.classList.toggle('is-hidden', !esOperaciones);
    opBtns.forEach((btn) => {
      const activo = btn.dataset.pipelineOp === pipelineActual;
      btn.classList.toggle('is-active', activo);
      btn.setAttribute('aria-pressed', String(activo));
    });

    if (!board) return;
    const stages = getStages(pipelineActual);
    const visibleLeads = leads.filter((lead) => lead.pipeline === pipelineActual);

    board.innerHTML = '';
    stages.forEach((stage) => {
      const leadsEtapa = visibleLeads.filter((lead) => lead.stage === stage);
      const col = document.createElement('section');
      col.className = 'kanban-col';
      col.dataset.stage = stage;
      col.innerHTML = `
        <div class="kanban-col-head">
          <h2>${escapeHtml(stage)}</h2>
          <span class="tabular-nums">${leadsEtapa.length}</span>
        </div>
      `;

      const body = document.createElement('div');
      body.className = 'kanban-col-body';

      if (leadsEtapa.length === 0) {
        body.innerHTML = '<div class="kanban-empty">Arrastrá una tarjeta acá</div>';
      } else {
        leadsEtapa.forEach((lead) => body.appendChild(crearTarjeta(lead)));
      }

      col.addEventListener('dragover', (event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        col.classList.add('is-over');
      });

      col.addEventListener('dragleave', (event) => {
        if (!col.contains(event.relatedTarget as Node)) {
          col.classList.remove('is-over');
        }
      });

      col.addEventListener('drop', (event) => {
        event.preventDefault();
        col.classList.remove('is-over');
        const id = event.dataTransfer?.getData('text/plain') || draggingLeadId;
        draggingLeadId = null;
        if (id && stages.includes(stage as Stage)) {
          updateLeadStage(id, stage as Stage);
        }
      });

      col.appendChild(body);
      board.appendChild(col);
    });
  }

  function cambiarPipeline(nuevo: PipelineType) {
    pipelineActual = nuevo;
    if (nuevo === 'venta' || nuevo === 'alquiler') ultimaOperacion = nuevo;
    sincronizarUrl();
    render();
  }

  sectionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.pipelineSection === 'captacion') cambiarPipeline('captacion');
      else cambiarPipeline(ultimaOperacion);
    });
  });

  opBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      cambiarPipeline(btn.dataset.pipelineOp === 'alquiler' ? 'alquiler' : 'venta');
    });
  });

  window.addEventListener('crm:pipeline-focus', (event) => {
    const pipeline = (event as CustomEvent<{ pipeline: PipelineType }>).detail?.pipeline;
    if (pipeline) cambiarPipeline(pipeline);
  });

  subscribeCrm(render);
  render();
}
