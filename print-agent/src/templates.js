const { Ticket } = require('./escpos');

const money = (n) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
    .format(n)
    .replace(/\s/g, ' ');

const fecha = (d) =>
  new Date(d).toLocaleString('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

/**
 * Recibo para el cliente.
 * order = {
 *   numero, fecha, tipo: 'Mostrador'|'Para llevar'|'Delivery', cliente?,
 *   items: [{ cantidad, nombre, precio, notas? }],
 *   descuento?, metodoPago, pagaCon?
 * }
 */
function receipt(order, cfg) {
  const b = cfg.business;
  const t = new Ticket({ width: cfg.paperChars });

  t.align('center').bold().size(2, 2).line(b.name).size(1, 1).bold(false);
  if (b.address) t.line(b.address);
  if (b.phone) t.line(`Tel: ${b.phone}`);
  t.separator();
  if (order.titulo) t.bold().line(order.titulo).bold(false).separator();

  t.align('left');
  t.leftRight(`${order.etiqueta || "Pedido"} #${order.numero}`, fecha(order.fecha || Date.now()));
  if (order.tipo) t.line(`Tipo: ${order.tipo}`);
  if (order.cliente) t.line(`Cliente: ${order.cliente}`);
  t.separator();

  let subtotal = 0;
  for (const it of order.items) {
    const importe = it.cantidad * it.precio;
    subtotal += importe;
    t.leftRight(`${it.cantidad} x ${it.nombre}`, money(importe));
    if (it.cantidad > 1) t.line(`    (${money(it.precio)} c/u)`);
    if (it.notas) t.wrapped(it.notas, '    * ');
  }
  t.separator();

  const descuento = order.descuento || 0;
  if (descuento) {
    t.leftRight('Subtotal', money(subtotal));
    t.leftRight('Descuento', '-' + money(descuento));
  }
  const total = subtotal - descuento;
  t.bold().size(2, 2).leftRight('TOTAL', money(total)).size(1, 1).bold(false);
  t.line();
  if (order.metodoPago) t.leftRight('Pago', order.metodoPago);
  if (order.pagaCon) {
    t.leftRight('Paga con', money(order.pagaCon));
    t.leftRight('Vuelto', money(order.pagaCon - total));
  }

  t.separator();
  t.align('center');
  if (b.footer) t.line(b.footer);
  if (b.instagram) t.bold().line(`IG: ${b.instagram}`).bold(false);
  if (cfg.legendNoFiscal) t.line('DOCUMENTO NO VALIDO COMO FACTURA');
  t.feed(3).cut();
  if (cfg.openDrawerOnReceipt) t.openDrawer();
  return t;
}

/** Comanda para la cocina: letra grande, sin precios. */
function comanda(order, cfg) {
  const t = new Ticket({ width: cfg.paperChars });
  t.align('center').bold().size(2, 2);
  if (order.tipo) t.line(order.tipo.toUpperCase());
  t.size(1, 1).line(`Pedido #${order.numero}  ${fecha(order.fecha || Date.now())}`).bold(false);
  if (order.cliente) t.line(order.cliente);
  t.separator('=');
  t.align('left');
  for (const it of order.items) {
    t.bold().size(2, 2).wrapped(`${it.cantidad} ${it.nombre}`).size(1, 1).bold(false);
    if (it.notas) t.size(1, 2).wrapped(it.notas, '  >> ').size(1, 1);
    t.line();
  }
  if (order.notas) {
    t.separator('=');
    t.bold().size(1, 2).wrapped(`NOTA: ${order.notas}`).size(1, 1).bold(false);
  }
  t.separator('=');
  t.feed(3).cut().beep();
  return t;
}

/** Página de diagnóstico: tamaños, acentos, ancho de línea, QR, corte. */
function testPage(cfg) {
  const t = new Ticket({ width: cfg.paperChars });
  t.align('center').bold().size(2, 2).line('PRUEBA').size(1, 1).bold(false);
  t.line(new Date().toLocaleString('es-AR'));
  t.separator();
  t.align('left');
  t.line('Regla de 48 columnas:');
  t.line('123456789012345678901234567890123456789012345678');
  t.line('Acentos: áéíóú ÁÉÍÓÚ ñÑ ü ¿? ¡! 25°');
  t.bold().line('Negrita').bold(false);
  t.size(2, 1).line('Doble ancho').size(1, 2).line('Doble alto').size(2, 2).line('Doble').size(1, 1);
  t.align('right').line('Alineado a la derecha').align('left');
  t.leftRight('2 x Hamburguesa completa con papas', money(17000));
  t.separator();
  t.align('center').line('QR de prueba:').qr('https://www.arca.gob.ar');
  t.line().line('Si ves todo bien, la impresora está OK');
  t.feed(3).cut();
  return t;
}

/**
 * Documento genérico armado por la app (cierre de caja, informes, etc.).
 * ops: [
 *   { t: 'header' }                                   encabezado con datos del local
 *   { t: 'text', v, align, bold, w, h }               texto (w/h = tamaño 1..3)
 *   { t: 'lr', l, r, bold, w, h }                     izquierda / derecha
 *   { t: 'sep', ch }                                  separador
 *   { t: 'feed', n } | { t: 'qr', v } | { t: 'cut' }
 * ]
 */
function doc(ops, cfg) {
  const t = new Ticket({ width: cfg.paperChars });
  const clamp = (n) => Math.min(Math.max(parseInt(n) || 1, 1), 3);
  let cortado = false;
  for (const op of ops || []) {
    switch (op.t) {
      case 'header': {
        const b = cfg.business;
        t.align('center').bold().size(2, 2).line(b.name).size(1, 1).bold(false);
        if (b.address) t.line(b.address);
        if (b.phone) t.line(`Tel: ${b.phone}`);
        t.align('left');
        break;
      }
      case 'text':
        t.align(op.align || 'left').bold(!!op.bold).size(clamp(op.w), clamp(op.h));
        t.wrapped(String(op.v ?? ''));
        t.size(1, 1).bold(false).align('left');
        break;
      case 'lr':
        t.bold(!!op.bold).size(clamp(op.w), clamp(op.h)).leftRight(String(op.l ?? ''), String(op.r ?? ''));
        t.size(1, 1).bold(false);
        break;
      case 'sep':
        t.separator(op.ch || '-');
        break;
      case 'feed':
        t.feed(clamp(op.n));
        break;
      case 'qr':
        t.align('center').qr(String(op.v)).align('left');
        break;
      case 'cut':
        t.feed(3).cut();
        cortado = true;
        break;
    }
  }
  if (!cortado) t.feed(3).cut();
  return t;
}

const SAMPLE_ORDER = {
  numero: 42,
  tipo: 'Para llevar',
  cliente: 'Juan',
  items: [
    { cantidad: 2, nombre: 'Hamburguesa completa', precio: 8500, notas: 'Una sin cebolla' },
    { cantidad: 1, nombre: 'Lomito especial con papas fritas', precio: 12500 },
    { cantidad: 1, nombre: 'Milanesa napolitana al plato', precio: 11000 },
    { cantidad: 3, nombre: 'Coca-Cola 500ml', precio: 2200 },
  ],
  descuento: 1000,
  metodoPago: 'Efectivo',
  pagaCon: 50000,
};

module.exports = { receipt, comanda, testPage, doc, SAMPLE_ORDER };
