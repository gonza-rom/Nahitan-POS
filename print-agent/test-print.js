// Uso:
//   node test-print.js                 -> página de prueba
//   node test-print.js recibo          -> recibo de ejemplo
//   node test-print.js comanda         -> comanda de cocina de ejemplo
//   node test-print.js printers        -> lista impresoras de Windows
//   agregar --preview para no imprimir (solo muestra el ticket en pantalla)

const cfg = require('./config.json');
const { receipt, comanda, testPage, SAMPLE_ORDER } = require('./src/templates');
const { send, listWindowsPrinters } = require('./src/transport');

async function main() {
  const args = process.argv.slice(2);
  const what = args.find((a) => !a.startsWith('--')) || 'prueba';
  if (args.includes('--preview')) cfg.mode = 'preview';

  if (what === 'printers') {
    console.table(await listWindowsPrinters());
    return;
  }

  const order = { ...SAMPLE_ORDER, fecha: Date.now() };
  const ticket =
    what === 'recibo' ? receipt(order, cfg) :
    what === 'comanda' ? comanda(order, cfg) :
    testPage(cfg);

  console.log(ticket.preview);
  const r = await send(cfg, ticket);
  const dest = cfg.mode === 'windows' ? `"${cfg.windowsPrinterName}"` :
    cfg.mode === 'network' ? `${cfg.network.host}:${cfg.network.port}` : 'pantalla (preview)';
  console.log(`OK: ${r.bytes} bytes enviados a ${dest}`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
