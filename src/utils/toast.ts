import type { ToastMensaje } from '../types/ui';

// Dispara un aviso flotante global escuchado por Toast.astro en el Top Layer.
export function notifyToast(datos: ToastMensaje) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ToastMensaje>('app:toast', { detail: datos }));
}
