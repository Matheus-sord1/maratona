// RNF01: demonstra o banco recusando dados inválidos (CHECK, NOT NULL,
// chave estrangeira, UNIQUE e a trigger dos 5 perfis). Cada tentativa roda
// numa transação desfeita com ROLLBACK, então nada fica gravado.
import { conectar, desconectar } from '../src/db.js';

const db = conectar();

const MOTIVO = {
  23514: 'CHECK', 23502: 'NOT NULL', 23503: 'FOREIGN KEY', 23505: 'UNIQUE', '22P02': 'tipo inválido',
};

// cada caso: [tabela, descrição, comandos SQL que deveriam falhar]
const casos = [
  ['contas', 'conta com 6 perfis (máximo é 5)', [
    "INSERT INTO contas (id, dono_nome, email, plano) VALUES ('t_6', 'Teste', 't6@exemplo.com', 'padrao')",
    `INSERT INTO perfis (id, conta_id, nome, infantil)
     SELECT 't_6_p' || n, 't_6', 'P' || n, false FROM generate_series(1, 6) AS n`,
  ]],
  ['contas', 'plano inexistente ("ouro")', [
    "INSERT INTO contas (id, dono_nome, email, plano) VALUES ('t_pl', 'Teste', 'tp@exemplo.com', 'ouro')",
  ]],
  ['contas', 'e-mail inválido', [
    "INSERT INTO contas (id, dono_nome, email, plano) VALUES ('t_em', 'Teste', 'sem-arroba', 'basico')",
  ]],
  ['contas', 'e-mail repetido', [
    "INSERT INTO contas (id, dono_nome, email, plano) VALUES ('t_rp', 'Teste', 'leticia.carvalho698@exemplo.com', 'basico')",
  ]],
  ['perfis', 'perfil sem dizer se é infantil', [
    "INSERT INTO perfis (id, conta_id, nome) VALUES ('t_inf', 'conta_0001', 'Eu')",
  ]],
  ['avaliacoes', 'nota 7 (fora de 1 a 5)', [
    "INSERT INTO avaliacoes (perfil_id, titulo_id, nota) VALUES ('conta_0001_p1', 'filme_0001', 7)",
  ]],
  ['avaliacoes', 'nota 0', [
    "INSERT INTO avaliacoes (perfil_id, titulo_id, nota) VALUES ('conta_0001_p1', 'filme_0002', 0)",
  ]],
  ['avaliacoes', 'nota 3.5 (não inteira)', [
    "INSERT INTO avaliacoes (perfil_id, titulo_id, nota) VALUES ('conta_0001_p1', 'filme_0003', '3.5')",
  ]],
  ['avaliacoes', 'sem titulo_id', [
    "INSERT INTO avaliacoes (perfil_id, nota) VALUES ('conta_0001_p1', 4)",
  ]],
  ['avaliacoes', 'perfil que não existe', [
    "INSERT INTO avaliacoes (perfil_id, titulo_id, nota) VALUES ('conta_9999_p1', 'filme_0001', 4)",
  ]],
  ['catalogo', 'filme sem duração e sem diretor', [
    `INSERT INTO catalogo (id, tipo, titulo, sinopse, generos, ano, classificacao)
     VALUES ('t_f', 'filme', 'Y', 'Filme incompleto.', '{drama}', 2024, 12)`,
  ]],
  ['catalogo', 'classificação 15 (não existe)', [
    `INSERT INTO catalogo (id, tipo, titulo, sinopse, generos, ano, classificacao, detalhes)
     VALUES ('t_c', 'filme', 'Z', 'Classificação errada.', '{drama}', 2024, 15, '{"duracao_min": 90, "diretor": "Fulano"}')`,
  ]],
  ['catalogo', 'tipo "podcast" (não existe)', [
    `INSERT INTO catalogo (id, tipo, titulo, sinopse, generos, ano, classificacao)
     VALUES ('t_p', 'podcast', 'W', 'Tipo que não existe.', '{drama}', 2024, 0)`,
  ]],
  ['visualizacoes', 'episódio que não existe (T9E99)', [
    `INSERT INTO visualizacoes (perfil_id, titulo_id, temporada, episodio, posicao_min, duracao_min)
     VALUES ('conta_0001_p1', 'serie_0042', 9, 99, 10, 50)`,
  ]],
];

async function tentar(comandos) {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    for (const sql of comandos) await c.query(sql);
    return null; // passou (não deveria)
  } catch (e) {
    return e;
  } finally {
    await c.query('ROLLBACK');
    c.release();
  }
}

let ok = 0;
for (const [tabela, descricao, comandos] of casos) {
  const e = await tentar(comandos);
  if (!e) console.log(`✗ ${tabela}: "${descricao}" foi ACEITO (não deveria)`);
  else if (MOTIVO[e.code]) {
    ok++;
    const regra = e.constraint ? ` ${e.constraint}` : e.where?.includes('limitar_cinco_perfis') ? ' (trigger max_cinco_perfis)' : '';
    console.log(`✓ ${tabela}: "${descricao}" recusado por ${MOTIVO[e.code]}${regra}`);
  } else console.log(`? ${tabela}: "${descricao}" → ${e.message}`);
}

// e um caso válido, para mostrar que o caminho certo passa
const valido = await tentar([
  "INSERT INTO contas (id, dono_nome, email, plano) VALUES ('t_ok', 'Válida', 'valida@exemplo.com', 'premium')",
  "INSERT INTO perfis (id, conta_id, nome, infantil) VALUES ('t_ok_p1', 't_ok', 'Eu', false), ('t_ok_p2', 't_ok', 'Kids', true)",
]);
console.log(valido ? `✗ conta válida recusada: ${valido.message}` : '✓ contas: conta válida com 2 perfis aceita (e desfeita com ROLLBACK)');

console.log(`\n${ok}/${casos.length} registros inválidos barrados pelo próprio banco.`);
if (ok !== casos.length || valido) process.exitCode = 1;
await desconectar();
