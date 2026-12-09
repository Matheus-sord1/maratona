// Popula o banco com dados sintéticos (RNF04):
// 43 títulos, 1000 contas, milhares de visualizações e avaliações.
// Gerador pseudoaleatório com semente fixa → mesmos dados em toda execução.
import { conectar, desconectar, transacao } from '../src/db.js';
import { gerarTitulos } from '../src/dados/titulos.js';
import { IDADE_MAX_INFANTIL } from '../src/regras.js';
import { separarTitulo, inserirLote, lote } from '../src/servicos.js';

const SEMENTE = Number(process.env.SEED || 2026);
const QTD_CONTAS = Number(process.env.CONTAS || 1000);

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(SEMENTE);
const int = (min, max) => Math.floor(rnd() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const chance = (p) => rnd() < p;
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const NOMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Larissa', 'Marcos', 'Natália', 'Otávio', 'Patrícia', 'Rafael', 'Sabrina', 'Thiago', 'Vanessa', 'William', 'Camila', 'Lucas', 'Mariana', 'Pedro', 'Juliana', 'Gustavo', 'Letícia', 'Rodrigo', 'Beatriz', 'André'];
const SOBRENOMES = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Lima', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Ferreira', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Ribeiro', 'Barbosa', 'Moura', 'Teixeira', 'Cardoso'];
const NOMES_KIDS = ['Kids', 'Pequenos', 'Davi', 'Alice', 'Theo', 'Helena', 'Miguel', 'Laura', 'Gael', 'Cecília', 'Bento', 'Maitê'];
const AVATARES = ['🦊', '🐼', '🐸', '🦁', '🐙', '🐳', '🦄', '🐯', '🐧', '🐨'];
const PLANOS = ['basico', 'padrao', 'premium'];

const agora = new Date();
const DIA = 24 * 3600_000;

// ---------- catálogo ----------
const titulos = gerarTitulos(agora);
const popularidade = Object.fromEntries(titulos.map((t) => [t.id, 1 + rnd() * 9]));
const qualidade = Object.fromEntries(titulos.map((t) => [t.id, 2.3 + rnd() * 2.5]));
const generosAdulto = [...new Set(titulos.flatMap((t) => t.generos))];
const generosKids = [...new Set(titulos.filter((t) => t.classificacao <= IDADE_MAX_INFANTIL).flatMap((t) => t.generos))];

// ---------- contas e perfis (RF03) ----------
const contas = [];
for (let i = 1; i <= QTD_CONTAS; i++) {
  const id = `conta_${String(i).padStart(4, '0')}`;
  const nome = pick(NOMES);
  const sobrenome = pick(SOBRENOMES);
  const qtdPerfis = pick([1, 2, 2, 3, 3, 3, 4, 4, 5, 5]);
  const perfis = [];
  for (let p = 1; p <= qtdPerfis; p++) {
    const infantil = p >= 2 && chance(0.22);
    perfis.push({
      id: `${id}_p${p}`,
      conta_id: id,
      nome: p === 1 ? nome : infantil ? pick(NOMES_KIDS) : pick(NOMES),
      infantil,
      avatar: pick(AVATARES),
    });
  }
  contas.push({
    id,
    dono_nome: `${nome} ${sobrenome}`,
    email: `${semAcento(nome)}.${semAcento(sobrenome)}${i}@exemplo.com`,
    plano: pick(PLANOS),
    criada_em: new Date(agora.getTime() - int(30, 900) * DIA),
    perfis,
  });
}

// ---------- visualizações (RF04) e avaliações (RF06) ----------
function escolherTitulos(perfil, generoFavorito, qtd) {
  const elegiveis = titulos.filter((t) =>
    (!perfil.infantil || t.classificacao <= IDADE_MAX_INFANTIL) &&
    !(t.tipo === 'ao_vivo' && t.status === 'agendado'));
  const escolhidos = [];
  const pool = [...elegiveis];
  while (escolhidos.length < qtd && pool.length) {
    const pesos = pool.map((t) => popularidade[t.id] * (t.generos.includes(generoFavorito) ? 5 : 1));
    let r = rnd() * pesos.reduce((a, b) => a + b, 0);
    let idx = 0;
    while ((r -= pesos[idx]) > 0) idx++;
    escolhidos.push(pool.splice(idx, 1)[0]);
  }
  return escolhidos;
}

const visualizacoes = [];
const avaliacoes = [];
const ate = (d) => new Date(Math.min(d.getTime(), agora.getTime()));

for (const conta of contas) {
  for (const perfil of conta.perfis) {
    const generoFavorito = pick(perfil.infantil ? generosKids : generosAdulto);
    const qtd = perfil.infantil ? int(1, 4) : int(1, 7);
    for (const titulo of escolherTitulos(perfil, generoFavorito, qtd)) {
      let quando = new Date(agora.getTime() - rnd() * 30 * DIA);
      const base = { perfil_id: perfil.id, titulo_id: titulo.id };

      if (titulo.tipo === 'serie') {
        const episodios = titulo.temporadas.flatMap((t) => t.episodios.map((e) => ({ temporada: t.numero, ...e })));
        const maratonou = chance(0.12);
        const vistos = maratonou ? episodios.length : int(1, Math.min(episodios.length, 10));
        for (let k = 0; k < vistos; k++) {
          const ep = episodios[k];
          const ultimo = k === vistos - 1;
          const concluido = !ultimo || maratonou || chance(0.4);
          visualizacoes.push({
            ...base,
            temporada: ep.temporada,
            episodio: ep.numero,
            posicao_min: concluido ? ep.duracao_min : int(2, ep.duracao_min - 3),
            duracao_min: ep.duracao_min,
            concluido,
            iniciado_em: ate(quando),
            atualizado_em: ate(new Date(quando.getTime() + ep.duracao_min * 60_000)),
          });
          quando = new Date(quando.getTime() + int(1, 20) * 3600_000);
        }
      } else {
        const duracao = titulo.duracao_min ?? titulo.duracao_prevista_min;
        const concluido = chance(0.55);
        visualizacoes.push({
          ...base,
          temporada: null,
          episodio: null,
          posicao_min: concluido ? duracao : int(3, duracao - 5),
          duracao_min: duracao,
          concluido,
          iniciado_em: ate(quando),
          atualizado_em: ate(new Date(quando.getTime() + int(10, duracao) * 60_000)),
        });
      }

      if (chance(0.4)) {
        const nota = Math.max(1, Math.min(5, Math.round(qualidade[titulo.id] + (rnd() - 0.5) * 2)));
        avaliacoes.push({ ...base, nota, criada_em: ate(new Date(quando.getTime() + 3600_000)) });
      }
    }
  }
}

// ---------- grava tudo numa transação só ----------
const db = conectar();
await transacao(db, async (c) => {
  const partes = titulos.map(separarTitulo); // colunas comuns + JSONB detalhes; episódios à parte
  await inserirLote(c, 'catalogo', lote.catalogo, partes.map((p) => p.linha));
  await inserirLote(c, 'episodios', lote.episodios, partes.flatMap((p) => p.episodios));
  await inserirLote(c, 'contas', ['id', 'dono_nome', 'email', 'plano', 'criada_em'], contas);
  await inserirLote(c, 'perfis', ['id', 'conta_id', 'nome', 'infantil', 'avatar'], contas.flatMap((x) => x.perfis));
  await inserirLote(c, 'visualizacoes',
    ['perfil_id', 'titulo_id', 'temporada', 'episodio', 'posicao_min', 'duracao_min', 'concluido', 'iniciado_em', 'atualizado_em'],
    visualizacoes);
  // a trigger nota_media preenche a média em cache de cada título
  await inserirLote(c, 'avaliacoes', ['perfil_id', 'titulo_id', 'nota', 'criada_em'], avaliacoes);
});

const perfis = contas.reduce((s, x) => s + x.perfis.length, 0);
const infantis = contas.reduce((s, x) => s + x.perfis.filter((p) => p.infantil).length, 0);
console.log(`Seed concluído:
  catalogo       ${titulos.length} títulos
  contas         ${contas.length} (${perfis} perfis, ${infantis} infantis)
  visualizacoes  ${visualizacoes.length}
  avaliacoes     ${avaliacoes.length}`);
await desconectar();
