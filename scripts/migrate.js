// Ejecuta los .sql de /supabase en orden contra DIRECT_URL.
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
  for (const f of files) {
    process.stdout.write(`-> ${f} ... `);
    await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
    console.log('ok');
  }
  await client.end();
})().catch((e) => {
  console.error('\nERROR:', e.message);
  process.exit(1);
});
