// API HTTP + frontend estático da Maratona.
import express from 'express';
import { fileURLToPath } from 'node:url';
import { conectar } from './src/db.js';
import * as s from './src/servicos.js';

const db = conectar();
const app = express();
app.use(express.json());
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));

const perfilDaQuery = async (req) => (req.query.perfil ? s.buscarPerfil(db, String(req.query.perfil)) : null);

// ---- contas e perfis (RF03)
app.get('/api/stats', async (_req, res) => res.json(await s.estatisticas(db)));
app.get('/api/contas/amostra', async (_req, res) => res.json(await s.amostraContas(db)));
app.get('/api/contas/:id', async (req, res) => res.json(await s.buscarConta(db, req.params.id)));
app.post('/api/contas', async (req, res) => res.status(201).json(await s.criarConta(db, req.body)));
app.post('/api/contas/:id/perfis', async (req, res) => res.status(201).json(await s.adicionarPerfil(db, req.params.id, req.body)));
app.get('/api/perfis/:id', async (req, res) => res.json(await s.buscarPerfil(db, req.params.id)));

// ---- catálogo (RF01, RF02)
app.get('/api/generos', async (req, res) => res.json(await s.listarGeneros(db, await perfilDaQuery(req))));
app.get('/api/catalogo', async (req, res) => {
  const { texto, genero, tipo, ano, anoMin, anoMax, classificacaoMax } = req.query;
  res.json(await s.buscarTitulos(db, { texto, genero, tipo, ano, anoMin, anoMax, classificacaoMax, perfil: await perfilDaQuery(req) }));
});
app.post('/api/catalogo', async (req, res) => res.status(201).json(await s.cadastrarTitulo(db, req.body)));
app.get('/api/catalogo/:id', async (req, res) => {
  const perfil = await perfilDaQuery(req);
  const titulo = await s.obterTitulo(db, req.params.id, perfil);
  const [progresso, minhaNota] = perfil
    ? await Promise.all([s.progressoNoTitulo(db, perfil.id, titulo.id), s.notaDoPerfil(db, perfil.id, titulo.id)])
    : [[], null];
  res.json({ titulo, progresso, minhaNota });
});

// ---- progresso, continuar assistindo (RF04, RF05)
app.post('/api/progresso', async (req, res) => res.json(await s.registrarProgresso(db, req.body)));
app.get('/api/perfis/:id/continuar', async (req, res) => res.json(await s.continuarAssistindo(db, req.params.id)));

// ---- avaliações (RF06), top 10 (RF07), recomendações (RF08)
app.post('/api/avaliacoes', async (req, res) => res.json(await s.registrarAvaliacao(db, req.body)));
app.get('/api/notas/titulos', async (_req, res) => res.json(await s.notaMediaPorTitulo(db)));
app.get('/api/notas/generos', async (_req, res) => res.json(await s.notaMediaPorGenero(db)));
app.get('/api/top10', async (req, res) => res.json(await s.top10Semana(db, { perfil: await perfilDaQuery(req) })));
app.get('/api/perfis/:id/recomendacoes', async (req, res) => res.json(await s.recomendar(db, req.params.id, Number(req.query.n) || 10)));

// ---- perguntas da banca
app.get('/api/banca/1', async (req, res) => {
  const palavra = String(req.query.palavra || 'água');
  res.json({ palavra, resultado: await s.buscarTitulos(db, { texto: palavra, tipo: 'documentario', anoMin: 2016 }) });
});
app.get('/api/banca/2', async (req, res) => {
  const perfilId = String(req.query.perfil || (await s.perfilComContinuar(db)));
  res.json({ perfil: await s.buscarPerfil(db, perfilId), resultado: await s.continuarAssistindo(db, perfilId) });
});
app.get('/api/banca/3', async (_req, res) => {
  const [top10, generos] = await Promise.all([s.top10Semana(db), s.notaMediaPorGenero(db)]);
  res.json({ top10, generos });
});
app.get('/api/banca/4', async (req, res) => {
  const perfilId = String(req.query.perfil || (await s.perfilInfantilAleatorio(db)));
  const r = await s.recomendar(db, perfilId, 5);
  const ids = r.recomendacoes.map((t) => t.id);
  const sql = s.SQL_PROVA_INFANTIL.replace('= ANY ($1)', `IN (${ids.map((id) => `'${id}'`).join(', ')})`);
  res.json({ ...r, prova: { sql, improprios: await s.contarImpropriosInfantil(db, ids) } });
});

// ---- erros (códigos SQLSTATE do PostgreSQL)
const ERROS_DO_BANCO = {
  23514: [400, 'Recusado por uma regra do banco (CHECK)'], // check_violation (inclui a trigger dos 5 perfis)
  23502: [400, 'Campo obrigatório não informado'], // not_null_violation
  23503: [400, 'Referência inexistente (chave estrangeira)'], // foreign_key_violation
  23505: [409, 'Registro duplicado'], // unique_violation
  '22P02': [400, 'Valor em formato inválido'], // invalid_text_representation
};
app.use((err, _req, res, _next) => {
  if (err instanceof s.ErroNegocio) return res.status(err.status).json({ erro: err.message });
  if (ERROS_DO_BANCO[err.code]) {
    const [status, erro] = ERROS_DO_BANCO[err.code];
    // sem nome de constraint = erro lançado por trigger (ex.: "A conta … já tem 5 perfis")
    return res.status(status).json({ erro: err.constraint ? erro : err.message, regra: err.constraint, detalhes: err.detail ?? err.message });
  }
  console.error(err);
  res.status(500).json({ erro: err.message });
});

// Usa a porta 3000; se estiver ocupada por outro programa, tenta 3001, 3002…
function subir(porta, tentativas = 10) {
  const servidor = app.listen(porta);
  servidor.once('listening', () => console.log(`Maratona no ar: http://localhost:${porta}`));
  servidor.once('error', (e) => {
    if (e.code === 'EADDRINUSE' && tentativas > 0) {
      console.log(`Porta ${porta} ocupada por outro programa, tentando ${porta + 1}…`);
      subir(porta + 1, tentativas - 1);
    } else {
      console.error(`Não foi possível iniciar o servidor: ${e.message}`);
      process.exit(1);
    }
  });
}
subir(Number(process.env.PORT || 3000));
