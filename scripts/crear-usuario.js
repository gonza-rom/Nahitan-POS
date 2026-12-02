// Crea (o actualiza la contraseña de) un usuario del personal.
// Uso: npm run usuario -- <usuario> <contraseña> [Nombre visible]
// Ej:  npm run usuario -- juan 123456 "Juan"
// El login en la app es con "usuario" + contraseña (internamente usuario@nahitan.local).
require('dotenv').config({ quiet: true });
const { Client } = require('pg');

const [usuario, password, nombre] = process.argv.slice(2);
if (!usuario || !password) {
  console.log('Uso: npm run usuario -- <usuario> <contraseña> [Nombre]');
  process.exit(1);
}
if (password.length < 6) {
  console.log('La contraseña debe tener al menos 6 caracteres.');
  process.exit(1);
}

const email = `${usuario.toLowerCase()}@nahitan.local`;
const meta = JSON.stringify({ nombre: nombre || usuario });

(async () => {
  const c = new Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  const existing = await c.query('select id from auth.users where email = $1', [email]);
  if (existing.rowCount) {
    await c.query(
      `update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')),
         raw_user_meta_data = $3::jsonb, updated_at = now() where email = $1`,
      [email, password, meta]
    );
    console.log(`Usuario "${usuario}" actualizado.`);
  } else {
    await c.query(
      `with u as (
         insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
           raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
           confirmation_token, recovery_token, email_change, email_change_token_new)
         values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
           $1, extensions.crypt($2, extensions.gen_salt('bf')), now(),
           '{"provider":"email","providers":["email"]}', $3::jsonb, now(), now(), '', '', '', '')
         returning id
       )
       insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
       select gen_random_uuid(), u.id, u.id::text,
              jsonb_build_object('sub', u.id::text, 'email', $1::text, 'email_verified', true),
              'email', now(), now(), now()
       from u`,
      [email, password, meta]
    );
    console.log(`Usuario "${usuario}" creado.`);
  }
  await c.end();
})().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
