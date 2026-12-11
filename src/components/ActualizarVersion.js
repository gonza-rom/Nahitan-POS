'use client';
import { useEffect } from 'react';

const ACTUAL = process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;

// Las pantallas de caja quedan abiertas todo el día: si se publicó una versión nueva,
// recarga sola apenas no haya ninguna ventana (modal) abierta.
export default function ActualizarVersion() {
  useEffect(() => {
    if (!ACTUAL) return;
    let pendiente = false;
    const revisar = async () => {
      if (!pendiente) {
        try {
          const r = await fetch('/api/version', { cache: 'no-store' });
          const { version } = await r.json();
          pendiente = !!version && version !== ACTUAL;
        } catch { /* sin conexión: se reintenta */ }
      }
      // En /mozo no: se perdería el pedido que se está armando.
      if (pendiente && !location.pathname.startsWith('/mozo') && !document.querySelector('[role="dialog"]')) location.reload();
    };
    const i = setInterval(revisar, 60000);
    const alVolver = () => document.visibilityState === 'visible' && revisar();
    document.addEventListener('visibilitychange', alVolver);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', alVolver); };
  }, []);
  return null;
}
