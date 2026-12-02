# Agente de impresión (ESC/POS, 80 mm)

Programa local, sin dependencias (solo Node 18+), que recibe pedidos del POS por
`http://localhost:9123` y los imprime en la térmica.

## Probar sin impresora
```
node test-print.js recibo --preview
```

## Conectar la impresora

### Opción A — USB
1. Enchufar la impresora y encenderla. Si trae CD/driver ("POS-80", "POS58/80 Printer Driver"), instalarlo.
   Si no trae: Panel de control → Dispositivos e impresoras → Agregar impresora →
   "La impresora que deseo no está en la lista" → configuración manual → puerto **USB001**
   → fabricante **Generic** → **Generic / Text Only**.
2. `node test-print.js printers` → copiar el nombre exacto de la impresora.
3. En `config.json`: `"mode": "windows"` y `"windowsPrinterName": "<ese nombre>"`.
4. `node test-print.js` (página de prueba) y luego `node test-print.js recibo`.

### Opción B — Red (LAN)
1. Conectarla al router por cable. Apagarla, mantener FEED apretado y encenderla: imprime
   la autoprueba con la **IP**.
2. La PC tiene que estar en la misma red (ej. 192.168.1.x). Conviene fijarle la IP en el router.
3. En `config.json`: `"mode": "network"`, `"network": { "host": "<IP>", "port": 9100 }`.
4. `node test-print.js`.

## Servidor para la app web
```
node server.js
```
Abrir http://localhost:9123 para probar con botones. La app Next llama a:

| Método | Ruta | Cuerpo |
|---|---|---|
| GET | `/health` | — |
| POST | `/print/receipt` | pedido (ver `src/templates.js`) |
| POST | `/print/comanda` | pedido |
| POST | `/print/test` | — |

Agregar el dominio de la app (ej. `https://mi-pos.vercel.app`) a `allowedOrigins`.

## Problemas comunes
- **Acentos raros**: la impresora no usa PC850 por defecto; cambiar el `2` de `ESC t 2` en `src/escpos.js`
  (probar 19 = PC858, 16 = WPC1252).
- **No corta**: algunos modelos usan `GS V 1` en lugar de `GS V 66 n`.
- **Windows 11 "impresión protegida"** activada bloquea drivers como Generic/Text Only: desactivarla en
  Configuración → Bluetooth y dispositivos → Impresoras y escáneres.
