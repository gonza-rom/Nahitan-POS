// Agente de impresión local. La app Next (en el navegador) le hace fetch a
// http://localhost:9123 y este programa manda el ticket a la impresora.

const http = require('http');
const fs = require('fs');
const path = require('path');
const cfg = require('./config.json');
const { receipt, comanda, testPage, doc, SAMPLE_ORDER } = require('./src/templates');

// La app consulta esta versión para avisar si el agente instalado está desactualizado.
const VERSION = 2;
const { send, listWindowsPrinters } = require('./src/transport');

// Cola: un trabajo por vez para que no se mezclen tickets.
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn, fn));

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && (cfg.allowedOrigins.includes('*') || cfg.allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  // Chrome: permite que una web pública (https) hable con localhost.
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const routes = {
  'GET /': (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  },
  'GET /health': (req, res) =>
    json(res, 200, { ok: true, version: VERSION, mode: cfg.mode, printer: cfg.mode === 'network' ? cfg.network : cfg.windowsPrinterName }),
  'GET /printers': async (req, res) => json(res, 200, await listWindowsPrinters()),
  'POST /print/test': async (req, res) => json(res, 200, await enqueue(() => send(cfg, testPage(cfg)))),
  'POST /print/receipt': async (req, res) => {
    const order = await readBody(req);
    json(res, 200, await enqueue(() => send(cfg, receipt(order.items ? order : SAMPLE_ORDER, cfg))));
  },
  'POST /print/comanda': async (req, res) => {
    const order = await readBody(req);
    json(res, 200, await enqueue(() => send(cfg, comanda(order.items ? order : SAMPLE_ORDER, cfg))));
  },
  'POST /print/doc': async (req, res) => {
    const body = await readBody(req);
    if (!Array.isArray(body.ops)) return json(res, 400, { ok: false, error: 'Falta "ops"' });
    json(res, 200, await enqueue(() => send(cfg, doc(body.ops, cfg))));
  },
};

async function handle(req, res) {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const handler = routes[`${req.method} ${req.url.split('?')[0]}`];
  if (!handler) return json(res, 404, { ok: false, error: 'No encontrado' });
  try {
    await handler(req, res);
  } catch (e) {
    console.error(new Date().toISOString(), e.message);
    json(res, 500, { ok: false, error: e.message });
  }
}

// Solo accesible desde esta PC. Se escucha en IPv4 y en IPv6 porque Windows
// resuelve "localhost" primero a ::1 y, si no responde, demora ~2 s en probar 127.0.0.1.
http.createServer(handle).listen(cfg.port, '127.0.0.1', () => {
  console.log(`${new Date().toLocaleString('es-AR')} Agente de impresion en http://localhost:${cfg.port} (modo: ${cfg.mode})`);
});
http.createServer(handle).on('error', () => {}).listen(cfg.port, '::1');
