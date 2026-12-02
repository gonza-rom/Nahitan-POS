// Prueba de punta a punta: mozo crea pedido -> caja lo recibe en tiempo real ->
// imprime comanda (necesita `npm run impresora` abierto) -> cobra la mesa.
// Uso: node scripts/prueba-circuito.mjs [--sin-imprimir]
// Deja un pedido y un cobro de prueba en la mesa 15 (nota "PRUEBA DEL SISTEMA").
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

// Contraseña de los usuarios "mozo" y "caja": definir PRUEBA_PASSWORD en el .env
const PASS = process.env.PRUEBA_PASSWORD;
if (!PASS) {
  console.error('Definí PRUEBA_PASSWORD en el .env (contraseña de los usuarios mozo y caja).');
  process.exit(1);
}
const MESA = '15';
const imprimir = !process.argv.includes('--sin-imprimir');
const mk = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
const ok = (m) => console.log('OK  ', m);

const anon = mk();
const a = await anon.from('productos').select('id');
ok(`sin login se ven ${a.data?.length ?? 0} productos (debe ser 0)`);

const mozo = mk();
let r = await mozo.auth.signInWithPassword({ email: 'mozo@nahitan.local', password: PASS });
if (r.error) throw r.error;
ok('login mozo');

const caja = mk();
r = await caja.auth.signInWithPassword({ email: 'caja@nahitan.local', password: PASS });
if (r.error) throw r.error;
ok('login caja');

let llego = null;
await new Promise((res) =>
  caja
    .channel('prueba')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pedidos' }, (p) => { llego = p.new.id; })
    .subscribe((s) => s === 'SUBSCRIBED' && res())
);
ok('caja escuchando en tiempo real');

const bad = await mozo.rpc('crear_pedido', {
  p_mesa: MESA,
  p_items: [{ producto_id: 'nahitan', variante: 'Cuadruple', cantidad: 1 }],
});
ok(`variante inexistente rechazada: "${bad.error?.message}"`);

const { data: id, error } = await mozo.rpc('crear_pedido', {
  p_mesa: MESA,
  p_notas: 'PRUEBA DEL SISTEMA',
  p_items: [
    { producto_id: 'nahitan', variante: 'Doble', cantidad: 2, notas: 'Una sin cebolla', precio: 1 },
    { producto_id: 'pepsi', variante: 'Lata', cantidad: 2 },
  ],
});
if (error) throw error;
ok(`pedido #${id} creado`);

await new Promise((res) => setTimeout(res, 2000));
ok(`tiempo real: la caja recibió el pedido ${llego === id ? 'SI' : 'NO (revisar Realtime)'}`);

const { data: p } = await caja.from('pedidos').select('*, pedido_items(*)').eq('id', id).single();
ok(`mozo=${p.mozo}, total=${p.total} (debe ser 33000, ignora el precio que mande el celular)`);

if (imprimir) {
  const resp = await fetch('http://localhost:9123/print/comanda', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      numero: p.id,
      fecha: p.creado_at,
      tipo: `Mesa ${MESA}`,
      cliente: `Mozo: ${p.mozo}`,
      notas: p.notas,
      items: p.pedido_items.map((i) => ({
        cantidad: i.cantidad,
        nombre: i.variante ? `${i.nombre} ${i.variante}` : i.nombre,
        precio: i.precio,
        notas: i.notas,
      })),
    }),
  });
  ok(`comanda enviada a la impresora: ${await resp.text()}`);
}
await caja.from('pedidos').update({ estado: 'en_cocina', comanda_impresa_at: new Date().toISOString() }).eq('id', id);

const { data: cobro, error: e2 } = await caja.rpc('cobrar_mesa', {
  p_mesa: MESA, p_metodo: 'Efectivo', p_descuento: 3000, p_paga_con: 40000,
});
if (e2) throw e2;
const { data: cb } = await caja.from('cobros').select('*').eq('id', cobro).single();
ok(`cobro #${cobro}: ${cb.subtotal} - ${cb.descuento} = ${cb.total}, cajero=${cb.cajero}`);
const { data: p2 } = await caja.from('pedidos').select('estado').eq('id', id).single();
ok(`pedido quedó en estado "${p2.estado}"`);
process.exit(0);
