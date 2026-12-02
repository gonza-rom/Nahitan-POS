// Prueba permisos por rol, turnos de caja, anulación y estadísticas.
// Uso: PRUEBA_PASSWORD=... ADMIN_PASSWORD=... node scripts/prueba-roles.mjs
// Deja todo como estaba: los datos de prueba se borran al final (mesa 15).
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const mk = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
async function login(usuario, password) {
  const c = mk();
  const { error } = await c.auth.signInWithPassword({ email: `${usuario}@nahitan.local`, password });
  if (error) throw new Error(`login ${usuario}: ${error.message}`);
  return c;
}
let fallas = 0;
const check = (cond, msg) => { console.log(cond ? 'OK   ' : 'FALLA', msg); if (!cond) fallas++; };

const admin = await login('admin', process.env.ADMIN_PASSWORD);
const caja = await login('caja', process.env.PRUEBA_PASSWORD);
const mozo = await login('mozo', process.env.PRUEBA_PASSWORD);

// Permisos
let r = await mozo.from('cobros').select('id');
check(r.data?.length === 0, 'mozo no ve ventas');
r = await mozo.from('productos').update({ nombre: 'X' }).eq('id', 'pepsi').select();
check(!r.data?.length, 'mozo no puede editar el menú');
r = await caja.from('productos').update({ nombre: 'X' }).eq('id', 'pepsi').select();
check(!r.data?.length, 'cajero no puede editar el menú');
r = await caja.rpc('estadisticas', { p_desde: '2020-01-01', p_hasta: '2100-01-01' });
check(!!r.error, 'cajero no ve estadísticas');
r = await mozo.rpc('abrir_caja', { p_monto_inicial: 1000 });
check(!!r.error, 'mozo no puede abrir caja');

// Caja cerrada => no se puede cobrar
const yaAbierta = (await caja.rpc('turno_abierto')).data;
const { data: ped1 } = await mozo.rpc('crear_pedido', { p_mesa: '15', p_items: [{ producto_id: 'pepsi', cantidad: 2 }] });
if (!yaAbierta) {
  r = await caja.rpc('cobrar_mesa', { p_mesa: '15', p_metodo: 'Efectivo' });
  check(r.error?.message.includes('Abrí la caja'), 'no se cobra con la caja cerrada');
}
const turno = yaAbierta || (await caja.rpc('abrir_caja', { p_monto_inicial: 10000 })).data;
check(!!turno, `caja abierta (turno #${turno})`);
r = await caja.rpc('registrar_movimiento', { p_tipo: 'egreso', p_monto: 3000, p_motivo: 'PRUEBA pan' });
check(!r.error, 'egreso registrado');

const { data: cobro1 } = await caja.rpc('cobrar_mesa', { p_mesa: '15', p_metodo: 'Efectivo', p_paga_con: 10000 });
check(!!cobro1, `cobro #${cobro1} en efectivo (5000)`);
const { data: ped2 } = await mozo.rpc('crear_pedido', {
  p_mesa: '15', p_items: [{ producto_id: 'nahitan', variante: 'Doble', cantidad: 1 }],
});
const { data: cobro2 } = await caja.rpc('cobrar_mesa', { p_mesa: '15', p_metodo: 'Transferencia' });
check(!!cobro2, `cobro #${cobro2} por transferencia (14000)`);

r = await caja.rpc('anular_cobro', { p_cobro: cobro2, p_motivo: 'PRUEBA' });
check(!!r.error, 'cajero NO puede anular ventas');
r = await admin.rpc('anular_cobro', { p_cobro: cobro2, p_motivo: 'PRUEBA' });
check(!r.error, 'admin anula la venta');

const { data: res } = await caja.rpc('resumen_turno', { p_turno: turno });
check(res && res.anuladas >= 1, `resumen turno: ventas ${res?.ventas_total}, efectivo esperado ${res?.efectivo_esperado}, anuladas ${res?.anuladas}`);

const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
const { data: est, error: ee } = await admin.rpc('estadisticas', { p_desde: hoy.toISOString(), p_hasta: new Date(Date.now() + 864e5).toISOString() });
check(!ee && est.tickets >= 1, `estadísticas: ${est?.tickets} tickets, $${est?.ventas}, top: ${est?.productos?.[0]?.nombre} ${ee?.message || ''}`);

// Empleados
r = await caja.rpc('admin_crear_usuario', { p_usuario: 'pruebax', p_password: '123456', p_nombre: 'X', p_rol: 'mozo' });
check(!!r.error, 'cajero no crea usuarios');
r = await admin.rpc('admin_crear_usuario', { p_usuario: 'pruebax', p_password: '123456', p_nombre: 'Prueba X', p_rol: 'mozo' });
check(!r.error, `admin crea usuario ${r.error?.message || ''}`);
const nuevoId = r.data;
const nuevo = mk();
r = await nuevo.auth.signInWithPassword({ email: 'pruebax@nahitan.local', password: '123456' });
check(!r.error, `el usuario nuevo puede entrar ${r.error?.message || ''}`);
r = await admin.rpc('admin_actualizar_usuario', { p_id: nuevoId, p_nombre: 'Prueba X', p_rol: 'mozo', p_activo: false });
check(!r.error, 'admin desactiva usuario');
r = await mk().auth.signInWithPassword({ email: 'pruebax@nahitan.local', password: '123456' });
check(!!r.error, 'usuario desactivado no puede entrar');

console.log(fallas ? `\n${fallas} FALLAS` : '\nTodo OK');
// Limpieza (con la conexión directa)
const pg = (await import('pg')).default;
const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
await db.connect();
await db.query('delete from pedidos where id = any($1)', [[ped1, ped2]]);
await db.query('delete from cobros where id = any($1)', [[cobro1, cobro2]]);
await db.query("delete from movimientos_caja where motivo = 'PRUEBA pan'");
if (!yaAbierta) await db.query('delete from turnos_caja where id = $1', [turno]);
await db.query("delete from auth.users where email = 'pruebax@nahitan.local'");
await db.end();
console.log('Datos de prueba borrados.');
process.exit(fallas ? 1 : 0);
