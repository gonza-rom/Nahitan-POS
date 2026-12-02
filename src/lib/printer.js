// Comunicación con el agente de impresión que corre en la PC de la caja.
import { nombreItem } from './format';

export const AGENT_URL = process.env.NEXT_PUBLIC_PRINT_AGENT_URL || 'http://localhost:9123';

async function post(path, body) {
  let res;
  try {
    res = await fetch(AGENT_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No se pudo conectar con la impresora. ¿Está abierto el agente de impresión (npm run impresora)?');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error de impresión (${res.status})`);
  return data;
}

export async function impresoraOnline() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(AGENT_URL + '/health', { signal: ctrl.signal });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

const toPrintItems = (items) =>
  items.map((it) => ({ cantidad: it.cantidad, nombre: nombreItem(it), precio: it.precio, notas: it.notas }));

export function imprimirComanda(pedido, mesaNombre) {
  return post('/print/comanda', {
    numero: pedido.id,
    fecha: pedido.creado_at,
    tipo: mesaNombre,
    cliente: pedido.mozo ? `Mozo: ${pedido.mozo}` : undefined,
    notas: pedido.notas,
    items: toPrintItems(pedido.pedido_items),
  });
}

// Junta los mismos productos de varios pedidos de la mesa en una sola línea.
export function agruparItems(pedidos) {
  const map = new Map();
  for (const p of pedidos) {
    for (const it of p.pedido_items) {
      const key = `${it.producto_id}|${it.variante || ''}|${it.precio}`;
      const prev = map.get(key);
      if (prev) prev.cantidad += it.cantidad;
      else map.set(key, { ...it, notas: null });
    }
  }
  return [...map.values()];
}

export function imprimirRecibo({ numero, titulo, mesaNombre, pedidos, descuento, metodoPago, pagaCon }) {
  return post('/print/receipt', {
    numero,
    titulo,
    tipo: mesaNombre,
    items: toPrintItems(agruparItems(pedidos)),
    descuento: descuento || 0,
    metodoPago,
    pagaCon: pagaCon || undefined,
  });
}
