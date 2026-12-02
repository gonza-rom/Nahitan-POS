// Constructor de tickets ESC/POS sin dependencias.
// Papel 80 mm (72 mm imprimibles) => 48 caracteres por línea con Font A.

const ESC = 0x1b;
const GS = 0x1d;

// Code page PC850 (ESC t 2): cubre los caracteres del español.
const CP850 = {
  'á': 0xa0, 'é': 0x82, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3,
  'Á': 0xb5, 'É': 0x90, 'Í': 0xd6, 'Ó': 0xe0, 'Ú': 0xe9,
  'ñ': 0xa4, 'Ñ': 0xa5, 'ü': 0x81, 'Ü': 0x9a,
  '¿': 0xa8, '¡': 0xad, '°': 0xf8, 'º': 0xa7, 'ª': 0xa6,
};

function encode(str) {
  const out = [];
  for (const ch of String(str).normalize('NFC')) {
    const code = ch.charCodeAt(0);
    if (code === 0x0a || (code >= 0x20 && code < 0x7f)) out.push(code);
    else if (CP850[ch] !== undefined) out.push(CP850[ch]);
    else if (ch === ' ' || ch === ' ') out.push(0x20);
    else out.push(0x3f); // '?'
  }
  return Buffer.from(out);
}

class Ticket {
  constructor({ width = 48 } = {}) {
    this.width = width;
    this.chunks = [];
    this.preview = '';
    this.charScale = 1;
    this.raw([ESC, 0x40]);       // init
    this.raw([ESC, 0x74, 2]);    // code page PC850
  }

  raw(bytes) {
    this.chunks.push(Buffer.from(bytes));
    return this;
  }

  get cols() {
    return Math.floor(this.width / this.charScale);
  }

  text(s) {
    this.chunks.push(encode(s));
    this.preview += s;
    return this;
  }

  line(s = '') {
    return this.text(s + '\n');
  }

  align(a) {
    return this.raw([ESC, 0x61, { left: 0, center: 1, right: 2 }[a] ?? 0]);
  }

  bold(on = true) {
    return this.raw([ESC, 0x45, on ? 1 : 0]);
  }

  // w y h entre 1 y 8 (multiplicador del tamaño del carácter)
  size(w = 1, h = 1) {
    this.charScale = w;
    return this.raw([GS, 0x21, ((w - 1) << 4) | (h - 1)]);
  }

  separator(ch = '-') {
    return this.line(ch.repeat(this.cols));
  }

  // Texto a la izquierda y a la derecha en la misma línea.
  leftRight(left, right) {
    const cols = this.cols;
    const r = String(right);
    const maxLeft = cols - r.length - 1;
    const lines = wrap(String(left), maxLeft);
    lines.forEach((l, i) => {
      if (i === lines.length - 1) this.line(l + ' '.repeat(cols - l.length - r.length) + r);
      else this.line(l);
    });
    return this;
  }

  wrapped(s, indent = '') {
    wrap(s, this.cols - indent.length).forEach((l) => this.line(indent + l));
    return this;
  }

  feed(n = 1) {
    this.preview += '\n'.repeat(n);
    return this.raw([ESC, 0x64, n]);
  }

  // QR (GS ( k). Sirve luego para el QR de factura electrónica de ARCA.
  qr(data, { size = 6 } = {}) {
    const d = encode(data);
    const len = d.length + 3;
    this.raw([GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0x00]);       // modelo 2
    this.raw([GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, size]);             // tamaño módulo
    this.raw([GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, 0x31]);             // corrección M
    this.raw([GS, 0x28, 0x6b, len & 0xff, len >> 8, 0x31, 0x50, 0x30]);
    this.chunks.push(d);
    this.raw([GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30]);             // imprimir
    this.preview += `[QR: ${data}]\n`;
    return this;
  }

  // Avanza el papel y hace corte parcial.
  cut() {
    this.preview += '-------------------- corte --------------------\n';
    return this.raw([GS, 0x56, 0x42, 0x03]);
  }

  openDrawer() {
    return this.raw([ESC, 0x70, 0x00, 0x19, 0xfa]);
  }

  beep() {
    // Muchos clones chinos aceptan ESC B n t (n veces, t*50ms)
    return this.raw([ESC, 0x42, 0x02, 0x02]);
  }

  build() {
    return Buffer.concat(this.chunks);
  }
}

function wrap(text, width) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (let w of words) {
    while (w.length > width) {
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur || lines.length === 0) lines.push(cur);
  return lines;
}

module.exports = { Ticket, encode, wrap };
