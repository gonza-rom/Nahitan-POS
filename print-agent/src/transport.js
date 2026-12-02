const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

// Impresora por red (cable LAN): puerto RAW 9100.
function sendNetwork({ host, port = 9100 }, data) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port }, () => sock.end(data));
    sock.setTimeout(5000, () => sock.destroy(new Error(`Sin respuesta de ${host}:${port}`)));
    sock.on('error', reject);
    sock.on('close', (hadError) => { if (!hadError) resolve(); });
  });
}

// Impresora USB instalada en Windows: bytes RAW a través del spooler.
function sendWindows(printerName, data) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(os.tmpdir(), `ticket-${process.pid}-${Date.now()}.bin`);
    fs.writeFileSync(tmp, data);
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'raw-print.ps1'),
        '-PrinterName', printerName, '-Path', tmp],
      { windowsHide: true, timeout: 20000 },
      (err, _stdout, stderr) => {
        fs.rm(tmp, { force: true }, () => {});
        if (err) reject(new Error((stderr || err.message).trim()));
        else resolve();
      }
    );
  });
}

function listWindowsPrinters() {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command',
        'Get-Printer | Select-Object Name,DriverName,PortName,PrinterStatus | ConvertTo-Json -Compress'],
      { windowsHide: true },
      (err, stdout) => {
        if (err) return reject(err);
        const parsed = stdout.trim() ? JSON.parse(stdout) : [];
        resolve(Array.isArray(parsed) ? parsed : [parsed]);
      }
    );
  });
}

// Envía según config.mode: "windows" | "network" | "preview"
async function send(cfg, ticket) {
  const data = ticket.build();
  const outDir = path.join(__dirname, '..', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'last.bin'), data);
  fs.writeFileSync(path.join(outDir, 'last.txt'), ticket.preview);

  if (cfg.mode === 'windows') await sendWindows(cfg.windowsPrinterName, data);
  else if (cfg.mode === 'network') await sendNetwork(cfg.network, data);
  else if (cfg.mode !== 'preview') throw new Error(`Modo desconocido: ${cfg.mode}`);
  return { bytes: data.length, mode: cfg.mode };
}

module.exports = { send, sendNetwork, sendWindows, listWindowsPrinters };
