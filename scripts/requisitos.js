// Confere RNF01, RNF02, RNF04 e RF03 direto no banco (lendo o catálogo do PostgreSQL).
import { conectar, desconectar } from '../src/db.js';
import { estatisticas } from '../src/servicos.js';

const db = conectar();
const e = await estatisticas(db);
const check = (cond, txt) => { console.log(`${cond ? '✓' : '✗'} ${txt}`); if (!cond) process.exitCode = 1; };

console.log('RNF04 · volume mínimo');
check(e.catalogo >= 30, `catalogo: ${e.catalogo} títulos (mín. 30) · ${JSON.stringify(e.porTipo)}`);
check(e.contas >= 1000, `contas: ${e.contas} (mín. 1000) · ${e.perfis} perfis, ${e.perfisInfantis} infantis`);
check(e.visualizacoes >= 50, `visualizacoes: ${e.visualizacoes} (mín. 50)`);
check(e.avaliacoes >= 20, `avaliacoes: ${e.avaliacoes} (mín. 20)`);

console.log('\nRNF01 · validação no banco (CHECK, NOT NULL, FOREIGN KEY, UNIQUE)');
const { rows: regras } = await db.query(`
  SELECT conrelid::regclass::text AS tabela,
         count(*) FILTER (WHERE contype = 'c') AS checks,
         count(*) FILTER (WHERE contype = 'f') AS fks,
         count(*) FILTER (WHERE contype IN ('u', 'p')) AS unicas,
         string_agg(pg_get_constraintdef(oid), ' | ') FILTER (WHERE contype = 'c') AS definicoes
    FROM pg_constraint
   WHERE conrelid::regclass::text IN ('contas', 'perfis', 'avaliacoes', 'catalogo', 'visualizacoes')
   GROUP BY 1 ORDER BY 1`);
for (const nome of ['contas', 'perfis', 'avaliacoes', 'catalogo', 'visualizacoes']) {
  const r = regras.find((x) => x.tabela === nome);
  check(r?.checks > 0, `${nome}: ${r?.checks ?? 0} CHECK, ${r?.fks ?? 0} chave(s) estrangeira(s), ${r?.unicas ?? 0} PK/UNIQUE`);
}
const notaCheck = regras.find((x) => x.tabela === 'avaliacoes')?.definicoes ?? '';
check(/nota >= 1.*nota <= 5/.test(notaCheck), `avaliacoes: ${notaCheck}`);
const { rows: triggers } = await db.query(`
  SELECT tgname, tgrelid::regclass::text AS tabela FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`);
check(triggers.some((t) => t.tgname === 'max_cinco_perfis'), `triggers: ${triggers.map((t) => `${t.tgname} (${t.tabela})`).join(', ')}`);

console.log('\nRNF02 · índices');
const { rows: indices } = await db.query(`
  SELECT tablename, indexname, indexdef FROM pg_indexes
   WHERE schemaname = 'public' AND indexname IN ('catalogo_busca', 'visualizacoes_perfil_atualizacao')`);
const idx = (nome) => indices.find((i) => i.indexname === nome);
check(Boolean(idx('catalogo_busca')), `catalogo: ${idx('catalogo_busca')?.indexdef.replace(/^CREATE INDEX /, '')} (tsvector de título peso A + sinopse peso B)`);
check(Boolean(idx('visualizacoes_perfil_atualizacao')), `visualizacoes: ${idx('visualizacoes_perfil_atualizacao')?.indexdef.replace(/^CREATE INDEX /, '')}`);

console.log('\nRF03 · perfis por conta');
const { rows: [{ max }] } = await db.query('SELECT max(n) AS max FROM (SELECT count(*) AS n FROM perfis GROUP BY conta_id) x');
check(max <= 5, `maior número de perfis numa conta: ${max}`);

await desconectar();
