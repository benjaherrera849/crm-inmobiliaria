/**
 * Controlador de BandejaHoy.astro (/): agrupa consultas sin responder, visitas de hoy,
 * seguimientos vencidos y alerta de cobros vencidos con acciones rápidas (llamar, WhatsApp, hecho).
 */
import type { Lead } from '../types/crm';
import {
  escapeHtml,
  formatArs,
  formatRelative,
  formatVisitTime,
  getNewLeads,
  getOverdueRentSummary,
  getPendingFollowUps,
  getProperty,
  getTodayVisits,
  isUnansweredOver24Hours,
  propertyLabel,
} from './crm-reglas';
import {
  abrirDetalleLead,
  getCrmState,
  getNewLeadId,
  logActivity,
  markLeadDone,
  subscribeCrm,
} from './crm-store';

const PHONE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';

const WA_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 32 32" fill="currentColor"><path d="M16.01 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 29l6.78-1.78a12.74 12.74 0 0 0 6.13 1.56h.01c7.06 0 12.8-5.73 12.8-12.8 0-3.42-1.33-6.64-3.75-9.05A12.71 12.71 0 0 0 16.01 3.2zm0 23.42h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.02 1.06 1.07-3.92-.25-.4a10.58 10.58 0 0 1-1.62-5.65c0-5.86 4.77-10.63 10.64-10.63 2.84 0 5.51 1.11 7.51 3.12a10.56 10.56 0 0 1 3.11 7.52c0 5.86-4.77 10.61-10.62 10.61zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.51-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.16-1.52.27-.75.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37z"/></svg>';

const CHECK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

export function initBandejaHoy() {
  const rootEl = document.querySelector<HTMLElement>('[data-today-view]');
  if (!rootEl) return;
  const root = rootEl;

  const summaryEl = root.querySelector<HTMLElement>('[data-today-summary]');
  const pillsEl = root.querySelector<HTMLElement>('[data-today-pills]');
  const clearEl = root.querySelector<HTMLElement>('[data-today-clear]');
  const exitingIds = new Set<string>();

  function renderLeadRow(lead: Lead, variant: 'new' | 'visit' | 'followup'): HTMLElement {
    const { propiedades } = getCrmState();
    const property = getProperty(propiedades, lead.propertyId);
    const overdue24h = variant === 'new' && isUnansweredOver24Hours(lead);
    const digits = lead.phone.replace(/\D/g, '');
    const propLabel = propertyLabel(lead, propiedades);

    const article = document.createElement('article');
    article.className = 'lead-row';
    article.dataset.leadId = lead.id;

    const visitBadge =
      variant === 'visit' && lead.visitAt
        ? `<span class="badge badge-brand tabular-nums">${escapeHtml(formatVisitTime(lead.visitAt))}</span>`
        : '';

    const timeBadge =
      variant === 'new'
        ? `<span class="badge ${overdue24h ? 'badge-danger' : 'badge-neutral'}">${escapeHtml(formatRelative(lead.createdAt))}</span>`
        : '';

    const subText =
      variant === 'visit' && property ? `${property.direccion} · ${propLabel}` : propLabel;

    const metaText =
      variant === 'followup'
        ? `<span class="lead-row-meta">Último contacto ${escapeHtml(formatRelative(lead.lastContactAt ?? lead.createdAt))}</span>`
        : '';

    article.innerHTML = `
      <div class="lead-row-main">
        <div class="lead-row-top">
          ${visitBadge}
          <span class="lead-row-name truncate">${escapeHtml(lead.name)}</span>
          <span class="badge badge-neutral">${escapeHtml(lead.origin)}</span>
          ${timeBadge}
        </div>
        <p class="lead-row-sub truncate">${escapeHtml(subText)}</p>
      </div>
      <div class="lead-row-actions">
        ${metaText}
        <div class="quick-btns">
          <a
            href="tel:${escapeHtml(digits)}"
            class="btn-icon"
            data-action="call"
            aria-label="Llamar a ${escapeHtml(lead.name)}"
            title="Llamar"
          >${PHONE_SVG}</a>
          <button
            type="button"
            class="btn-icon btn-wa-row ${lead.unreadMessages > 0 ? 'has-unread' : ''}"
            data-action="wa"
            aria-label="Responder WhatsApp de ${escapeHtml(lead.name)}"
            title="${lead.unreadMessages > 0 ? 'Mensaje sin leer · Responder WhatsApp' : 'Responder por WhatsApp'}"
          >
            ${WA_SVG}
            ${lead.unreadMessages > 0 ? `<span class="wa-dot tabular-nums">${lead.unreadMessages}</span>` : ''}
          </button>
          <button
            type="button"
            class="btn-icon"
            data-action="done"
            aria-label="Marcar ${variant === 'visit' ? 'visita' : 'seguimiento'} de ${escapeHtml(lead.name)} como hecho"
            title="Marcar como hecho"
          >${CHECK_SVG}</button>
        </div>
      </div>
    `;

    article.addEventListener('click', () => {
      abrirDetalleLead(lead.id, 'detalle');
    });

    article.querySelector('[data-action="call"]')?.addEventListener('click', (event) => {
      event.stopPropagation();
      logActivity(lead.id, 'call');
    });

    article.querySelector('[data-action="wa"]')?.addEventListener('click', (event) => {
      event.stopPropagation();
      abrirDetalleLead(lead.id, 'whatsapp');
    });

    article.querySelector('[data-action="done"]')?.addEventListener('click', (event) => {
      event.stopPropagation();
      if (exitingIds.has(lead.id)) return;
      exitingIds.add(lead.id);
      article.classList.add('is-exiting');
      window.setTimeout(() => {
        markLeadDone(lead.id, variant === 'visit');
        exitingIds.delete(lead.id);
      }, 220);
    });

    return article;
  }

  function render() {
    const { leads, rentCharges } = getCrmState();
    const newLeads = getNewLeads(leads, getNewLeadId());
    const visits = getTodayVisits(leads);
    const followUps = getPendingFollowUps(leads);
    const overdueRent = getOverdueRentSummary(rentCharges);

    const pills: { href: string; label: string; danger?: boolean }[] = [];
    if (newLeads.length > 0) {
      pills.push({
        href: '#bloque-nuevos',
        label: `${newLeads.length} ${newLeads.length === 1 ? 'consulta sin responder' : 'consultas sin responder'}`,
      });
    }
    if (visits.length > 0) {
      pills.push({
        href: '#bloque-visitas',
        label: `${visits.length} ${visits.length === 1 ? 'visita hoy' : 'visitas hoy'}`,
      });
    }
    if (followUps.length > 0) {
      pills.push({
        href: '#bloque-seguimientos',
        label: `${followUps.length} ${followUps.length === 1 ? 'seguimiento' : 'seguimientos'}`,
      });
    }
    if (overdueRent.count > 0) {
      pills.push({
        href: '#bloque-cobros',
        label: `${overdueRent.count} ${overdueRent.count === 1 ? 'cobro vencido' : 'cobros vencidos'}`,
        danger: true,
      });
    }

    const allClear = pills.length === 0;
    if (summaryEl) {
      summaryEl.textContent = allClear
        ? 'Todo al día. No hay urgencias pendientes.'
        : 'Lo que requiere tu atención hoy en Olavarría.';
    }

    if (pillsEl) {
      pillsEl.classList.toggle('is-hidden', allClear);
      pillsEl.innerHTML = pills
        .map(
          (p) =>
            `<a href="${p.href}" class="summary-pill tabular-nums ${p.danger ? 'is-danger' : ''}">${escapeHtml(p.label)}</a>`,
        )
        .join('');
    }

    clearEl?.classList.toggle('is-hidden', !allClear);

    const bloques: { key: 'new' | 'visit' | 'followup'; items: Lead[] }[] = [
      { key: 'new', items: newLeads },
      { key: 'visit', items: visits },
      { key: 'followup', items: followUps },
    ];

    bloques.forEach(({ key, items }) => {
      const sec = root.querySelector<HTMLElement>(`[data-block="${key}"]`);
      const countEl = root.querySelector<HTMLElement>(`[data-block-count="${key}"]`);
      const listEl = root.querySelector<HTMLElement>(`[data-block-list="${key}"]`);

      sec?.classList.toggle('is-hidden', items.length === 0);
      if (countEl) countEl.textContent = String(items.length);
      if (listEl) {
        listEl.innerHTML = '';
        items.forEach((lead) => listEl.appendChild(renderLeadRow(lead, key)));
      }
    });

    const rentBlock = root.querySelector<HTMLElement>('[data-block="rent"]');
    const rentText = root.querySelector<HTMLElement>('[data-rent-alert-text]');
    rentBlock?.classList.toggle('is-hidden', overdueRent.count === 0);
    if (rentText) {
      rentText.textContent = `${overdueRent.count} ${overdueRent.count === 1 ? 'alquiler vencido' : 'alquileres vencidos'} · ${formatArs(overdueRent.amountArs)}`;
    }
  }

  subscribeCrm(render);
  render();
}
