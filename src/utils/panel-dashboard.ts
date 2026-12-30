/**
 * Controlador de /dashboard (PanelDashboard.astro + AnaliticaWeb.astro):
 * sincroniza ?periodo=7|30|90&vista=negocio|propiedades|web y calcula las 3 vistas desde el store.
 */
import { getWebAnalyticsSnapshot } from '../data/analitica-web';
import type { DashboardView, Period, WebAnalyticsSnapshot } from '../types/crm';
import { analiticaWebActiva, obtenerAnaliticaWebApi } from './crm-api';
import {
  escapeHtml,
  formatResponseTime,
  getDashboardMetrics,
  getPropertyPerformanceMetrics,
  obtenerPrecioReferencia,
} from './crm-reglas';
import { getCrmState, subscribeCrm } from './crm-store';

function parseParams(): { period: Period; view: DashboardView } {
  const params = new URLSearchParams(window.location.search);
  const p = Number(params.get('periodo'));
  const period: Period = p === 7 || p === 90 ? p : 30;
  const v = params.get('vista');
  const view: DashboardView = v === 'propiedades' || v === 'web' ? v : 'negocio';
  return { period, view };
}

function fmtNum(val: number): string {
  return new Intl.NumberFormat('es-AR').format(val);
}

function fmtDec(val: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(val);
}

function fmtPct(val: number): string {
  return `${fmtDec(val)}%`;
}

export function initPanelDashboard() {
  const root = document.querySelector<HTMLElement>('[data-dashboard-view]');
  if (!root) return;

  const inicial = parseParams();
  let period: Period = inicial.period;
  let view: DashboardView = inicial.view;
  let propFilter: 'todas' | 'publicitadas' | 'sin-pauta' = 'todas';
  let webConvFilter: 'todas' | 'baja' | 'alta' = 'todas';
  let demandTab: 'operations' | 'types' | 'rooms' | 'filters' = 'filters';

  // Caché en memoria por período para evitar re-pedir métricas reales en cada cambio de tab/filtro
  const webApiCache = new Map<Period, WebAnalyticsSnapshot>();
  const webInflight = new Set<Period>();
  const webAttempted = new Set<Period>();

  const periodBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-dash-period]'));
  const tabBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-dash-tab]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-dash-panel]'));
  const propFilterBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-prop-filter]'));
  const webConvBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-web-conv]'));
  const demandBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-demand-tab]'));

  function syncUrl() {
    const params = new URLSearchParams(window.location.search);
    params.set('periodo', String(period));
    params.set('vista', view);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }

  function setText(sel: string, text: string) {
    const el = root!.querySelector(sel);
    if (el) el.textContent = text;
  }

  function renderNegocio() {
    const { leads } = getCrmState();
    const metrics = getDashboardMetrics(leads, period);

    setText('[data-biz-total-sub]', `${metrics.total} leads en los últimos ${period} días`);
    setText('[data-biz-portal-share]', `${metrics.portalShare}% portales`);
    setText('[data-biz-sale-sub]', `Pipeline de venta · ${metrics.saleCount} leads`);
    setText('[data-biz-response]', formatResponseTime(metrics.averageResponseMinutes));
    setText('[data-biz-stale]', String(metrics.staleCount));
    setText('[data-biz-captured]', String(metrics.captured));
    setText('[data-biz-closed]', String(metrics.closed));

    const convEl = root!.querySelector('[data-biz-conversion-note]');
    if (convEl) {
      convEl.innerHTML = `Los referidos convierten <strong>${metrics.referralConversion}%</strong>; los portales, <strong>${metrics.portalConversion}%</strong>.`;
    }

    const maxOrigin = Math.max(1, ...metrics.originStats.map((o) => o.count));
    const originsEl = root!.querySelector('[data-biz-origins]');
    if (originsEl) {
      originsEl.innerHTML = metrics.originStats
        .map(
          (item) => `
          <div class="origin-row">
            <span class="origin-label truncate">${escapeHtml(item.origin)}</span>
            <div class="origin-track">
              <div class="origin-fill" style="width:${(item.count / maxOrigin) * 100}%"></div>
            </div>
            <span class="origin-val tabular-nums">${item.count} <span>· ${item.percentage}%</span></span>
          </div>
        `,
        )
        .join('');
    }

    const maxFunnel = Math.max(1, ...metrics.funnel.map((f) => f.count));
    const funnelEl = root!.querySelector('[data-biz-funnel]');
    if (funnelEl) {
      funnelEl.innerHTML = metrics.funnel
        .map((item) => {
          const pct = Math.round((item.count / maxFunnel) * 100);
          return `
            <div class="funnel-row">
              <span class="funnel-stage truncate">${escapeHtml(item.stage)}</span>
              <div class="funnel-bar">
                <div class="funnel-bar-fill" style="width:${pct}%">${item.count > 0 ? `${pct}%` : ''}</div>
              </div>
              <span class="funnel-num tabular-nums">${item.count}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  function renderPropiedades() {
    const { leads, propiedades } = getCrmState();
    const pm = getPropertyPerformanceMetrics(leads, propiedades, period);

    setText('[data-prop-adv-sub]', `${pm.advertisedCount} propiedades con pauta activa`);
    setText('[data-prop-org-sub]', `${pm.organicCount} propiedades sin publicidad`);
    setText('[data-prop-adv-avg]', fmtDec(pm.avgInquiriesAdvertised));
    setText('[data-prop-org-avg]', fmtDec(pm.avgInquiriesOrganic));
    setText('[data-prop-period-note]', `consultas / propiedad (${period}d)`);
    setText('[data-prop-period-note-org]', `consultas / propiedad (${period}d)`);
    setText('[data-prop-lift]', pm.liftMultiplier !== null ? `${fmtDec(pm.liftMultiplier)}x` : '—');
    setText('[data-prop-comp-sub]', `Comparativa de los últimos ${period} días`);

    const maxAvg = Math.max(1, pm.avgInquiriesAdvertised, pm.avgInquiriesOrganic);
    const compEl = root!.querySelector('[data-prop-comp-bars]');
    if (compEl) {
      compEl.innerHTML = [
        { label: 'Con publicidad', val: pm.avgInquiriesAdvertised, muted: false },
        { label: 'Sin publicidad', val: pm.avgInquiriesOrganic, muted: true },
      ]
        .map(
          (row) => `
          <div class="comp-row">
            <span class="comp-label truncate">${row.label}</span>
            <div class="comp-track">
              <div class="comp-fill ${row.muted ? 'is-muted' : ''}" style="width:${(row.val / maxAvg) * 100}%"></div>
            </div>
            <span class="comp-val tabular-nums">${fmtDec(row.val)}</span>
          </div>
        `,
        )
        .join('');
    }

    propFilterBtns.forEach((btn) =>
      btn.classList.toggle('is-active', btn.dataset.propFilter === propFilter),
    );

    const rows =
      propFilter === 'publicitadas'
        ? pm.rows.filter((r) => r.isAdvertised)
        : propFilter === 'sin-pauta'
          ? pm.rows.filter((r) => !r.isAdvertised)
          : pm.rows;

    const rowsEl = root!.querySelector('[data-prop-perf-rows]');
    if (rowsEl) {
      rowsEl.innerHTML = rows
        .map(({ property, adCount, isAdvertised, inquiries, visits }) => {
          const tags = isAdvertised
            ? property.adChannels
                .map((c) => `<span class="badge badge-neutral">${escapeHtml(c)}</span>`)
                .join('')
            : '<span class="perf-no-ads">Sin publicidad activa</span>';

          return `
            <div class="perf-row">
              <div style="min-width:0;flex:1">
                <div class="perf-title-row">
                  <strong class="truncate">${escapeHtml(property.tipo)} · ${escapeHtml(property.barrio)}</strong>
                  <span class="perf-price tabular-nums">${escapeHtml(obtenerPrecioReferencia(property))}</span>
                </div>
                <p class="perf-addr truncate">${escapeHtml(property.direccion)}</p>
                <div class="perf-tags">${tags}</div>
              </div>
              <div class="perf-stats tabular-nums">
                <div><small>Pauta</small><strong>${adCount} ${adCount === 1 ? 'canal' : 'canales'}</strong></div>
                <div><small>Consultas</small><strong>${inquiries}</strong></div>
                <div><small>Visitas</small><strong>${visits}</strong></div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  function syncWebAnalytics(targetPeriod: Period) {
    if (!analiticaWebActiva()) return;
    if (webApiCache.has(targetPeriod) || webInflight.has(targetPeriod) || webAttempted.has(targetPeriod)) {
      return;
    }

    webInflight.add(targetPeriod);
    void obtenerAnaliticaWebApi(targetPeriod)
      .then((snapshot) => {
        if (snapshot) {
          webApiCache.set(targetPeriod, snapshot);
          if (view === 'web' && period === targetPeriod) {
            renderWeb();
          }
        }
      })
      .finally(() => {
        webInflight.delete(targetPeriod);
        webAttempted.add(targetPeriod);
      });
  }

  function renderWeb() {
    const { propiedades } = getCrmState();
    const cachedApi = webApiCache.get(period);
    const data = cachedApi ?? getWebAnalyticsSnapshot(period, propiedades);
    const propById = new Map(propiedades.map((p) => [p.id, p]));
    const alertCount = data.properties.filter((r) => r.lowConversionAlert).length;
    const waShare =
      data.totalInquiries > 0 ? Math.round((data.whatsappClicks / data.totalInquiries) * 100) : 0;

    // Actualiza el indicador visual entre datos de muestra locales y métricas reales vía GTM
    const sourceBadge = root!.querySelector<HTMLElement>('[data-web-source-badge]');
    const sourceText = root!.querySelector<HTMLElement>('[data-web-source-text]');
    const isLive = data.source === 'api';
    if (sourceBadge) {
      sourceBadge.classList.toggle('badge-whatsapp', isLive);
      sourceBadge.classList.toggle('badge-brand', !isLive);
    }
    if (sourceText) {
      sourceText.textContent = isLive ? 'GTM · En vivo' : 'Datos de muestra';
    }

    syncWebAnalytics(period);

    setText('[data-web-views-sub]', `Personas que abrieron una ficha (${period}d)`);
    setText('[data-web-views]', fmtNum(data.propertyViews));
    setText('[data-web-sessions]', `en ${fmtNum(data.totalSessions)} visitas al sitio`);
    setText('[data-web-inquiries]', fmtNum(data.totalInquiries));
    setText(
      '[data-web-inquiries-sub]',
      `${fmtNum(data.whatsappClicks)} WhatsApp · ${fmtNum(data.formInquiries)} formulario`,
    );
    setText('[data-web-rate]', fmtPct(data.clickToInquiryRate));
    setText(
      '[data-web-rate-sub]',
      alertCount > 0
        ? `${alertCount} ${alertCount === 1 ? 'propiedad' : 'propiedades'} para revisar`
        : 'Rendimiento parejo',
    );
    setText('[data-web-valuations]', fmtNum(data.valuationRequests));
    setText('[data-web-valuations-sub]', `propietarios interesados (${period}d)`);
    setText('[data-web-funnel-sub]', `Paso a paso de los visitantes en los últimos ${period} días`);
    setText(
      '[data-web-channel-label]',
      `WhatsApp ${waShare}% · Formulario ${100 - waShare}%`,
    );
    setText(
      '[data-web-device-label]',
      `Celular ${data.mobileShare}% · Computadora ${100 - data.mobileShare}%`,
    );
    setText('[data-web-map-pins]', fmtNum(data.mapInteractions.pinClicks));
    setText('[data-web-map-expands]', fmtNum(data.mapInteractions.mobileExpands));
    setText('[data-web-conv-baja-label]', `Baja conversión (${alertCount})`);
    setText('[data-web-events-sub]', `Acciones registradas durante los últimos ${period} días`);

    const setWidth = (sel: string, pct: number) => {
      const el = root!.querySelector<HTMLElement>(sel);
      if (el) el.style.width = `${pct}%`;
    };
    setWidth('[data-bar-wa]', waShare);
    setWidth('[data-bar-form]', 100 - waShare);
    setWidth('[data-bar-mobile]', data.mobileShare);
    setWidth('[data-bar-desktop]', 100 - data.mobileShare);

    const maxFunnel = Math.max(1, ...data.funnel.map((s) => s.count));
    const funnelEl = root!.querySelector('[data-web-funnel]');
    if (funnelEl) {
      funnelEl.innerHTML = data.funnel
        .map((step) => {
          const pct = Math.max(6, Math.round((step.count / maxFunnel) * 100));
          const rateHtml =
            step.rateFromPrevious !== null
              ? `<span class="funnel-step-rate">(${step.rateFromPrevious}% ${escapeHtml(step.rateLabel ?? '')})</span>`
              : '';
          return `
            <div>
              <div class="funnel-step-head">
                <span class="funnel-step-label">${escapeHtml(step.label)}</span>
                <span class="tabular-nums"><strong>${fmtNum(step.count)}</strong>${rateHtml}</span>
              </div>
              <div class="funnel-track"><div class="funnel-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        })
        .join('');
    }

    webConvBtns.forEach((btn) =>
      btn.classList.toggle('is-active', btn.dataset.webConv === webConvFilter),
    );

    const filteredProps =
      webConvFilter === 'baja'
        ? data.properties.filter((r) => r.lowConversionAlert)
        : webConvFilter === 'alta'
          ? [...data.properties]
              .filter((r) => !r.lowConversionAlert)
              .sort((a, b) => b.conversionRate - a.conversionRate)
          : data.properties;

    const propsEl = root!.querySelector('[data-web-props-rows]');
    if (propsEl) {
      propsEl.innerHTML = filteredProps
        .map((row) => {
          const prop = propById.get(row.property?.id) ?? row.property;
          return `
          <div class="metric-row">
            <div style="min-width:0;flex:1">
              <div class="metric-row-title">
                <strong class="truncate">${escapeHtml(prop.tipo)} · ${escapeHtml(prop.barrio)}</strong>
                <span class="metric-row-price tabular-nums">${escapeHtml(obtenerPrecioReferencia(prop))}</span>
                ${row.lowConversionAlert ? '<span class="badge badge-warning">Muchas vistas, pocas consultas</span>' : ''}
              </div>
              <p class="metric-row-sub truncate">${escapeHtml(prop.direccion)}</p>
            </div>
            <div class="metric-cols tabular-nums">
              <div><small>Vistas</small><strong>${fmtNum(row.views)}</strong></div>
              <div><small>WhatsApp</small><strong>${fmtNum(row.whatsappClicks)}</strong></div>
              <div><small>Formulario</small><strong>${fmtNum(row.formInquiries)}</strong></div>
              <div><small>Conversión</small><strong class="${row.lowConversionAlert ? 'conv-low' : 'conv-ok'}">${fmtPct(row.conversionRate)}</strong></div>
            </div>
          </div>
        `;
        })
        .join('');
    }

    demandBtns.forEach((btn) =>
      btn.classList.toggle('is-active', btn.dataset.demandTab === demandTab),
    );

    const demandItems = data.demand[demandTab];
    const maxDemand = Math.max(1, ...demandItems.map((i) => i.count));
    const demandEl = root!.querySelector('[data-demand-bars]');
    if (demandEl) {
      demandEl.innerHTML = demandItems
        .map(
          (item) => `
          <div class="bar-row">
            <span class="bar-name truncate">${escapeHtml(item.label)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${(item.count / maxDemand) * 100}%"></div></div>
            <span class="bar-val tabular-nums">${fmtNum(item.count)} <span>· ${item.percentage}%</span></span>
          </div>
        `,
        )
        .join('');
    }

    const eventsEl = root!.querySelector('[data-web-events-list]');
    if (eventsEl) {
      eventsEl.innerHTML = data.trackedEvents
        .map(
          (ev) => `
          <div class="event-row">
            <span class="truncate">${escapeHtml(ev.label)}</span>
            <strong class="tabular-nums">${fmtNum(ev.count)}</strong>
          </div>
        `,
        )
        .join('');
    }
  }

  function render() {
    setText(
      '[data-dash-subtitle]',
      view === 'propiedades'
        ? 'Rendimiento de cada propiedad según su nivel de publicidad.'
        : view === 'web'
          ? 'Cómo recorren tu sitio web quienes buscan propiedades.'
          : 'Una lectura simple del negocio, sin ruido.',
    );

    periodBtns.forEach((btn) =>
      btn.classList.toggle('is-active', Number(btn.dataset.dashPeriod) === period),
    );
    tabBtns.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.dashTab === view));
    panels.forEach((panel) => panel.classList.toggle('is-hidden', panel.dataset.dashPanel !== view));

    if (view === 'negocio') renderNegocio();
    else if (view === 'propiedades') renderPropiedades();
    else renderWeb();
  }

  periodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = Number(btn.dataset.dashPeriod);
      period = p === 7 || p === 90 ? p : 30;
      syncUrl();
      render();
    });
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const v = btn.dataset.dashTab;
      view = v === 'propiedades' || v === 'web' ? v : 'negocio';
      syncUrl();
      render();
    });
  });

  propFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      propFilter = (btn.dataset.propFilter as typeof propFilter) || 'todas';
      renderPropiedades();
    });
  });

  webConvBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      webConvFilter = (btn.dataset.webConv as typeof webConvFilter) || 'todas';
      renderWeb();
    });
  });

  demandBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      demandTab = (btn.dataset.demandTab as typeof demandTab) || 'filters';
      renderWeb();
    });
  });

  subscribeCrm(render);
  render();
}
