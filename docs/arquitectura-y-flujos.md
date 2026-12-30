# Qué se puede romper y cómo fluye el CRM

## Cosas que se pueden romper fácil

Todo lo interactivo conecta un `.astro` con su script en `src/utils/` usando atributos `data-*` y eventos custom. Si renombrás un `data-*` o un ID en el HTML, TypeScript no te va a avisar y esa parte deja de responder.

1. **Seed inicial (`Layout.astro` → `crm-store.ts`)**
   - `Layout.astro` arma los datos demo en build y los mete en `<script type="application/json" data-crm-seed>`.
   - `crm-store.ts` los lee la primera vez y los guarda en `sessionStorage` (`lh_crm_state_v1`). Si agregás campos nuevos al modelo en el futuro y no ves cambios en el navegador, tocá **Reiniciar demo** en la barra superior o limpiá `sessionStorage`.

2. **Los drawers viven en `Layout.astro` (y el de propiedades en `propiedades.astro`)**
   - `DrawerDetalleLead.astro` y `DrawerNuevoLead.astro` se abren desde cualquier página escuchando `crm:open-lead` y `crm:open-create-lead`.
   - `DrawerPropiedad.astro` vive solo en `src/pages/propiedades.astro`.
   - Los dropdowns (`SelectorCampo.astro`) dentro de esos `<dialog>` necesitan que no cambies `overflow: visible` / `z-index` en `.custom-select.is-open`, si no el menú desplegable queda cortado.

3. **Indicador deslizante de las pestañas (`selectores-deslizables.ts`)**
   - Funciona en cualquier grupo con `data-sliding-tabs="pill"` mirando la clase `.is-active` de los `<button>` **hijos directos**. Si metés los botones adentro de un `<div>` extra, la barrita naranja deja de moverse.

4. **Drag & Drop del Kanban (`tablero-pipeline.ts`)**
   - En desktop arrastrás las tarjetas con `draggable="true"` entre columnas `[data-stage]`. En celular arrastrar es incómodo, así que para cambiar de etapa ahí se toca la tarjeta y se cambia desde el selector del drawer.

5. **Imágenes subidas en la demo (`abm-propiedades.ts`)**
   - Las fotos nuevas que subís en `/propiedades` se pasan a base64 para que sobrevivan en `sessionStorage` al cambiar de página. Si subís muchas fotos pesadas juntas podés llenar el límite (~5 MB) de `sessionStorage`; con el backend conectado eso se resuelve subiendo archivos reales por `FormData`.

---

## Flujo rápido de cada pantalla

- **Hoy (`/`):** `BandejaHoy.astro` + `bandeja-hoy.ts` filtra del store los leads sin primer contacto, las visitas de la fecha de hoy (hora Argentina), los seguimientos vencidos y los cobros vencidos. Tocar una fila abre `DrawerDetalleLead`; tocar el check marca el contacto/visita como hecho y lo saca de la bandeja.
- **Pipeline (`/pipeline`):** `TableroPipeline.astro` + `tablero-pipeline.ts` lee `?tipo=captacion|venta|alquiler` de la URL, arma las columnas según la etapa y escucha tanto el drag & drop como el selector del drawer.
- **Propiedades (`/propiedades`):** `ListaPropiedades.astro` + `DrawerPropiedad.astro` + `abm-propiedades.ts` unifica en un solo lugar los datos que consume la web pública (`expensas`, `plazo`, `actualizacion`, `garantia`, amenities) y las fotos con portada.
- **Cobros (`/cobros`):** `GestionCobros.astro` + `gestion-cobros.ts` calcula pagados, faltantes y vencidos del mes, arma el mensaje de recordatorio por WhatsApp con el monto y pasa cada fila a "Pagados" al confirmar.
- **Dashboard (`/dashboard`):** `PanelDashboard.astro` + `AnaliticaWeb.astro` + `panel-dashboard.ts` lee `?periodo=7|30|90&vista=negocio|propiedades|web` y recalcula todo en vivo según los leads y propiedades del store. La pestaña *Sitio web* hoy usa datos de muestra en `src/data/analitica-web.ts`.
