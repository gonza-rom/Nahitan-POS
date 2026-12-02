const TZ = 'America/Argentina/Buenos_Aires';

export function fmtPrecio(n) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0,
  }).format(n || 0);
}

// $12,9 mil / $1,2 M para ejes y números grandes
export function fmtCompacto(n) {
  return '$' + new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0);
}

export function fmtNumero(n) {
  return new Intl.NumberFormat('es-AR').format(n || 0);
}

export function fmtHora(d) {
  return new Date(d).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ });
}

export function fmtFecha(d, opts = {}) {
  return new Date(d).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TZ, ...opts });
}

export function fmtFechaHora(d) {
  return `${fmtFecha(d)} ${fmtHora(d)}`;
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

// ------------------------------------------------------------ Rangos de fechas (hora local)
const inicioDia = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const RANGOS = [
  { id: 'hoy', nombre: 'Hoy' },
  { id: 'ayer', nombre: 'Ayer' },
  { id: '7d', nombre: '7 días' },
  { id: '30d', nombre: '30 días' },
  { id: 'mes', nombre: 'Este mes' },
  { id: 'mes-pasado', nombre: 'Mes pasado' },
];

// Devuelve { desde, hasta } (hasta exclusivo) para un rango predefinido.
export function rango(id) {
  const hoy = inicioDia(new Date());
  switch (id) {
    case 'ayer': return { desde: sumarDias(hoy, -1), hasta: hoy };
    case '7d': return { desde: sumarDias(hoy, -6), hasta: sumarDias(hoy, 1) };
    case '30d': return { desde: sumarDias(hoy, -29), hasta: sumarDias(hoy, 1) };
    case 'mes': return { desde: new Date(hoy.getFullYear(), hoy.getMonth(), 1), hasta: sumarDias(hoy, 1) };
    case 'mes-pasado': return { desde: new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), hasta: new Date(hoy.getFullYear(), hoy.getMonth(), 1) };
    default: return { desde: hoy, hasta: sumarDias(hoy, 1) };
  }
}

// Rango personalizado desde inputs type="date" (yyyy-mm-dd), ambos inclusive.
export function rangoPersonalizado(desdeStr, hastaStr) {
  const [y1, m1, d1] = desdeStr.split('-').map(Number);
  const [y2, m2, d2] = hastaStr.split('-').map(Number);
  return { desde: new Date(y1, m1 - 1, d1), hasta: new Date(y2, m2 - 1, d2 + 1) };
}

// Período anterior de la misma duración (para comparar).
export function rangoAnterior({ desde, hasta }) {
  const dur = hasta - desde;
  return { desde: new Date(desde.getTime() - dur), hasta: new Date(desde) };
}

export const aInputFecha = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export function descargarCSV(nombre, filas) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // ";" como separador para que Excel en español lo abra en columnas.
  const csv = String.fromCharCode(0xfeff) + filas.map((f) => f.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}
