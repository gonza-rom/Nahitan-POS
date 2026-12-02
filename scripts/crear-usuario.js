// Crea un usuario del personal (o cambia la contraseña/rol si ya existe).
// Uso: npm run usuario -- <usuario> <contraseña> "<Nombre>" <admin|cajero|mozo>
// Ej:  npm run usuario -- juan clave123 "Juan" mozo
// Lo normal es crear empleados desde la app (Admin > Empleados); esto sirve para el primer admin.
require('dotenv').config({ quiet: true });
const { Client } = require('pg');

const [usuario, password, nombre, rol = 'mozo'] = process.argv.slice(2);
if (!usuario || !password) {
  console.log('Uso: npm run usuario -- <usuario> <contraseña> "<Nombre>" <admin|cajero|mozo>');
  process.exit(1);
}
if (password.length < 6) {
  console.log('La contraseña debe tener al menos 6 caracteres.');
  process.exit(1);
}
if (!['admin', 'cajero', 'mozo'].includes(rol)) {
  console.log('Rol inválido: admin, cajero o mozo.');
  process.exit(1);
}

const u = usuario.toLowerCase();
const email = `${u}@nahitan.local`;
const visible = nombre || usuario;

(async () => {
  const c = new Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  await c.query('begin');
  let id;
  const existing = await c.query('select id from auth.users where email = $1', [email]);
  if (existing.rowCount) {
    id = existing.rows[0].id;
    await c.query(
      `update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')),
         raw_user_meta_data = jsonb_build_object('nombre', $3::text), banned_until = null, updated_at = now()
       where id = $1`,
      [id, password, visible]
    );
  } else {
    const r = await c.query(
      `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
         raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
         confirmation_token, recovery_token, email_change, email_change_token_new)
       values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
         $1, extensions.crypt($2, extensions.gen_salt('bf')), now(),
         '{"provider":"email","providers":["email"]}', jsonb_build_object('nombre', $3::text), now(), now(), '', '', '', '')
       returning id`,
      [email, password, visible]
    );
    id = r.rows[0].id;
    await c.query(
      `insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       values (gen_random_uuid(), $1::uuid, $2::text, jsonb_build_object('sub', $2::text, 'email', $3::text, 'email_verified', true),
               'email', now(), now(), now())`,
      [id, String(id), email]
    );
  }
  await c.query(
    `insert into perfiles (id, usuario, nombre, rol, activo) values ($1, $2, $3, $4, true)
     on conflict (id) do update set nombre = excluded.nombre, rol = excluded.rol, activo = true`,
    [id, u, visible, rol]
  );
  await c.query('commit');
  console.log(`Usuario "${u}" (${rol}) ${existing.rowCount ? 'actualizado' : 'creado'}.`);
  await c.end();
})().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
