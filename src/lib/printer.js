// Comunicación con el agente de impresión que corre en la PC de la caja.
import { fmtPrecio, fmtFechaHora, nombreItem } from './format';

export const AGENT_URL = process.env.NEXT_PUBLIC_PRINT_AGENT_URL || 'http://localhost:9123';
export const AGENT_VERSION_MINIMA = 2;

async function post(path, body) {
  let res;
  try {
    res = await fetch(AGENT_URL + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No se pudo conectar con la impresora. Revisá que esté encendida y conectada a esta PC.');
  }
  if (res.status === 404) throw new Error('El programa de impresión de esta PC está desactualizado. Ejecutá de nuevo instalar.bat.');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error de impresión (${res.status})`);
  return data;
}

// { online, version } del agente local
export async function estadoImpresora() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(AGENT_URL + '/health', { signal: ctrl.signal });
    clearTimeout(t);
    const data = await res.json();
    return { online: res.ok, version: data.version || 1 };
  } catch {
    return { online: false, version: 0 };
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
      const key = `${it.producto_id || it.nombre}|${it.variante || ''}|${it.precio}`;
      const prev = map.get(key);
      if (prev) prev.cantidad += it.cantidad;
      else map.set(key, { ...it, notas: null });
    }
  }
  return [...map.values()];
}

export function imprimirRecibo({ numero, etiqueta, titulo, fecha, mesaNombre, pedidos, descuento, metodoPago, pagaCon }) {
  return post('/print/receipt', {
    numero,
    etiqueta,
    titulo,
    fecha,
    tipo: mesaNombre,
    items: toPrintItems(agruparItems(pedidos)),
    descuento: descuento || 0,
    metodoPago,
    pagaCon: pagaCon || undefined,
  });
}

export function imprimirDoc(ops) {
  return post('/print/doc', { ops });
}

// Ticket de cierre (o corte parcial) de caja a partir de resumen_turno / cerrar_caja.
export function imprimirCierre(r, { parcial = false } = {}) {
  const ops = [
    { t: 'header' },
    { t: 'sep' },
    { t: 'text', v: parcial ? 'CORTE PARCIAL DE CAJA' : 'CIERRE DE CAJA', align: 'center', bold: true, w: 1, h: 2 },
    { t: 'text', v: `Turno #${r.turno}`, align: 'center' },
    { t: 'sep' },
    { t: 'lr', l: 'Apertura', r: `${fmtFechaHora(r.abierto_at)}` },
    { t: 'lr', l: 'Abrió', r: r.abierto_por },
  ];
  if (!parcial && r.cerrado_at) {
    ops.push({ t: 'lr', l: 'Cierre', r: fmtFechaHora(r.cerrado_at) }, { t: 'lr', l: 'Cerró', r: r.cerrado_por || '' });
  } else {
    ops.push({ t: 'lr', l: 'Impreso', r: fmtFechaHora(new Date()) });
  }
  ops.push(
    { t: 'sep' },
    { t: 'text', v: 'VENTAS', bold: true },
    ...(r.por_metodo || []).map((m) => ({ t: 'lr', l: `${m.metodo} (${m.cantidad})`, r: fmtPrecio(m.total) })),
    { t: 'lr', l: `Total (${r.ventas_cantidad} ventas)`, r: fmtPrecio(r.ventas_total), bold: true },
  );
  if (r.descuentos) ops.push({ t: 'lr', l: 'Descuentos otorgados', r: fmtPrecio(r.descuentos) });
  if (r.anuladas) ops.push({ t: 'lr', l: 'Ventas anuladas', r: String(r.anuladas) });
  ops.push({ t: 'sep' }, { t: 'text', v: 'EFECTIVO', bold: true },
    { t: 'lr', l: 'Monto inicial', r: fmtPrecio(r.monto_inicial) },
    { t: 'lr', l: '+ Ventas en efectivo', r: fmtPrecio(r.efectivo_ventas) },
    { t: 'lr', l: '+ Ingresos', r: fmtPrecio(r.ingresos) },
    { t: 'lr', l: '- Egresos', r: fmtPrecio(r.egresos) },
    { t: 'lr', l: 'Efectivo esperado', r: fmtPrecio(r.efectivo_esperado), bold: true });
  if (r.efectivo_contado != null) {
    const d = r.diferencia;
    ops.push(
      { t: 'lr', l: 'Efectivo contado', r: fmtPrecio(r.efectivo_contado), bold: true },
      { t: 'lr', l: d === 0 ? 'Diferencia' : d > 0 ? 'SOBRANTE' : 'FALTANTE', r: fmtPrecio(Math.abs(d)), bold: true, h: 2 },
    );
  }
  if (r.movimientos?.length) {
    ops.push({ t: 'sep' }, { t: 'text', v: 'MOVIMIENTOS', bold: true });
    for (const m of r.movimientos) {
      ops.push({ t: 'lr', l: `${m.tipo === 'ingreso' ? '+' : '-'} ${m.motivo}`, r: fmtPrecio(m.monto) });
    }
  }
  if (r.notas) ops.push({ t: 'sep' }, { t: 'text', v: `Notas: ${r.notas}` });
  if (!parcial) ops.push({ t: 'feed', n: 2 }, { t: 'text', v: 'Firma: ______________________' });
  return imprimirDoc(ops);
}
