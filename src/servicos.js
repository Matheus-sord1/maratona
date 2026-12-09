// Regras de negócio da Maratona: cada função atende um requisito do cartão.
// Todas as consultas são SQL (PostgreSQL) com parâmetros $1, $2…; o texto
// digitado pelo usuário nunca é colado dentro do SQL (evita SQL injection).
import { IDADE_MAX_INFANTIL, MAX_PERFIS } from './regras.js';
import { transacao } from './db.js';

export class ErroNegocio extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem);
    this.status = status;
  }
}

// ---------------------------------------------------------------- apoio

/** RF03: condição de idade. Perfil infantil só enxerga Livre (0) ou até 10 anos. */
export const filtroIdade = (perfil, tabela = 'c') =>
  (perfil?.infantil ? `${tabela}.classificacao <= ${IDADE_MAX_INFANTIL}` : 'TRUE');

const CAMPOS_TITULO = `c.id, c.tipo, c.titulo, c.sinopse, c.generos, c.ano, c.classificacao,
  c.elenco, c.detalhes, c.nota_media, c.total_avaliacoes`;

/** Junta as colunas comuns com os atributos próprios do tipo (coluna JSONB "detalhes"). */
function montarTitulo({ detalhes, nota_media, total_avaliacoes, ...colunas }) {
  return {
    ...colunas,
    ...detalhes,
    avaliacao: total_avaliacoes ? { media: nota_media, total: total_avaliacoes } : null,
  };
}

const COLUNAS_CATALOGO = ['id', 'tipo', 'titulo', 'sinopse', 'generos', 'ano', 'classificacao', 'elenco', 'detalhes'];
const COLUNAS_EPISODIOS = ['titulo_id', 'temporada', 'numero', 'titulo', 'duracao_min'];

/** Separa um título "inteiro" (como em src/dados/titulos.js) em linha do catálogo + episódios. */
export function separarTitulo(t) {
  const { temporadas = [], avaliacao, ...campos } = t;
  const linha = { elenco: [], detalhes: {} };
  for (const [campo, valor] of Object.entries(campos)) {
    if (COLUNAS_CATALOGO.includes(campo)) linha[campo] = valor;
    else linha.detalhes[campo] = valor; // duracao_min, diretor, tema, canal, inicio, status…
  }
  const episodios = temporadas.flatMap((temp) => temp.episodios.map((e) => ({
    titulo_id: t.id, temporada: temp.numero, numero: e.numero, titulo: e.titulo, duracao_min: e.duracao_min,
  })));
  return { linha, episodios };
}

/** Insere várias linhas de uma vez: o array vira JSON e o Postgres o converte em linhas da tabela. */
export async function inserirLote(db, tabela, colunas, linhas) {
  if (!linhas.length) return;
  const lista = colunas.join(', ');
  await db.query(
    `INSERT INTO ${tabela} (${lista})
     SELECT ${lista} FROM json_populate_recordset(NULL::${tabela}, $1)`,
    [JSON.stringify(linhas)],
  );
}
export const lote = { catalogo: COLUNAS_CATALOGO, episodios: COLUNAS_EPISODIOS };

// ---------------------------------------------------------------- contas e perfis (RF03)

export async function buscarPerfil(db, perfilId) {
  const { rows: [perfil] } = await db.query(
    'SELECT id, nome, infantil, avatar, conta_id FROM perfis WHERE id = $1',
    [perfilId],
  );
  if (!perfil) throw new ErroNegocio(`Perfil ${perfilId} não encontrado`, 404);
  return perfil;
}

/** Contas com a lista de perfis de cada uma (json_agg monta o array). */
async function contasPorId(db, ids) {
  const { rows } = await db.query(`
    SELECT c.id, c.dono_nome, c.email, c.plano, c.criada_em,
           COALESCE(json_agg(json_build_object('id', p.id, 'nome', p.nome, 'infantil', p.infantil, 'avatar', p.avatar)
                    ORDER BY p.id) FILTER (WHERE p.id IS NOT NULL), '[]') AS perfis
      FROM contas c
      LEFT JOIN perfis p ON p.conta_id = c.id
     WHERE c.id = ANY ($1)
     GROUP BY c.id`, [ids]);
  return ids.map((id) => rows.find((c) => c.id === id)).filter(Boolean);
}

export async function buscarConta(db, contaId) {
  const [conta] = await contasPorId(db, [contaId]);
  if (!conta) throw new ErroNegocio(`Conta ${contaId} não encontrada`, 404);
  return conta;
}

export async function criarConta(db, { nome, email, plano = 'padrao', perfis = [] }) {
  if (!perfis.length) perfis = [{ nome: nome?.split(' ')[0] || 'Principal', infantil: false }];
  if (perfis.length > MAX_PERFIS) throw new ErroNegocio(`Uma conta pode ter no máximo ${MAX_PERFIS} perfis`);
  const id = `conta_${Date.now().toString(36)}`;
  await transacao(db, async (c) => {
    await c.query('INSERT INTO contas (id, dono_nome, email, plano) VALUES ($1, $2, $3, $4)', [id, nome, email, plano]);
    for (const [i, p] of perfis.entries()) {
      await c.query(
        'INSERT INTO perfis (id, conta_id, nome, infantil, avatar) VALUES ($1, $2, $3, $4, $5)',
        [`${id}_p${i + 1}`, id, p.nome, Boolean(p.infantil), p.avatar || '🙂'],
      );
    }
  });
  return buscarConta(db, id);
}

/** Adiciona perfil. Quem barra o 6º perfil é a trigger max_cinco_perfis, dentro do banco. */
export async function adicionarPerfil(db, contaId, { nome, infantil = false, avatar = '🙂' }) {
  await buscarConta(db, contaId); // 404 se a conta não existir
  const perfil = { id: `${contaId}_p${Date.now().toString(36)}`, nome, infantil: Boolean(infantil), avatar };
  await db.query(
    'INSERT INTO perfis (id, conta_id, nome, infantil, avatar) VALUES ($1, $2, $3, $4, $5)',
    [perfil.id, contaId, perfil.nome, perfil.infantil, perfil.avatar],
  );
  return perfil;
}

export async function amostraContas(db, qtd = 6) {
  // metade da amostra com perfil infantil, para a demonstração
  const { rows } = await db.query(`
    WITH com_infantil AS (
      SELECT c.id FROM contas c
       WHERE EXISTS (SELECT 1 FROM perfis p WHERE p.conta_id = c.id AND p.infantil)
         AND (SELECT count(*) FROM perfis p WHERE p.conta_id = c.id) >= 3
       ORDER BY random() LIMIT $1
    ), outras AS (
      SELECT id FROM contas WHERE id NOT IN (SELECT id FROM com_infantil)
       ORDER BY random() LIMIT $2
    )
    SELECT id FROM com_infantil UNION ALL SELECT id FROM outras`,
  [Math.ceil(qtd / 2), Math.floor(qtd / 2)]);
  return contasPorId(db, rows.map((r) => r.id));
}

// ---------------------------------------------------------------- catálogo (RF01, RF02)

export async function cadastrarTitulo(db, titulo) {
  const { linha, episodios } = separarTitulo(titulo);
  if (linha.tipo === 'serie' && !episodios.length) {
    throw new ErroNegocio('Uma série precisa de pelo menos uma temporada com episódios');
  }
  await transacao(db, async (c) => {
    await inserirLote(c, 'catalogo', COLUNAS_CATALOGO, [linha]); // o CHECK detalhes_do_tipo valida
    await inserirLote(c, 'episodios', COLUNAS_EPISODIOS, episodios);
  });
  return obterTitulo(db, linha.id);
}

async function temporadasDa(db, tituloId) {
  const { rows } = await db.query(
    'SELECT temporada, numero, titulo, duracao_min FROM episodios WHERE titulo_id = $1 ORDER BY temporada, numero',
    [tituloId],
  );
  const temporadas = [];
  for (const { temporada, ...ep } of rows) {
    if (temporadas.at(-1)?.numero !== temporada) temporadas.push({ numero: temporada, episodios: [] });
    temporadas.at(-1).episodios.push(ep);
  }
  return temporadas;
}

export async function obterTitulo(db, tituloId, perfil) {
  const { rows: [linha] } = await db.query(`SELECT ${CAMPOS_TITULO} FROM catalogo c WHERE c.id = $1`, [tituloId]);
  if (!linha) throw new ErroNegocio(`Título ${tituloId} não encontrado`, 404);
  if (perfil?.infantil && linha.classificacao > IDADE_MAX_INFANTIL) {
    throw new ErroNegocio('Título não disponível para perfil infantil', 403);
  }
  const titulo = montarTitulo(linha);
  if (titulo.tipo === 'serie') titulo.temporadas = await temporadasDa(db, tituloId);
  return titulo;
}

/** RF02: busca por texto (título + sinopse) com filtros de gênero, ano, tipo e classificação. */
export async function buscarTitulos(db, { texto, genero, tipo, ano, anoMin, anoMax, classificacaoMax, perfil, limite = 40 } = {}) {
  const params = [];
  const p = (valor) => { params.push(valor); return `$${params.length}`; };
  const onde = [filtroIdade(perfil)];
  let relevancia = 'NULL::real';
  let ordem = 'c.ano DESC, c.titulo';

  if (texto) {
    const consulta = `websearch_to_tsquery('portugues_sem_acento', ${p(String(texto))})`;
    onde.push(`c.busca @@ ${consulta}`); // usa o índice GIN catalogo_busca
    relevancia = `ts_rank(c.busca, ${consulta})`;
    ordem = 'relevancia DESC, c.titulo';
  }
  if (genero) onde.push(`c.generos @> ARRAY[${p(String(genero))}::text]`);
  if (tipo) onde.push(`c.tipo = ${p(String(tipo))}`);
  if (ano) onde.push(`c.ano = ${p(Number(ano))}`);
  else {
    if (anoMin) onde.push(`c.ano >= ${p(Number(anoMin))}`);
    if (anoMax) onde.push(`c.ano <= ${p(Number(anoMax))}`);
  }
  if (classificacaoMax !== undefined && classificacaoMax !== null && classificacaoMax !== '') {
    onde.push(`c.classificacao <= ${p(Number(classificacaoMax))}`);
  }

  const { rows } = await db.query(`
    SELECT ${CAMPOS_TITULO}, ${relevancia} AS relevancia
      FROM catalogo c
     WHERE ${onde.join(' AND ')}
     ORDER BY ${ordem}
     LIMIT ${p(Number(limite))}`, params);
  return rows.map(montarTitulo);
}

export async function listarGeneros(db, perfil) {
  const { rows } = await db.query(
    `SELECT DISTINCT unnest(c.generos) AS genero FROM catalogo c WHERE ${filtroIdade(perfil)}`,
  );
  return rows.map((r) => r.genero).sort((a, b) => a.localeCompare(b, 'pt'));
}

// ---------------------------------------------------------------- progresso (RF04, RF05)

/** RF04: upsert do progresso. Um registro por perfil + título + (temporada, episódio). */
export async function registrarProgresso(db, { perfilId, tituloId, temporada = null, episodio = null, posicaoMin }) {
  const perfil = await buscarPerfil(db, perfilId);
  const titulo = await obterTitulo(db, tituloId, perfil);

  let duracao;
  if (titulo.tipo === 'serie') {
    temporada = Number(temporada);
    episodio = Number(episodio);
    if (!temporada || !episodio) throw new ErroNegocio('Para séries informe temporada e episódio');
    duracao = titulo.temporadas.find((t) => t.numero === temporada)?.episodios.find((e) => e.numero === episodio)?.duracao_min;
  } else {
    temporada = null;
    episodio = null;
    duracao = titulo.duracao_min ?? titulo.duracao_prevista_min;
  }
  if (!duracao) throw new ErroNegocio(`Episódio T${temporada}E${episodio} não existe em ${titulo.titulo}`);

  const posicao = Math.max(0, Math.min(Number(posicaoMin) || 0, duracao));
  const concluido = posicao >= duracao * 0.95; // créditos finais contam como "terminou"

  // ON CONFLICT: se já existe registro desse perfil+título+episódio, atualiza; senão, insere.
  const { rows: [r] } = await db.query(`
    INSERT INTO visualizacoes (perfil_id, titulo_id, temporada, episodio, posicao_min, duracao_min, concluido)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT ON CONSTRAINT progresso_unico DO UPDATE
       SET posicao_min   = EXCLUDED.posicao_min,
           duracao_min   = EXCLUDED.duracao_min,
           concluido     = EXCLUDED.concluido,
           atualizado_em = now()
    RETURNING (xmax = 0) AS inserido`, // xmax = 0 → a linha acabou de ser inserida
  [perfilId, tituloId, temporada, episodio, posicao, duracao, concluido]);

  return {
    operacao: r.inserido ? 'inserido' : 'atualizado',
    perfil_id: perfilId, titulo_id: tituloId, temporada, episodio,
    posicao_min: posicao, duracao_min: duracao, concluido,
  };
}

/**
 * RF05: "continuar assistindo". Títulos iniciados e não terminados, do mais recente ao mais antigo.
 * O WHERE perfil_id usa o índice composto (perfil_id, atualizado_em DESC).
 * Série só está terminada quando o último episódio foi concluído; se o episódio
 * visto por último acabou, sugere o próximo.
 */
export async function continuarAssistindo(db, perfilId, limite = 20) {
  const { rows } = await db.query(`
    WITH ultimo AS (                        -- o registro mais recente de cada título
      SELECT DISTINCT ON (v.titulo_id) v.*
        FROM visualizacoes v
       WHERE v.perfil_id = $1
       ORDER BY v.titulo_id, v.atualizado_em DESC
    )
    SELECT ${CAMPOS_TITULO},
           u.temporada, u.episodio, u.posicao_min, u.duracao_min, u.concluido, u.atualizado_em,
           atual.titulo     AS titulo_episodio,
           prox.temporada   AS prox_temporada,
           prox.numero      AS prox_episodio,
           prox.titulo      AS prox_titulo,
           prox.duracao_min AS prox_duracao
      FROM ultimo u
      JOIN catalogo c ON c.id = u.titulo_id
      LEFT JOIN episodios atual
             ON (atual.titulo_id, atual.temporada, atual.numero) = (u.titulo_id, u.temporada, u.episodio)
      LEFT JOIN LATERAL (                   -- próximo episódio da série, se existir
        SELECT e.temporada, e.numero, e.titulo, e.duracao_min
          FROM episodios e
         WHERE e.titulo_id = u.titulo_id
           AND (e.temporada, e.numero) > (u.temporada, u.episodio)
         ORDER BY e.temporada, e.numero
         LIMIT 1
      ) prox ON TRUE
     WHERE c.tipo <> 'ao_vivo'
       AND NOT (u.concluido AND prox.numero IS NULL)   -- terminado: concluiu e não há próximo
     ORDER BY u.atualizado_em DESC
     LIMIT $2`, [perfilId, Number(limite)]);

  return rows.map((l) => {
    const {
      temporada, episodio, posicao_min, duracao_min, concluido, atualizado_em, titulo_episodio,
      prox_temporada, prox_episodio, prox_titulo, prox_duracao, ...colunas
    } = l;
    const retomar = concluido
      ? { temporada: prox_temporada, episodio: prox_episodio, titulo_episodio: prox_titulo, posicao_min: 0, duracao_min: prox_duracao, proximo: true }
      : { temporada, episodio, titulo_episodio, posicao_min, duracao_min };
    return { titulo: montarTitulo(colunas), retomar, atualizado_em };
  });
}

/** Progresso do perfil em cada episódio/título (usado no detalhe do título). */
export async function progressoNoTitulo(db, perfilId, tituloId) {
  const { rows } = await db.query(
    `SELECT temporada, episodio, posicao_min, duracao_min, concluido
       FROM visualizacoes WHERE perfil_id = $1 AND titulo_id = $2`,
    [perfilId, tituloId],
  );
  return rows;
}

// ---------------------------------------------------------------- avaliações (RF06)

/** RF06: registra (ou troca) a nota. A trigger nota_media recalcula a média do título. */
export async function registrarAvaliacao(db, { perfilId, tituloId, nota }) {
  nota = Number(nota);
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) throw new ErroNegocio('A nota deve ser um inteiro de 1 a 5');
  const perfil = await buscarPerfil(db, perfilId);
  await obterTitulo(db, tituloId, perfil);

  const { rows: [r] } = await db.query(`
    INSERT INTO avaliacoes (perfil_id, titulo_id, nota) VALUES ($1, $2, $3)
    ON CONFLICT (perfil_id, titulo_id) DO UPDATE
       SET nota = EXCLUDED.nota, atualizada_em = now()
    RETURNING (xmax = 0) AS inserida`, [perfilId, tituloId, nota]);

  const { rows: [c] } = await db.query('SELECT nota_media, total_avaliacoes FROM catalogo WHERE id = $1', [tituloId]);
  return {
    operacao: r.inserida ? 'inserida' : 'atualizada',
    nota,
    avaliacao: { media: c.nota_media, total: c.total_avaliacoes },
  };
}

export async function notaDoPerfil(db, perfilId, tituloId) {
  const { rows: [a] } = await db.query('SELECT nota FROM avaliacoes WHERE perfil_id = $1 AND titulo_id = $2', [perfilId, tituloId]);
  return a?.nota ?? null;
}

/** RF06: nota média de cada título, calculada direto da tabela avaliacoes. */
export async function notaMediaPorTitulo(db, { limite = 50 } = {}) {
  const { rows } = await db.query(`
    SELECT a.titulo_id, c.titulo, c.tipo,
           round(avg(a.nota), 2) AS media,
           count(*)              AS avaliacoes
      FROM avaliacoes a
      JOIN catalogo c ON c.id = a.titulo_id
     GROUP BY a.titulo_id, c.titulo, c.tipo
     ORDER BY media DESC, avaliacoes DESC
     LIMIT $1`, [Number(limite)]);
  return rows;
}

/**
 * RF06: nota média por gênero. unnest() abre o array de gêneros: um título de
 * "drama" e "policial" conta nos dois. A média é sobre todas as notas do gênero.
 */
export async function notaMediaPorGenero(db) {
  const { rows } = await db.query(`
    SELECT g.genero,
           round(avg(a.nota), 2)  AS media,
           count(*)               AS avaliacoes,
           count(DISTINCT c.id)   AS titulos
      FROM avaliacoes a
      JOIN catalogo c ON c.id = a.titulo_id
     CROSS JOIN LATERAL unnest(c.generos) AS g(genero)
     GROUP BY g.genero
     ORDER BY media DESC, g.genero`);
  return rows;
}

// ---------------------------------------------------------------- top 10 (RF07)

/** RF07: top 10 dos últimos 7 dias, contando perfis distintos que assistiram cada título. */
export async function top10Semana(db, { perfil } = {}) {
  const { rows } = await db.query(`
    SELECT ${CAMPOS_TITULO},
           count(DISTINCT v.perfil_id)  AS espectadores,
           round(sum(v.posicao_min))    AS minutos
      FROM visualizacoes v
      JOIN catalogo c ON c.id = v.titulo_id
     WHERE v.atualizado_em >= now() - interval '7 days'
       AND ${filtroIdade(perfil)}
     GROUP BY c.id
     ORDER BY espectadores DESC, minutos DESC
     LIMIT 10`);
  return rows.map(({ espectadores, minutos, ...colunas }, i) => ({
    posicao: i + 1, titulo: montarTitulo(colunas), espectadores, minutos,
  }));
}

// ---------------------------------------------------------------- recomendações (RF08)

// Gêneros que o perfil assiste, do mais para o menos assistido (em minutos).
const CTE_RANKING_GENEROS = `
  ranking AS (
    SELECT g.genero,
           round(sum(m.minutos)) AS minutos,
           count(*)              AS titulos,
           row_number() OVER (ORDER BY sum(m.minutos) DESC, count(*) DESC, g.genero) AS posicao
      FROM (SELECT titulo_id, sum(posicao_min) AS minutos
              FROM visualizacoes WHERE perfil_id = $1
             GROUP BY titulo_id) m
      JOIN catalogo c ON c.id = m.titulo_id
     CROSS JOIN LATERAL unnest(c.generos) AS g(genero)
     GROUP BY g.genero
  )`;

/**
 * RF08: títulos do gênero mais assistido pelo perfil que ele ainda não viu,
 * ordenados pela nota. Se faltar, completa com o 2º, 3º… gênero e depois com
 * os mais bem avaliados. O filtro de idade está dentro da própria consulta.
 */
export async function recomendar(db, perfilId, n = 10) {
  const perfil = await buscarPerfil(db, perfilId);

  const { rows: ranking } = await db.query(
    `WITH ${CTE_RANKING_GENEROS} SELECT genero, minutos, titulos FROM ranking ORDER BY posicao`,
    [perfilId],
  );
  const { rows: [{ vistos }] } = await db.query(
    'SELECT count(DISTINCT titulo_id) AS vistos FROM visualizacoes WHERE perfil_id = $1',
    [perfilId],
  );

  const { rows } = await db.query(`
    WITH ${CTE_RANKING_GENEROS}
    SELECT ${CAMPOS_TITULO}, r.genero AS genero_motivo, r.posicao
      FROM catalogo c
      LEFT JOIN LATERAL (                       -- o gênero mais bem colocado deste título
        SELECT genero, posicao FROM ranking
         WHERE genero = ANY (c.generos)
         ORDER BY posicao LIMIT 1
      ) r ON TRUE
     WHERE c.id NOT IN (SELECT titulo_id FROM visualizacoes WHERE perfil_id = $1)  -- ainda não viu
       AND NOT (c.tipo = 'ao_vivo' AND c.detalhes ->> 'status' = 'encerrado')
       AND ${filtroIdade(perfil)}                                                  -- RF03
     ORDER BY r.posicao NULLS LAST, c.nota_media DESC NULLS LAST, c.id
     LIMIT $2`, [perfilId, Number(n)]);

  const recomendacoes = rows.map(({ genero_motivo, posicao, ...colunas }) => ({
    ...montarTitulo(colunas),
    motivo: posicao === 1 ? `Seu gênero mais assistido: ${genero_motivo}`
      : genero_motivo ? `Porque você também assiste ${genero_motivo}`
        : 'Bem avaliado na Maratona',
  }));

  return { perfil, generoFavorito: ranking[0]?.genero ?? null, rankingGeneros: ranking, jaVistos: vistos, recomendacoes };
}

/** Prova para a banca: quantos dos títulos informados são impróprios para perfil infantil? */
export const SQL_PROVA_INFANTIL = `SELECT count(*) FROM catalogo WHERE id = ANY ($1) AND classificacao > ${IDADE_MAX_INFANTIL}`;

export async function contarImpropriosInfantil(db, tituloIds) {
  const { rows: [r] } = await db.query(SQL_PROVA_INFANTIL, [tituloIds]);
  return r.count;
}

// ---------------------------------------------------------------- apoio à banca / apresentação

export async function perfilComContinuar(db) {
  const { rows } = await db.query(
    'SELECT perfil_id FROM visualizacoes WHERE NOT concluido ORDER BY random() LIMIT 15',
  );
  for (const { perfil_id: id } of rows) {
    if ((await continuarAssistindo(db, id, 1)).length) return id;
  }
  return null;
}

export async function perfilInfantilAleatorio(db) {
  const { rows: [p] } = await db.query('SELECT id FROM perfis WHERE infantil ORDER BY random() LIMIT 1');
  return p?.id ?? null;
}

export async function estatisticas(db) {
  const { rows: [totais] } = await db.query(`
    SELECT (SELECT count(*) FROM catalogo)               AS catalogo,
           (SELECT count(*) FROM contas)                 AS contas,
           (SELECT count(*) FROM perfis)                 AS perfis,
           (SELECT count(*) FROM perfis WHERE infantil)  AS "perfisInfantis",
           (SELECT count(*) FROM visualizacoes)          AS visualizacoes,
           (SELECT count(*) FROM avaliacoes)             AS avaliacoes`);
  const { rows: tipos } = await db.query(`
    SELECT tipo, count(*) AS n FROM catalogo GROUP BY tipo
     ORDER BY array_position(ARRAY['filme', 'serie', 'documentario', 'ao_vivo'], tipo)`);
  return { ...totais, porTipo: Object.fromEntries(tipos.map((t) => [t.tipo, t.n])) };
}
