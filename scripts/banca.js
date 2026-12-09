// Responde as 4 perguntas da banca pelo terminal.
// Uso:
//   npm run banca                                  → todas, com palavra "água" e perfis sorteados
//   npm run banca -- --palavra floresta --perfil conta_0007_p1 --infantil conta_0003_p2
//   npm run banca -- --pergunta 2 --perfil conta_0007_p1
// As mesmas consultas, em SQL puro para rodar no pgAdmin, estão em sql/banca.sql.
import { conectar, desconectar } from '../src/db.js';
import * as s from '../src/servicos.js';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, []),
);
const so = args.pergunta ? Number(args.pergunta) : null;
const db = conectar();
const titulo = (t) => console.log(`\n\x1b[1;33m━━ ${t} ━━\x1b[0m`);
const CLASS = (c) => (c === 0 ? 'L' : String(c));

try {
  if (!so || so === 1) {
    const palavra = typeof args.palavra === 'string' ? args.palavra : 'água';
    titulo(`1. Documentários lançados depois de 2015 com "${palavra}" no título ou sinopse`);
    console.log(`   SELECT … FROM catalogo WHERE busca @@ websearch_to_tsquery('portugues_sem_acento', '${palavra}')`);
    console.log("     AND tipo = 'documentario' AND ano > 2015 ORDER BY ts_rank(busca, …) DESC");
    const r = await s.buscarTitulos(db, { texto: palavra, tipo: 'documentario', anoMin: 2016 });
    if (!r.length) console.log('   Nenhum documentário encontrado.');
    else console.table(r.map((t) => ({ id: t.id, titulo: t.titulo, ano: t.ano, relevancia: t.relevancia?.toFixed(3), sinopse: t.sinopse.slice(0, 70) + '…' })));
  }

  if (!so || so === 2) {
    const perfilId = typeof args.perfil === 'string' ? args.perfil : await s.perfilComContinuar(db);
    const perfil = await s.buscarPerfil(db, perfilId);
    titulo(`2. Continuar assistindo, perfil ${perfil.nome} (${perfilId})`);
    console.log('   último registro de cada título (DISTINCT ON) → descarta os terminados → ordena por atualizado_em DESC');
    const r = await s.continuarAssistindo(db, perfilId);
    if (!r.length) console.log('   Esse perfil não tem nada em andamento.');
    else console.table(r.map(({ titulo: t, retomar, atualizado_em }) => ({
      titulo: t.titulo,
      tipo: t.tipo,
      retomar: t.tipo === 'serie' ? `T${retomar.temporada}E${retomar.episodio}${retomar.proximo ? ' (próximo)' : ''}` : '-',
      progresso: `${Math.round(retomar.posicao_min)}/${retomar.duracao_min} min`,
      'atualizado em': atualizado_em.toLocaleString('pt-BR'),
    })));
  }

  if (!so || so === 3) {
    titulo('3a. Top 10 da semana (perfis distintos nos últimos 7 dias)');
    const top = await s.top10Semana(db);
    console.table(top.map((l) => ({ '#': l.posicao, titulo: l.titulo.titulo, tipo: l.titulo.tipo, espectadores: l.espectadores, minutos: l.minutos })));
    titulo('3b. Nota média por gênero');
    console.table(await s.notaMediaPorGenero(db));
  }

  if (!so || so === 4) {
    const perfilId = typeof args.infantil === 'string' ? args.infantil : await s.perfilInfantilAleatorio(db);
    const r = await s.recomendar(db, perfilId, 5);
    titulo(`4. 5 recomendações para o perfil infantil ${r.perfil.nome} (${perfilId}, infantil=${r.perfil.infantil})`);
    console.log(`   Gênero mais assistido: ${r.generoFavorito ?? '(sem histórico)'} · títulos já vistos: ${r.jaVistos}`);
    console.table(r.recomendacoes.map((t) => ({ id: t.id, titulo: t.titulo, classificacao: CLASS(t.classificacao), generos: t.generos.join(', '), motivo: t.motivo })));
    const ids = r.recomendacoes.map((t) => t.id);
    const improprios = await s.contarImpropriosInfantil(db, ids);
    console.log('   PROVA:');
    console.log(`   SELECT count(*) FROM catalogo WHERE id IN (${ids.map((id) => `'${id}'`).join(', ')}) AND classificacao > 10;  →  \x1b[1;32m${improprios}\x1b[0m`);
    console.log(`   Maior classificação entre as recomendações: ${CLASS(Math.max(...r.recomendacoes.map((t) => t.classificacao)))} (limite infantil: 10)`);
    console.log('   O filtro "classificacao <= 10" está no WHERE da própria consulta de recomendação,');
    console.log('   então um título impróprio nunca chega a ser candidato.');
    if (improprios !== 0) process.exitCode = 1;
  }
} catch (e) {
  console.error('Erro:', e.message);
  process.exitCode = 1;
} finally {
  await desconectar();
}
