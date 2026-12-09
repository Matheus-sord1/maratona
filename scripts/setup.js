// Recria o banco do zero executando sql/schema.sql
// (tabelas, CHECKs, chaves estrangeiras, triggers, índices e a view infantil).
import { readFileSync } from 'node:fs';
import { conectar, desconectar, BANCO } from '../src/db.js';

const db = conectar();
const schema = readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8');

await db.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
await db.query(schema);

const { rows } = await db.query(`
  SELECT table_name, table_type FROM information_schema.tables
   WHERE table_schema = 'public' ORDER BY table_type, table_name`);
console.log(`Banco "${BANCO.database}" recriado a partir de sql/schema.sql:`);
for (const t of rows) console.log(`  ${t.table_type === 'VIEW' ? 'view  ' : 'tabela'} ${t.table_name}`);
await desconectar();
