# Nahitan POS

- **/mozo**: el mozo elige la mesa, carga productos (con buscador y categorías) y envía el pedido a caja.
- **/caja**: los pedidos llegan en tiempo real con aviso sonoro. Desde ahí se imprime la comanda
  (a mano o automática), se cobra la mesa y se imprime el recibo.
- **print-agent/**: programa local que imprime en la térmica (ver su README).

## Puesta en marcha
```
npm install
npm run db:migrate                         # crea tablas + carga el menú (usa DIRECT_URL del .env)
npm run usuario -- caja 123456 "Caja"      # crear usuarios del personal
npm run usuario -- juan 123456 "Juan"
npm run impresora                          # en la PC de la caja, dejar abierto
npm run dev                                # http://localhost:3000
```

Desde el celular (misma WiFi) abrir `http://<IP-de-la-PC>:3000`.
Para instalarla como app en el celular hace falta HTTPS: subirla a Vercel y en Chrome →
menú ⋮ → "Agregar a pantalla principal".

Cuando esté publicada, agregar el dominio (ej. `https://nahitan-pos.vercel.app`) en
`print-agent/config.json` → `allowedOrigins`.

## Base de datos
- `supabase/001_schema.sql`: tablas, permisos (solo usuarios logueados), tiempo real,
  funciones `crear_pedido` (toma los precios de la base) y `cobrar_mesa`.
- `supabase/002_seed.sql`: categorías, productos y mesas (Mostrador + Mesa 1..15).
  Generado desde el `menu.js` de Nahitan-burgers.
- `supabase/006_lectura_publica_menu.sql`: deja que la web (sin login) lea categorías
  y productos activos, para mostrar el menú actualizado en tiempo real. Lo que cambies
  acá en Menú (admin) — precio, producto nuevo, pausar uno agotado — se ve solo en la
  web de Nahitan-burgers, sin tocar su código.
