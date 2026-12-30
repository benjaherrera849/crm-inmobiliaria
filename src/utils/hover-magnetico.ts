/**
 * Efecto magnético con interpolación lineal (LERP) y seguimiento de luz (--hx/--hy)
 * para elementos con clase `.advanced-hover`.
 *
 * Solo corre en punteros finos (mouse/trackpad) y respeta `prefers-reduced-motion: reduce`.
 * Soporta `data-magnetic="subtle"` para botones cercanos entre sí sin colisionar, y permite
 * revincular filas creadas dinámicamente mediante `vincularHoverMagnetico(raiz)`.
 */

interface CajaReposo {
  baseLeft: number;
  baseTop: number;
  width: number;
  height: number;
}

interface EstadoMagnetico {
  el: HTMLElement;
  maxOffsetX: number;
  maxOffsetY: number;
  pullFactor: number;
  targetX: number;
  targetY: number;
  currentX: number;
  currentY: number;
  rafId: number | null;
  caja: CajaReposo | null;
}

const DEFAULT_MAX_OFFSET_X = 8;
const DEFAULT_MAX_OFFSET_Y = 5;
const DEFAULT_PULL_FACTOR = 0.28;

// Recorrido reducido para acciones en fila (ej. Cobros con 8px de separación entre botones)
const SUBTLE_MAX_OFFSET_X = 3.5;
const SUBTLE_MAX_OFFSET_Y = 2;
const SUBTLE_PULL_FACTOR = 0.16;

const LERP_FACTOR = 0.16;
const REST_EPSILON = 0.05;

const estadosActivos = new Set<EstadoMagnetico>();
let listenersGlobalesRegistrados = false;

const lerp = (actual: number, objetivo: number, factor: number) =>
  actual + (objetivo - actual) * factor;

const clamp = (valor: number, min: number, max: number) => Math.max(min, Math.min(max, valor));

function aplicarVariables(estado: EstadoMagnetico) {
  const { el, currentX, currentY } = estado;
  el.style.setProperty('--mx', `${currentX.toFixed(2)}px`);
  el.style.setProperty('--my', `${currentY.toFixed(2)}px`);
}

function capturarCajaReposo(estado: EstadoMagnetico): CajaReposo {
  if (estado.caja) return estado.caja;
  const r = estado.el.getBoundingClientRect();
  // Restamos currentX/Y para guardar el centro real sin desplazamiento acumulado del LERP
  estado.caja = {
    baseLeft: r.left - estado.currentX,
    baseTop: r.top - estado.currentY,
    width: r.width,
    height: r.height,
  };
  return estado.caja;
}

function actualizarFocoCursor(estado: EstadoMagnetico, event: PointerEvent, caja: CajaReposo) {
  const relX = clamp(event.clientX - (caja.baseLeft + estado.currentX), 0, caja.width);
  const relY = clamp(event.clientY - (caja.baseTop + estado.currentY), 0, caja.height);
  estado.el.style.setProperty('--hx', `${relX.toFixed(1)}px`);
  estado.el.style.setProperty('--hy', `${relY.toFixed(1)}px`);
}

function arrancarLoop(estado: EstadoMagnetico) {
  if (estado.rafId !== null) return;

  const tick = () => {
    estado.currentX = lerp(estado.currentX, estado.targetX, LERP_FACTOR);
    estado.currentY = lerp(estado.currentY, estado.targetY, LERP_FACTOR);

    const cercaDelObjetivo =
      Math.abs(estado.targetX - estado.currentX) < REST_EPSILON &&
      Math.abs(estado.targetY - estado.currentY) < REST_EPSILON;

    if (cercaDelObjetivo) {
      estado.currentX = estado.targetX;
      estado.currentY = estado.targetY;
      aplicarVariables(estado);
      estado.rafId = null;
      return;
    }

    aplicarVariables(estado);
    estado.rafId = window.requestAnimationFrame(tick);
  };

  estado.rafId = window.requestAnimationFrame(tick);
}

function registrarListenersGlobales() {
  if (listenersGlobalesRegistrados) return;
  listenersGlobalesRegistrados = true;

  const invalidarCajas = () => {
    for (const estado of estadosActivos) {
      // Limpiamos referencias de filas desmontadas al re-renderizar listas o cambiar tabs
      if (!estado.el.isConnected) {
        if (estado.rafId !== null) window.cancelAnimationFrame(estado.rafId);
        estadosActivos.delete(estado);
        continue;
      }
      estado.caja = null;
    }
  };

  window.addEventListener('scroll', invalidarCajas, { passive: true });
  window.addEventListener('resize', invalidarCajas, { passive: true });
}

export function vincularHoverMagnetico(raiz: ParentNode = document) {
  if (typeof window === 'undefined') return;

  const tienePunteroFino = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const prefiereMenosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!tienePunteroFino || prefiereMenosMovimiento) return;

  for (const estado of estadosActivos) {
    if (!estado.el.isConnected) {
      if (estado.rafId !== null) window.cancelAnimationFrame(estado.rafId);
      estadosActivos.delete(estado);
    }
  }

  let agregoNuevo = false;

  raiz.querySelectorAll<HTMLElement>('.advanced-hover').forEach((el) => {
    if (el.dataset.magneticBound === 'true') return;
    el.dataset.magneticBound = 'true';

    const sutil = el.dataset.magnetic === 'subtle';
    const estado: EstadoMagnetico = {
      el,
      maxOffsetX: sutil ? SUBTLE_MAX_OFFSET_X : DEFAULT_MAX_OFFSET_X,
      maxOffsetY: sutil ? SUBTLE_MAX_OFFSET_Y : DEFAULT_MAX_OFFSET_Y,
      pullFactor: sutil ? SUBTLE_PULL_FACTOR : DEFAULT_PULL_FACTOR,
      targetX: 0,
      targetY: 0,
      currentX: 0,
      currentY: 0,
      rafId: null,
      caja: null,
    };

    estadosActivos.add(estado);
    agregoNuevo = true;

    el.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return;
      estado.caja = null;
      const caja = capturarCajaReposo(estado);
      actualizarFocoCursor(estado, event, caja);
    });

    el.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse') return;
      const caja = capturarCajaReposo(estado);
      const centerX = caja.baseLeft + caja.width / 2;
      const centerY = caja.baseTop + caja.height / 2;

      estado.targetX = clamp(
        (event.clientX - centerX) * estado.pullFactor,
        -estado.maxOffsetX,
        estado.maxOffsetX,
      );
      estado.targetY = clamp(
        (event.clientY - centerY) * estado.pullFactor,
        -estado.maxOffsetY,
        estado.maxOffsetY,
      );

      actualizarFocoCursor(estado, event, caja);
      arrancarLoop(estado);
    });

    const resetear = () => {
      estado.targetX = 0;
      estado.targetY = 0;
      estado.caja = null;
      arrancarLoop(estado);
    };

    el.addEventListener('pointerleave', resetear);
    el.addEventListener('pointercancel', resetear);
  });

  if (agregoNuevo) {
    registrarListenersGlobales();
  }
}

export function initHoverMagnetico() {
  vincularHoverMagnetico(document);
}
