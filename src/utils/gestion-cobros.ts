/**
 * Controlador de GestionCobros.astro (/cobros): KPIs mensuales, filtro Pendientes/Pagados,
 * recordatorio por WhatsApp en verde y marcado de pago con animación y toast.
 */
import type { RentCharge } from '../types/crm';
import {
  buildRentWhatsAppUrl,
  escapeHtml,
  formatArs,
  formatDueDate,
  getRentChargesSummary,
  isRentChargeOverdue,
} from './crm-reglas';
import { getCrmState, markRentChargePaid, subscribeCrm } from './crm-store';
import { vincularHoverMagnetico } from './hover-magnetico';
import { notifyToast } from './toast';

const WA_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 32 32" fill="currentColor"><path d="M16.01 3.2c-7.07 0-12.8 5.73-12.8 12.8 0 2.26.59 4.46 1.71 6.4L3.1 29l6.78-1.78a12.74 12.74 0 0 0 6.13 1.56h.01c7.06 0 12.8-5.73 12.8-12.8 0-3.42-1.33-6.64-3.75-9.05A12.71 12.71 0 0 0 16.01 3.2zm0 23.42h-.01a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-4.02 1.06 1.07-3.92-.25-.4a10.58 10.58 0 0 1-1.62-5.65c0-5.86 4.77-10.63 10.64-10.63 2.84 0 5.51 1.11 7.51 3.12a10.56 10.56 0 0 1 3.11 7.52c0 5.86-4.77 10.61-10.62 10.61zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.51-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.16-1.52.27-.75.27-1.38.19-1.52-.08-.13-.29-.21-.61-.37z"/></svg>';

const CHECK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

const CHECK_CIRCLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>';

export function initGestionCobros() {
  const rootEl = document.querySelector<HTMLElement>('[data-cobros-view]');
  if (!rootEl) return;
  const root = rootEl;

  let tabActual: 'pendientes' | 'pagados' = 'pendientes';
  const exitingIds = new Set<string>();

  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-cobros-tab]'));
  const listEl = root.querySelector<HTMLElement>('[data-cobros-list]');
  const emptyEl = root.querySelector<HTMLElement>('[data-cobros-empty]');

  function crearFilaCobro(charge: RentCharge): HTMLElement {
    const overdue = isRentChargeOverdue(charge);
    const dueLabel = charge.paidAt
      ? `Vencía ${formatDueDate(charge.dueDate)}`
      : overdue
        ? `Venció ${formatDueDate(charge.dueDate)}`
        : `Vence ${formatDueDate(charge.dueDate)}`;

    const article = document.createElement('article');
    article.className = 'charge-row';

    const accionesHtml =
      tabActual === 'pendientes'
        ? `
          <div class="charge-actions">
            <a
              href="${escapeHtml(buildRentWhatsAppUrl(charge))}"
              target="_blank"
              rel="noreferrer noopener"
              class="btn btn-whatsapp-outline btn-sm advanced-hover"
              data-magnetic="subtle"
            >
              ${WA_SVG}
              <span>Recordar por WhatsApp</span>
            </a>
            <button type="button" class="btn btn-primary btn-sm" data-mark-paid>
              ${CHECK_SVG}
              <span>Marcar como pagado</span>
            </button>
          </div>
        `
        : `<span class="badge badge-whatsapp">${CHECK_CIRCLE_SVG} Pagado</span>`;

    article.innerHTML = `
      <div class="charge-left">
        <div class="charge-head">
          <h2 class="truncate">${escapeHtml(charge.tenantName)}</h2>
          ${overdue ? '<span class="badge badge-danger">Vencido</span>' : ''}
        </div>
        <p class="charge-addr truncate">${escapeHtml(charge.propertyAddress)}</p>
      </div>
      <div class="charge-right">
        <div class="charge-amount-col">
          <p class="charge-amount tabular-nums">${escapeHtml(formatArs(charge.amountArs))}</p>
          <p class="charge-due ${overdue ? 'is-overdue' : ''}">${escapeHtml(dueLabel)}</p>
        </div>
        ${accionesHtml}
      </div>
    `;

    article.querySelector('[data-mark-paid]')?.addEventListener('click', () => {
      if (exitingIds.has(charge.id)) return;
      exitingIds.add(charge.id);
      article.classList.add('is-exiting');
      window.setTimeout(() => {
        markRentChargePaid(charge.id);
        exitingIds.delete(charge.id);
        notifyToast({
          title: `Pago registrado: ${charge.tenantName}`,
          description: formatArs(charge.amountArs),
        });
      }, 220);
    });

    return article;
  }

  function render() {
    const { rentCharges } = getCrmState();
    const summary = getRentChargesSummary(rentCharges);

    const set = (sel: string, text: string) => {
      const el = root.querySelector(sel);
      if (el) el.textContent = text;
    };

    set('[data-kpi-paid]', String(summary.paidCount));
    set('[data-kpi-total]', `de ${summary.totalCount}`);
    set('[data-kpi-pending]', String(summary.pendingCount));
    set(
      '[data-kpi-overdue]',
      `${summary.overdueCount} ${summary.overdueCount === 1 ? 'vencido' : 'vencidos'}`,
    );
    root
      .querySelector('[data-kpi-overdue-wrap]')
      ?.classList.toggle('is-hidden', summary.overdueCount === 0);
    set('[data-kpi-amount]', formatArs(summary.pendingAmountArs));
    set('[data-tab-count="pendientes"]', String(summary.pendingCount));
    set('[data-tab-count="pagados"]', String(summary.paidCount));

    tabBtns.forEach((btn) => {
      const activo = btn.dataset.cobrosTab === tabActual;
      btn.classList.toggle('is-active', activo);
      btn.setAttribute('aria-pressed', String(activo));
    });

    const visibles =
      tabActual === 'pendientes'
        ? rentCharges
            .filter((c) => c.paidAt === null)
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        : rentCharges
            .filter((c) => c.paidAt !== null)
            .sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''));

    if (emptyEl && listEl) {
      emptyEl.classList.toggle('is-hidden', visibles.length > 0);
      listEl.classList.toggle('is-hidden', visibles.length === 0);
      emptyEl.textContent =
        tabActual === 'pendientes'
          ? '¡Al día! No quedan cobros pendientes este mes.'
          : 'Todavía no hay pagos registrados este mes.';

      listEl.innerHTML = '';
      visibles.forEach((charge) => listEl.appendChild(crearFilaCobro(charge)));
      vincularHoverMagnetico(listEl);
    }
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabActual = btn.dataset.cobrosTab === 'pagados' ? 'pagados' : 'pendientes';
      render();
    });
  });

  subscribeCrm(render);
  render();
}
