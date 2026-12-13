// Comunicación con el agente de impresión que corre en la PC de la caja.
import { fmtPrecio, fmtFechaHora, nombreItem } from './format';
import { supabase } from './supabase';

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

// "Pan, medallón 120gr (uno con roquefort, otro con dambo), mayo. Con papas" -> una línea por cosa.
// Corta en comas, punto y coma, puntos y saltos de línea, sin cortar lo que está entre paréntesis.
export function partesDescripcion(txt) {
  const partes = [];
  let actual = '';
  let nivel = 0;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (ch === '(') nivel++;
    if (ch === ')') nivel = Math.max(0, nivel - 1);
    const corta = nivel === 0 && (ch === ',' || ch === ';' || ch === '\n' || (ch === '.' && !/\d/.test(txt[i + 1] || '')));
    if (corta) { partes.push(actual); actual = ''; } else actual += ch;
  }
  partes.push(actual);
  return partes.map((p) => p.trim()).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1));
}

// Comanda para la cocina: cada ítem con lo que lleva (ingredientes y descripción del menú).
// Se arma como documento genérico (/print/doc) para no depender de la versión del agente.
export async function imprimirComanda(pedido, mesaNombre) {
  // Si el pedido llegó sin los datos del producto, se buscan para no imprimir la comanda incompleta.
  const faltan = [...new Set(pedido.pedido_items.filter((it) => it.producto_id && !it.productos).map((it) => it.producto_id))];
  if (faltan.length) {
    const { data } = await supabase.from('productos').select('id, descripcion, ingredientes').in('id', faltan);
    const porId = Object.fromEntries((data || []).map((p) => [p.id, p]));
    pedido = { ...pedido, pedido_items: pedido.pedido_items.map((it) => (it.productos ? it : { ...it, productos: porId[it.producto_id] })) };
  }
  const ops = [
    { t: 'text', v: (mesaNombre || '').toUpperCase(), align: 'center', bold: true, w: 2, h: 2 },
    { t: 'text', v: `Pedido #${pedido.id}  ${fmtFechaHora(pedido.creado_at || Date.now())}`, align: 'center', bold: true },
  ];
  if (pedido.cliente) ops.push({ t: 'text', v: pedido.cliente, align: 'center', bold: true, w: 2, h: 2 });
  if (pedido.mozo) ops.push({ t: 'text', v: `Mozo: ${pedido.mozo}`, align: 'center' });
  ops.push({ t: 'sep', ch: '=' });
  for (const it of pedido.pedido_items) {
    ops.push({ t: 'text', v: `${it.cantidad} ${nombreItem(it)}`, bold: true, w: 2, h: 2 });
    if (it.notas) ops.push({ t: 'text', v: `  >> ${it.notas}`, bold: true, h: 2 });
    const prod = it.productos;
    for (const ing of prod?.ingredientes || []) ops.push({ t: 'text', v: `  - ${ing}` });
    for (const parte of prod?.descripcion ? partesDescripcion(prod.descripcion) : []) ops.push({ t: 'text', v: `  - ${parte}` });
    ops.push({ t: 'feed', n: 1 });
  }
  if (pedido.notas) {
    ops.push({ t: 'sep', ch: '=' });
    ops.push({ t: 'text', v: `NOTA: ${pedido.notas}`, bold: true, h: 2 });
  }
  ops.push({ t: 'sep', ch: '=' });
  return imprimirDoc(ops);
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

export function imprimirRecibo({ numero, etiqueta, titulo, fecha, mesaNombre, pedidos, descuento, metodoPago, pagaCon, cliente }) {
  return post('/print/receipt', {
    numero,
    etiqueta,
    titulo,
    fecha,
    tipo: mesaNombre,
    cliente: cliente || [...new Set((pedidos || []).map((p) => p.cliente).filter(Boolean))].join(', ') || undefined,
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
