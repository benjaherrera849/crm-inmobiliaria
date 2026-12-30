# Lucas Herrera Negocios Inmobiliarios — CRM

CRM interno de **Lucas Herrera Negocios Inmobiliarios** (Olavarría, Buenos Aires), reescrito desde `crm-demo` en **Astro 5 Vanilla** con la misma estética, paleta y estructura de carpetas que la landing pública (`inmobiliaria-frontend`).

## Decisiones técnicas

- **Astro 5 estático + vanilla puro**: sin React, Tailwind, Radix ni librerías externas de UI. Drawers y modales usan `<dialog>` nativo, los avisos usan `popover="manual"` y el Kanban usa Drag & Drop HTML5 nativo.
- **Aplicación privada**: sin sitemap, JSON-LD ni etiquetas SEO; todas las rutas llevan `noindex, nofollow`.
- **Estado entre vistas**: las 5 pantallas (`/`, `/pipeline`, `/propiedades`, `/cobros`, `/dashboard`) comparten estado en `sessionStorage` vía `src/utils/crm-store.ts`.

## Inicio rápido

```bash
npm install
cp .env.example .env
npm run dev
```

Comandos:
- `npm run dev` — servidor local.
- `npm run check` — chequeo de tipos (`astro check`).
- `npm run build` — build estático en `dist/` listo para Cloudflare Workers (`wrangler.jsonc`).

## Documentación

- [docs/arquitectura-y-flujos.md](docs/arquitectura-y-flujos.md) — qué se puede romper y cómo funciona cada flujo, explicado corto.
- [docs/contrato-api.md](docs/contrato-api.md) — qué archivo hace las llamadas a la API, cómo viajan los datos y qué endpoints espera el CRM.
- [.agents/README.md](.agents/README.md) — mapa técnico rápido de `data-*`, eventos y archivos para agentes.
