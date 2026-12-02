export function fmtPrecio(n) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n || 0);
}

export function fmtHora(d) {
  return new Date(d).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

export function minutosDesde(d) {
  return Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000));
}

export function nombreItem(it) {
  return it.variante ? `${it.nombre} ${it.variante}` : it.nombre;
}

// Ignora mayúsculas y acentos al buscar.
export function normalizar(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
