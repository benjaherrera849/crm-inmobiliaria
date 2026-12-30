# Contrato con la API y flujo de datos

## Qué archivo hace las llamadas y cómo es el flujo

Todas las llamadas HTTP salen de un solo archivo: **`src/utils/crm-api.ts`**. Ninguna vista ni componente hace `fetch` por su cuenta.

El flujo siempre pasa por el store:

```text
Vista (.astro + src/utils/*.ts)
  └── llama una acción en src/utils/crm-store.ts
        ├── 1. Actualiza el estado en memoria + sessionStorage y re-pinta la UI al instante
        └── 2. Llama a la función de src/utils/crm-api.ts (si PUBLIC_API_URL tiene valor)
```

Hoy `PUBLIC_API_URL` está vacía en `.env`, así que `crm-api.ts` no dispara nada a la red y todo corre sobre el seed + `sessionStorage`. Cuando tengas el backend andando, ponés la URL base en `.env` y ajustás los endpoints en `crm-api.ts` si hace falta cambiar alguna ruta o header (por ejemplo token de sesión).

> **Sobre carga inicial con API real:** en build estático `Layout.astro` inyecta el seed demo en `data-crm-seed`. En producción conviene llamar a `obtenerEstadoInicialApi()` al iniciar `crm-store.ts` (o pasar el CRM a SSR con cookie de sesión).

---

## Endpoints que espera `src/utils/crm-api.ts`

### 1. Carga inicial
- **`GET /api/crm/estado`** (`obtenerEstadoInicialApi`)
  Devuelve `{ agentes, propiedades, leads, rentCharges }`.

### 2. Leads, notas y WhatsApp
- **`POST /api/crm/leads`** (`crearLeadApi`) — crea lead manual (`NewLeadInput`).
- **`PATCH /api/crm/leads/{id}/etapa`** (`actualizarEtapaLeadApi`) — body `{ "stage": "..." }`.
- **`POST /api/crm/leads/{id}/notas`** (`agregarNotaLeadApi`) — body `{ "note": "..." }`.
- **`POST /api/crm/leads/{id}/actividades`** (`registrarActividadLeadApi`) — body `{ "type": "call" | "message" | "visit" }`.
- **`POST /api/crm/leads/{id}/whatsapp`** (`enviarMensajeWhatsAppApi`) — body `{ "text": "..." }`.
- **`POST /api/crm/leads/{id}/hecho`** (`marcarLeadHechoApi`) — body `{ "visit": boolean }`.

### 3. Propiedades e imágenes (ABM)
Modelo unificado `PropiedadCrm` (`src/types/propiedad.ts`), alineado con lo que lee la landing pública:
- **`POST /api/crm/propiedades`** (`crearPropiedadApi`) — crea ficha (`PropiedadCrmInput`).
- **`PATCH /api/crm/propiedades/{id}`** (`actualizarPropiedadApi`) — edición parcial (incluye prender/apagar `activa`).
- **`DELETE /api/crm/propiedades/{id}`** (`eliminarPropiedadApi`).
- **`POST /api/crm/propiedades/{id}/imagenes`** (`subirImagenesPropiedadApi`) — `multipart/form-data` con campo `imagenes`.
- **`PATCH /api/crm/propiedades/{id}/imagenes/{imgId}/portada`** (`marcarPortadaApi`).
- **`DELETE /api/crm/propiedades/{id}/imagenes/{imgId}`** (`eliminarImagenApi`).

> **Nota para conectar con la web pública (`inmobiliaria-frontend`):** la landing consume `GET` a `PUBLIC_CATALOG_URL` esperando propiedades activas (`activa: true`) mapeadas al formato público `Propiedad` (precio formateado en texto + `galeria` de URLs).

### 4. Cobros, variables de entorno y analítica web (GTM)

- **`POST /api/crm/cobros/{id}/pagar`** (`marcarCobroPagadoApi`).
- **`GET /api/crm/analitica/web?periodo=7|30|90`** (`obtenerAnaliticaWebApi`) — devuelve `WebAnalyticsSnapshot` (`src/types/crm.ts`).

#### Variables de entorno (`.env`)
- **`PUBLIC_WEB_URL`**: hoy apunta a `https://inmobiliaria-landing-dun.vercel.app`. Cuando pases al dominio final, cambiás solo esta variable (y recompilás) para actualizar todos los enlaces hacia la landing.
- **`PUBLIC_API_URL`**: URL base del backend del CRM (vacía = modo local en `sessionStorage`).
- **`PUBLIC_ANALYTICS_API_URL`**: opcional; si la ponés, `obtenerAnaliticaWebApi(period)` le pega directo a esa URL (`?periodo=7|30|90`) en vez de usar `PUBLIC_API_URL/api/crm/analitica/web`. Sirve para enchufar una función/worker que lea GA4 Data API sin esperar todo el backend del CRM.
- **`PUBLIC_GTM_ID`**: opcional; si querés medir también el CRM con Tag Manager.

#### Cómo viajan las métricas reales desde la landing
```text
Landing pública (GTM dataLayer)
  └── envía page_view + los 8 eventos propios a GA4
        └── Tu backend o endpoint de analítica agrega por período (7d / 30d / 90d)
              └── src/utils/crm-api.ts → obtenerAnaliticaWebApi(period)
                    └── src/utils/panel-dashboard.ts cachea por período y cambia el badge
                        de "Datos de muestra" a "GTM · En vivo" (si falla, sigue en demo)
```

Los 8 eventos que ya dispara la landing y que espera `trackedEvents` son: `view_property`, `search_properties`, `gallery_swipe`, `map_pin_click`, `map_expand_mobile`, `click_whatsapp`, `submit_property_inquiry` y `submit_valuation_form`.

Ejemplo mínimo de respuesta JSON (`WebAnalyticsSnapshot`) que espera el dashboard:
```json
{
  "period": 30,
  "source": "api",
  "totalSessions": 1420,
  "propertyViews": 890,
  "totalInquiries": 42,
  "whatsappClicks": 29,
  "formInquiries": 13,
  "valuationRequests": 9,
  "clickToInquiryRate": 4.7,
  "mobileShare": 74,
  "mapInteractions": { "pinClicks": 115, "mobileExpands": 64 },
  "funnel": [{ "label": "Visitas al sitio", "count": 1420, "rateFromPrevious": null }],
  "properties": [
    {
      "property": { "id": "p1" },
      "views": 180,
      "whatsappClicks": 9,
      "formInquiries": 4,
      "totalInquiries": 13,
      "conversionRate": 7.2,
      "lowConversionAlert": false
    }
  ],
  "demand": { "operations": [], "types": [], "rooms": [], "filters": [] },
  "trackedEvents": [{ "event": "view_property", "label": "Fichas abiertas", "count": 890 }]
}
```
*(Si `property` viene solo con `{ "id": "p1" }`, `panel-dashboard.ts` completa título, barrio y precio desde las propiedades cargadas en el CRM.)*
