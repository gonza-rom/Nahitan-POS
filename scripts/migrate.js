// Ejecuta, en orden, los .sql de /supabase que todavía no se aplicaron (usa DIRECT_URL).
// Uso: npm run db:migrate
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

(async () => {
  const dir = path.join(__dirname, '..', 'supabase');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const client = new Client({ connectionString: process.env.DIRECT_URL });
  await client.connect();

  const { rows: existe } = await client.query("select to_regclass('public._migraciones') as t");
  await client.query('create table if not exists _migraciones (nombre text primary key, aplicada_at timestamptz default now())');
  await client.query('revoke all on _migraciones from anon, authenticated');
  if (!existe[0].t) {
    // Base creada antes de existir este registro: 001 y 002 ya estaban aplicadas.
    const { rows } = await client.query("select to_regclass('public.productos') as t");
    if (rows[0].t) {
      await client.query("insert into _migraciones (nombre) values ('001_schema.sql'), ('002_seed.sql') on conflict do nothing");
    }
  }

  const { rows: hechas } = await client.query('select nombre from _migraciones');
  const aplicadas = new Set(hechas.map((r) => r.nombre));
  for (const f of files) {
    if (aplicadas.has(f)) continue;
    process.stdout.write(`-> ${f} ... `);
    try {
      await client.query('begin');
      await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await client.query('insert into _migraciones (nombre) values ($1)', [f]);
      await client.query('commit');
      console.log('ok');
    } catch (e) {
      await client.query('rollback');
      throw e;
    }
  }
  console.log('Base de datos al día.');
  await client.end();
})().catch((e) => {
  console.error('\nERROR:', e.message);
  process.exit(1);
});
