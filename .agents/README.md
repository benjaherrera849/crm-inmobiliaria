# Referencia técnica para agentes — `inmobiliaria-crm`

## 1. Mapa componente ↔ script y contratos DOM (`data-*`)

Renombrar cualquier `data-*` o `CustomEvent` rompe la interactividad en runtime sin error de TypeScript.

| Componente `.astro` | Script acoplado | Selectores / eventos críticos |
| --- | --- | --- |
| `src/layouts/Layout.astro` | `src/utils/crm-store.ts` | `<script type="application/json" data-crm-seed>`, `sessionStorage['lh_crm_state_v1']`. Emite `crm:state-changed`. |
| `src/components/TopBar.astro` | Inline + `crm-store.ts` | `[data-open-create-lead]`, `[data-reset-demo-btn]`. Emite `crm:open-create-lead`. |
| `src/components/DrawerDetalleLead.astro` | `src/utils/drawers-lead.ts` | `[data-lead-drawer]`, `[data-lead-tab]`, `[data-lead-panel]`, `[data-lead-stage-select]`, `[data-lead-note-form]`, `[data-lead-wa-form]`, `[data-lead-timeline]`, `[data-lead-wa-messages]`. Escucha `crm:open-lead`. |
| `src/components/DrawerNuevoLead.astro` | `src/utils/drawers-lead.ts` | `[data-create-lead-drawer]`, `[data-create-lead-form]`, `[data-new-pipeline]`, `[data-new-stage-select]`, `[data-new-property-select]`. Escucha `crm:open-create-lead`, emite `crm:pipeline-focus`. |
| `src/components/SelectorCampo.astro` | `src/utils/selectores-campo.ts` | `[data-custom-select]`, `[data-select-native]`, `[data-select-trigger]`, `[data-select-value]`, `[data-select-menu]`, `[data-select-option]`. |
| `src/components/Toast.astro` | `src/utils/toast.ts` | `#toast-region[popover="manual"]`. Escucha `window` `'app:toast'`. |
| `src/components/hoy/BandejaHoy.astro` | `src/utils/bandeja-hoy.ts` | `[data-today-view]`, `[data-today-summary]`, `[data-today-pills]`, `[data-today-clear]`, `[data-block="new\|visit\|followup\|rent"]`, `[data-block-list]`. |
| `src/components/pipeline/TableroPipeline.astro` | `src/utils/tablero-pipeline.ts` | `[data-pipeline-view]`, `[data-pipeline-section]`, `[data-operation-bar]`, `[data-pipeline-op]`, `[data-kanban-board]`, `[data-stage]`, `[data-lead-id]`. Lee/escribe `?tipo=`. |
| `src/components/propiedades/ListaPropiedades.astro` + `DrawerPropiedad.astro` | `src/utils/abm-propiedades.ts` | `[data-propiedades-view]`, `[data-prop-search]`, `[data-prop-op]`, `[data-prop-status]`, `[data-prop-list]`, `[data-prop-drawer]`, `[data-prop-form]`, `[data-images-section]`, `[data-dropzone]`, `[data-delete-dialog]`. |
| `src/components/cobros/GestionCobros.astro` | `src/utils/gestion-cobros.ts` | `[data-cobros-view]`, `[data-cobros-tab]`, `[data-cobros-list]`, `[data-cobros-empty]`, `[data-kpi-*]`. |
| `src/components/dashboard/PanelDashboard.astro` + `AnaliticaWeb.astro` | `src/utils/panel-dashboard.ts` | `[data-dashboard-view]`, `[data-dash-period]`, `[data-dash-tab]`, `[data-dash-panel]`, `[data-prop-filter]`, `[data-web-conv]`, `[data-demand-tab]`, `[data-web-source-badge]`, `[data-web-source-text]`. Lee/escribe `?periodo=` y `?vista=`. |

## 2. Acoplamientos globales

- **`[data-sliding-tabs="pill"]`** (`src/utils/selectores-deslizables.ts`): exige que los `<button>` sean hijos directos (`:scope > button`) y alternen `.is-active`. Usa `MutationObserver` + `ResizeObserver`.
- **`.advanced-hover`** (`src/utils/hover-magnetico.ts`): requiere `--mx`/`--my` en `src/styles/global.css` y `pointer-events: none` en hijos `span`/`svg`.
- **Separación servidor/cliente**: `src/data/propiedades.ts` usa `getImage()` de `astro:assets` solo durante el build en `Layout.astro`. No importar `src/assets/*` ni `src/data/propiedades.ts` desde `src/utils/*`.

## 3. Capa HTTP y analítica GTM (`src/utils/crm-api.ts`)

- Variables de entorno:
  - `PUBLIC_API_URL` (vacía por defecto → modo local en `sessionStorage`).
  - `PUBLIC_WEB_URL` (default `https://inmobiliaria-landing-dun.vercel.app`).
  - `PUBLIC_ANALYTICS_API_URL` (endpoint opcional dedicado para métricas GTM/GA4; tiene prioridad en `obtenerAnaliticaWebApi`).
  - `PUBLIC_GTM_ID` (opcional; inyecta GTM en `src/layouts/Layout.astro` con `data-gtm-id`).
- Funciones expuestas: `apiActiva`, `analiticaWebActiva`, `obtenerEstadoInicialApi`, `crearLeadApi`, `actualizarEtapaLeadApi`, `agregarNotaLeadApi`, `registrarActividadLeadApi`, `enviarMensajeWhatsAppApi`, `marcarLeadHechoApi`, `marcarCobroPagadoApi`, `crearPropiedadApi`, `actualizarPropiedadApi`, `eliminarPropiedadApi`, `subirImagenesPropiedadApi`, `marcarPortadaApi`, `eliminarImagenApi`, `obtenerAnaliticaWebApi`.
- En `src/utils/panel-dashboard.ts`, `obtenerAnaliticaWebApi(period)` cachea resultados por `Period` (`7 | 30 | 90`), hidrata `row.property` por `id` contra el store y alterna `[data-web-source-badge]` (`"Datos de muestra"` ↔ `"GTM · En vivo"`).
- El contrato de datos de propiedad (`PropiedadCrm` en `src/types/propiedad.ts`) es un superset compatible con `Propiedad` de `C:\inmobiliaria-frontend\src\types\propiedad.ts`.
