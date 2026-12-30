/**
 * Controlador de /propiedades (ListaPropiedades.astro + DrawerPropiedad.astro):
 * filtrado, switch de publicación en web, creación/edición validada, subida drag & drop de fotos
 * con portada, y modal nativo de confirmación de borrado.
 */
import { CRM_BRAND } from '../data/sitio';
import type { MonedaPropiedad, PropiedadCrm, PropiedadCrmInput, TipoPropiedadCrm } from '../types/propiedad';
import { escapeHtml, formatPrecioPropiedad } from './crm-reglas';
import {
  actualizarPropiedad,
  agregarImagenesPropiedad,
  crearPropiedad,
  eliminarImagenPropiedad,
  eliminarPropiedad,
  getCrmState,
  marcarPortadaPropiedad,
  subscribeCrm,
} from './crm-store';
import { sincronizarSelectorCampo } from './selectores-campo';
import { notifyToast } from './toast';

const PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
const EXT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
const PENCIL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg>';
const TRASH_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>';
const STAR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';

export function initAbmPropiedades() {
  const view = document.querySelector<HTMLElement>('[data-propiedades-view]');
  const drawer = document.querySelector<HTMLDialogElement>('[data-prop-drawer]');
  const form = drawer?.querySelector<HTMLFormElement>('[data-prop-form]');
  const deleteDialog = document.querySelector<HTMLDialogElement>('[data-delete-dialog]');
  if (!view || !drawer || !form || !deleteDialog) return;

  let busqueda = '';
  let filtroOp: 'todas' | 'venta' | 'alquiler' = 'todas';
  let filtroEstado: 'todos' | 'activa' | 'inactiva' = 'todos';
  let editandoId: string | null = null;
  let eliminarId: string | null = null;

  const countsEl = view.querySelector<HTMLElement>('[data-prop-counts]');
  const searchInput = view.querySelector<HTMLInputElement>('[data-prop-search]');
  const opBtns = Array.from(view.querySelectorAll<HTMLButtonElement>('[data-prop-op]'));
  const statusBtns = Array.from(view.querySelectorAll<HTMLButtonElement>('[data-prop-status]'));
  const listEl = view.querySelector<HTMLElement>('[data-prop-list]');
  const emptyEl = view.querySelector<HTMLElement>('[data-prop-empty]');

  const drawerTitle = drawer.querySelector<HTMLElement>('[data-prop-drawer-title]');
  const drawerSub = drawer.querySelector<HTMLElement>('[data-prop-drawer-sub]');
  const submitBtn = drawer.querySelector<HTMLButtonElement>('[data-prop-submit]');
  const tipoSelect = form.querySelector<HTMLSelectElement>('[data-prop-tipo-select]');
  const monedaVentaSelect = form.querySelector<HTMLSelectElement>('[data-moneda-venta-select]');
  const monedaAlqSelect = form.querySelector<HTMLSelectElement>('[data-moneda-alquiler-select]');
  const chkVenta = form.querySelector<HTMLInputElement>('[data-toggle-venta]');
  const chkAlquiler = form.querySelector<HTMLInputElement>('[data-toggle-alquiler]');
  const ventaFields = form.querySelector<HTMLElement>('[data-venta-fields]');
  const alquilerFields = form.querySelector<HTMLElement>('[data-alquiler-fields]');
  const rentalExtra = form.querySelector<HTMLElement>('[data-rental-extra]');

  const imagesSection = drawer.querySelector<HTMLElement>('[data-images-section]');
  const dropzone = drawer.querySelector<HTMLElement>('[data-dropzone]');
  const fileInput = drawer.querySelector<HTMLInputElement>('[data-file-input]');
  const imagesGrid = drawer.querySelector<HTMLElement>('[data-images-grid]');

  function sincronizarVisibilidadOperacion() {
    const venta = Boolean(chkVenta?.checked);
    const alquiler = Boolean(chkAlquiler?.checked);
    ventaFields?.classList.toggle('is-hidden', !venta);
    alquilerFields?.classList.toggle('is-hidden', !alquiler);
    rentalExtra?.classList.toggle('is-hidden', !alquiler);
  }

  function limpiarErrores() {
    form!.querySelectorAll<HTMLElement>('[data-err]').forEach((el) => {
      el.textContent = '';
      el.classList.add('is-hidden');
    });
  }

  function mostrarError(campo: string, mensaje: string) {
    const el = form!.querySelector<HTMLElement>(`[data-err="${campo}"]`);
    if (el) {
      el.textContent = mensaje;
      el.classList.remove('is-hidden');
    }
  }

  function renderImagenes() {
    if (!imagesSection || !imagesGrid) return;
    if (!editandoId) {
      imagesSection.classList.add('is-hidden');
      imagesGrid.innerHTML = '';
      return;
    }

    const { propiedades } = getCrmState();
    const prop = propiedades.find((p) => p.id === editandoId);
    if (!prop) {
      imagesSection.classList.add('is-hidden');
      return;
    }

    imagesSection.classList.remove('is-hidden');
    imagesGrid.innerHTML = '';

    prop.imagenes.forEach((img) => {
      const li = document.createElement('li');
      li.className = 'img-card';
      li.innerHTML = `
        <div class="img-preview">
          <img src="${escapeHtml(img.url)}" alt="Foto de la propiedad" loading="lazy" />
        </div>
        ${img.esPrincipal ? '<span class="img-cover-tag">Portada</span>' : ''}
        <div class="img-actions">
          <button type="button" class="btn btn-outline btn-sm" data-img-cover ${img.esPrincipal ? 'disabled' : ''}>
            ${STAR_SVG}
            <span>Portada</span>
          </button>
          <button type="button" class="btn-icon btn-danger-icon" data-img-delete aria-label="Eliminar imagen">
            ${TRASH_SVG}
          </button>
        </div>
      `;

      li.querySelector('[data-img-cover]')?.addEventListener('click', () => {
        marcarPortadaPropiedad(prop.id, img.id);
        notifyToast({ title: 'Portada actualizada' });
      });

      li.querySelector('[data-img-delete]')?.addEventListener('click', () => {
        eliminarImagenPropiedad(prop.id, img.id);
        notifyToast({ title: 'Imagen eliminada' });
      });

      imagesGrid.appendChild(li);
    });
  }

  function abrirDrawer(prop?: PropiedadCrm) {
    limpiarErrores();
    form!.reset();
    editandoId = prop?.id ?? null;

    if (drawerTitle) drawerTitle.textContent = prop ? 'Editar propiedad' : 'Nueva propiedad';
    if (drawerSub) {
      drawerSub.textContent = prop
        ? 'Modificá la ficha o gestioná sus imágenes. Los cambios activos se sincronizan con la web pública.'
        : 'Cargá los datos de la propiedad en Olavarría. Después de crearla podrás subir las imágenes.';
    }
    if (submitBtn) submitBtn.textContent = prop ? 'Guardar cambios' : 'Crear propiedad';

    const setVal = (name: string, val: string) => {
      const el = form!.elements.namedItem(name) as
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
        | null;
      if (el) el.value = val;
    };

    const setChk = (name: string, val: boolean) => {
      const el = form!.elements.namedItem(name) as HTMLInputElement | null;
      if (el) el.checked = val;
    };

    setVal('titulo', prop?.titulo ?? '');
    setVal('tipo', prop?.tipo ?? 'Casa');
    setVal('direccion', prop?.direccion ?? '');
    setVal('barrio', prop?.barrio ?? '');
    setVal('descripcion', prop?.descripcion ?? '');
    setChk('enVenta', prop ? prop.enVenta : true);
    setVal('monedaVenta', prop?.monedaVenta ?? 'USD');
    setVal('precioVenta', prop?.precioVenta != null ? String(prop.precioVenta) : '');
    setChk('enAlquiler', prop ? prop.enAlquiler : false);
    setVal('monedaAlquiler', prop?.monedaAlquiler ?? 'ARS');
    setVal('precioAlquiler', prop?.precioAlquiler != null ? String(prop.precioAlquiler) : '');
    setVal('expensas', prop?.expensas ?? '');
    setVal('plazo', prop?.plazo ?? '');
    setVal('actualizacion', prop?.actualizacion ?? '');
    setVal('garantia', prop?.garantia ?? '');
    setVal('metros', prop ? String(prop.metros) : '');
    setVal('ambientes', prop ? String(prop.ambientes) : '0');
    setVal('habitaciones', prop ? String(prop.habitaciones) : '0');
    setVal('banos', prop ? String(prop.banos) : '0');
    setChk('patio', Boolean(prop?.patio));
    setChk('cochera', Boolean(prop?.cochera));
    setChk('aptoMascotas', Boolean(prop?.aptoMascotas));
    setChk('parrilla', Boolean(prop?.parrilla));
    setChk('aptoCredito', Boolean(prop?.aptoCredito));
    setChk('destacada', Boolean(prop?.destacada));
    setChk('activa', prop ? prop.activa : true);

    sincronizarSelectorCampo(tipoSelect);
    sincronizarSelectorCampo(monedaVentaSelect);
    sincronizarSelectorCampo(monedaAlqSelect);
    sincronizarVisibilidadOperacion();
    renderImagenes();

    if (!drawer!.open) drawer!.showModal();
  }

  function renderLista() {
    const { propiedades } = getCrmState();
    const publicadas = propiedades.filter((p) => p.activa).length;
    if (countsEl) {
      countsEl.textContent = `${propiedades.length} cargadas · ${publicadas} publicadas en la web pública`;
    }

    opBtns.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.propOp === filtroOp));
    statusBtns.forEach((btn) =>
      btn.classList.toggle('is-active', btn.dataset.propStatus === filtroEstado),
    );

    const q = busqueda.trim().toLowerCase();
    const filtradas = propiedades.filter((p) => {
      if (
        q &&
        !p.titulo.toLowerCase().includes(q) &&
        !p.barrio.toLowerCase().includes(q) &&
        !p.direccion.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filtroOp === 'venta' && !p.enVenta) return false;
      if (filtroOp === 'alquiler' && !p.enAlquiler) return false;
      if (filtroEstado === 'activa' && !p.activa) return false;
      if (filtroEstado === 'inactiva' && p.activa) return false;
      return true;
    });

    emptyEl?.classList.toggle('is-hidden', filtradas.length > 0);
    if (!listEl) return;
    listEl.classList.toggle('is-hidden', filtradas.length === 0);
    listEl.innerHTML = '';

    filtradas.forEach((p) => {
      const portada = (p.imagenes.find((i) => i.esPrincipal) ?? p.imagenes[0])?.url;
      const precios: string[] = [];
      if (p.enVenta) precios.push(formatPrecioPropiedad(p.precioVenta, p.monedaVenta));
      if (p.enAlquiler) {
        precios.push(`${formatPrecioPropiedad(p.precioAlquiler, p.monedaAlquiler)} / mes`);
      }

      const li = document.createElement('li');
      li.className = 'card prop-row';
      li.innerHTML = `
        <div class="prop-thumb">
          ${portada ? `<img src="${escapeHtml(portada)}" alt="${escapeHtml(p.titulo)}" loading="lazy" />` : '<span>Sin foto</span>'}
        </div>
        <div class="prop-body">
          <div class="prop-title-row">
            <h2 class="truncate">${escapeHtml(p.titulo)}</h2>
            <span class="badge badge-neutral">${escapeHtml(p.tipo)}</span>
            ${p.enVenta ? '<span class="badge badge-neutral">Venta</span>' : ''}
            ${p.enAlquiler ? '<span class="badge badge-neutral">Alquiler</span>' : ''}
            <span class="badge ${p.activa ? 'badge-brand' : 'badge-neutral'}">${p.activa ? 'Publicada' : 'Borrador'}</span>
          </div>
          <p class="prop-loc">${PIN_SVG}<span class="truncate">${escapeHtml(p.direccion)} · ${escapeHtml(p.barrio)}, ${escapeHtml(p.ciudad)}</span></p>
          <p class="prop-price tabular-nums">${escapeHtml(precios.join(' · ') || 'Consultar')}</p>
          <p class="prop-specs tabular-nums">${p.metros} m² · ${p.ambientes} amb. · ${p.habitaciones} dorm. · ${p.banos} baños · ${p.imagenes.length} ${p.imagenes.length === 1 ? 'foto' : 'fotos'}</p>
        </div>
        <div class="prop-controls">
          <div class="switch-wrap">
            <button
              type="button"
              role="switch"
              aria-checked="${p.activa}"
              aria-label="Publicar o pausar en la web"
              class="prop-switch"
              data-prop-switch
            ></button>
            <span class="switch-label">${p.activa ? 'Publicada' : 'Borrador'}</span>
          </div>
          <div class="row-btns">
            <a
              href="${escapeHtml(`${CRM_BRAND.webPublicUrl}/propiedad/${p.id}`)}"
              target="_blank"
              rel="noreferrer noopener"
              class="btn-icon"
              aria-label="Ver en web pública"
              title="Ver en web pública"
            >${EXT_SVG}</a>
            <button type="button" class="btn-icon" data-prop-edit aria-label="Editar propiedad" title="Editar">${PENCIL_SVG}</button>
            <button type="button" class="btn-icon btn-danger-icon" data-prop-delete aria-label="Eliminar propiedad" title="Eliminar">${TRASH_SVG}</button>
          </div>
        </div>
      `;

      li.querySelector('[data-prop-switch]')?.addEventListener('click', () => {
        const nueva = !p.activa;
        actualizarPropiedad(p.id, { activa: nueva });
        notifyToast({
          title: nueva ? 'Publicada en la web de Lucas Herrera' : 'Retirada de la web pública',
        });
      });

      li.querySelector('[data-prop-edit]')?.addEventListener('click', () => abrirDrawer(p));
      li.querySelector('[data-prop-delete]')?.addEventListener('click', () => {
        eliminarId = p.id;
        const desc = deleteDialog!.querySelector('[data-delete-desc]');
        if (desc) {
          desc.textContent = `Se eliminará «${p.titulo}» del CRM y dejará de mostrarse en la web pública.`;
        }
        if (!deleteDialog!.open) deleteDialog!.showModal();
      });

      listEl.appendChild(li);
    });
  }

  async function manejarArchivos(files: FileList | null) {
    if (!editandoId || !files || files.length === 0) return;
    const validos = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (validos.length === 0) {
      notifyToast({ type: 'error', title: 'Seleccioná archivos de imagen.' });
      return;
    }
    await agregarImagenesPropiedad(editandoId, validos);
    if (fileInput) fileInput.value = '';
    notifyToast({
      title: validos.length === 1 ? 'Imagen cargada' : `${validos.length} imágenes cargadas`,
    });
  }

  view.querySelector('[data-open-new-prop]')?.addEventListener('click', () => abrirDrawer());
  searchInput?.addEventListener('input', () => {
    busqueda = searchInput.value;
    renderLista();
  });

  opBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filtroOp = (btn.dataset.propOp as typeof filtroOp) || 'todas';
      renderLista();
    });
  });

  statusBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filtroEstado = (btn.dataset.propStatus as typeof filtroEstado) || 'todos';
      renderLista();
    });
  });

  view.querySelector('[data-prop-clear]')?.addEventListener('click', () => {
    busqueda = '';
    filtroOp = 'todas';
    filtroEstado = 'todos';
    if (searchInput) searchInput.value = '';
    renderLista();
  });

  chkVenta?.addEventListener('change', sincronizarVisibilidadOperacion);
  chkAlquiler?.addEventListener('change', sincronizarVisibilidadOperacion);

  const cerrarDrawer = () => drawer.close();
  drawer.querySelector('[data-prop-drawer-close]')?.addEventListener('click', cerrarDrawer);
  drawer.querySelector('[data-prop-drawer-cancel]')?.addEventListener('click', cerrarDrawer);
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer) cerrarDrawer();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    limpiarErrores();

    const d = new FormData(form);
    const titulo = String(d.get('titulo') || '').trim();
    const direccion = String(d.get('direccion') || '').trim();
    const barrio = String(d.get('barrio') || '').trim();
    const descripcion = String(d.get('descripcion') || '').trim();
    const enVenta = d.get('enVenta') !== null;
    const enAlquiler = d.get('enAlquiler') !== null;

    let valido = true;
    const marcar = (campo: string, msg: string) => {
      mostrarError(campo, msg);
      valido = false;
    };

    if (!titulo) marcar('titulo', 'El título es obligatorio.');
    if (!direccion) marcar('direccion', 'La dirección es obligatoria.');
    if (!barrio) marcar('barrio', 'El barrio es obligatorio.');
    if (!descripcion) marcar('descripcion', 'La descripción es obligatoria.');
    if (!enVenta && !enAlquiler) marcar('operacion', 'Marcá al menos venta o alquiler.');

    const pvRaw = String(d.get('precioVenta') || '').trim();
    const pvNum = Number(pvRaw);
    if (enVenta && (!pvRaw || !Number.isFinite(pvNum) || pvNum < 0)) {
      marcar('precioVenta', 'Precio inválido.');
    }

    const paRaw = String(d.get('precioAlquiler') || '').trim();
    const paNum = Number(paRaw);
    if (enAlquiler && (!paRaw || !Number.isFinite(paNum) || paNum < 0)) {
      marcar('precioAlquiler', 'Precio inválido.');
    }

    const numCampo = (name: string) => {
      const raw = String(d.get(name) || '').trim();
      const n = Number(raw);
      if (raw === '' || !Number.isFinite(n) || n < 0) marcar(name, 'Inválido.');
      return n;
    };

    const metros = numCampo('metros');
    const ambientes = numCampo('ambientes');
    const habitaciones = numCampo('habitaciones');
    const banos = numCampo('banos');

    if (!valido) return;

    const { propiedades } = getCrmState();
    const existente = editandoId ? propiedades.find((p) => p.id === editandoId) : undefined;

    const payload: PropiedadCrmInput = {
      titulo,
      tipo: String(d.get('tipo') || 'Casa') as TipoPropiedadCrm,
      direccion,
      barrio,
      ciudad: existente?.ciudad || 'Olavarría',
      descripcion,
      enVenta,
      precioVenta: enVenta ? pvNum : null,
      monedaVenta: enVenta ? (String(d.get('monedaVenta') || 'USD') as MonedaPropiedad) : null,
      enAlquiler,
      precioAlquiler: enAlquiler ? paNum : null,
      monedaAlquiler: enAlquiler
        ? (String(d.get('monedaAlquiler') || 'ARS') as MonedaPropiedad)
        : null,
      expensas: enAlquiler ? String(d.get('expensas') || '').trim() || undefined : undefined,
      plazo: enAlquiler ? String(d.get('plazo') || '').trim() || undefined : undefined,
      actualizacion: enAlquiler
        ? String(d.get('actualizacion') || '').trim() || undefined
        : undefined,
      garantia: enAlquiler ? String(d.get('garantia') || '').trim() || undefined : undefined,
      metros,
      ambientes,
      habitaciones,
      banos,
      patio: d.get('patio') !== null,
      cochera: d.get('cochera') !== null,
      aptoMascotas: d.get('aptoMascotas') !== null,
      parrilla: d.get('parrilla') !== null,
      aptoCredito: d.get('aptoCredito') !== null,
      activa: d.get('activa') !== null,
      destacada: d.get('destacada') !== null,
      adChannels: existente?.adChannels ?? [],
    };

    if (editandoId) {
      actualizarPropiedad(editandoId, payload);
      notifyToast({
        title: 'Propiedad actualizada',
        description: payload.activa
          ? 'Los cambios se publicaron en la web de Lucas Herrera.'
          : 'Guardada como borrador (no visible en la web).',
      });
      drawer.close();
    } else {
      const nueva = crearPropiedad(payload);
      editandoId = nueva.id;
      if (drawerTitle) drawerTitle.textContent = 'Editar propiedad';
      if (submitBtn) submitBtn.textContent = 'Guardar cambios';
      renderImagenes();
      notifyToast({
        title: 'Propiedad creada',
        description: 'Ya podés subir las fotos de portada y galería.',
      });
    }
  });

  drawer.querySelector('[data-pick-files]')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', () => void manejarArchivos(fileInput.files));

  dropzone?.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone?.addEventListener('drop', (event) => {
    event.preventDefault();
    dropzone.classList.remove('is-dragover');
    void manejarArchivos(event.dataTransfer?.files ?? null);
  });

  deleteDialog.querySelector('[data-delete-cancel]')?.addEventListener('click', () => {
    eliminarId = null;
    deleteDialog.close();
  });
  deleteDialog.querySelector('[data-delete-confirm]')?.addEventListener('click', () => {
    if (eliminarId) {
      eliminarPropiedad(eliminarId);
      eliminarId = null;
      notifyToast({ title: 'Propiedad eliminada del catálogo' });
    }
    deleteDialog.close();
  });
  deleteDialog.addEventListener('click', (event) => {
    if (event.target === deleteDialog) deleteDialog.close();
  });

  subscribeCrm(() => {
    renderLista();
    if (drawer.open) renderImagenes();
  });

  renderLista();
}
