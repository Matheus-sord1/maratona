-- ============================================================================
--  Maratona · perguntas da banca em SQL puro
--  Para rodar no pgAdmin / DBeaver (conexão: localhost:5434, banco maratona,
--  usuário maratona, senha maratona). Troque os valores marcados com ← TROQUE.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Documentários lançados depois de 2015 com uma palavra no título ou sinopse
--    (RF02 · RNF02: índice GIN catalogo_busca sobre a coluna tsvector "busca")
-- ----------------------------------------------------------------------------
SELECT id, titulo, ano,
       round(ts_rank(busca, q)::numeric, 3) AS relevancia,
       sinopse
  FROM catalogo,
       websearch_to_tsquery('portugues_sem_acento', 'água') AS q     -- ← TROQUE a palavra
 WHERE busca @@ q
   AND tipo = 'documentario'
   AND ano > 2015
 ORDER BY relevancia DESC;


-- ----------------------------------------------------------------------------
-- 2. "Continuar assistindo" de um perfil
--    (RF05 · RNF02: índice composto visualizacoes_perfil_atualizacao)
-- ----------------------------------------------------------------------------
WITH ultimo AS (                         -- o registro mais recente de cada título
  SELECT DISTINCT ON (titulo_id) *
    FROM visualizacoes
   WHERE perfil_id = 'conta_0055_p1'                                  -- ← TROQUE o perfil
   ORDER BY titulo_id, atualizado_em DESC
)
SELECT c.titulo, c.tipo,
       CASE WHEN u.concluido THEN 'T' || prox.temporada || 'E' || prox.numero || ' (próximo)'
            WHEN c.tipo = 'serie' THEN 'T' || u.temporada || 'E' || u.episodio
            ELSE '-' END                                       AS retomar_em,
       CASE WHEN u.concluido THEN 0 ELSE u.posicao_min END     AS parou_em_min,
       u.atualizado_em
  FROM ultimo u
  JOIN catalogo c ON c.id = u.titulo_id
  LEFT JOIN LATERAL (                    -- próximo episódio, se a série continua
    SELECT e.temporada, e.numero FROM episodios e
     WHERE e.titulo_id = u.titulo_id
       AND (e.temporada, e.numero) > (u.temporada, u.episodio)
     ORDER BY e.temporada, e.numero LIMIT 1
  ) prox ON TRUE
 WHERE c.tipo <> 'ao_vivo'
   AND NOT (u.concluido AND prox.numero IS NULL)   -- terminado: concluiu e não há próximo
 ORDER BY u.atualizado_em DESC;

-- (opcional) prova de que o índice composto é usado:
EXPLAIN SELECT * FROM visualizacoes
 WHERE perfil_id = 'conta_0055_p1' ORDER BY atualizado_em DESC;


-- ----------------------------------------------------------------------------
-- 3a. Top 10 da semana: perfis distintos nos últimos 7 dias (RF07)
-- ----------------------------------------------------------------------------
SELECT c.titulo, c.tipo,
       count(DISTINCT v.perfil_id) AS espectadores,
       round(sum(v.posicao_min))   AS minutos
  FROM visualizacoes v
  JOIN catalogo c ON c.id = v.titulo_id
 WHERE v.atualizado_em >= now() - interval '7 days'
 GROUP BY c.id
 ORDER BY espectadores DESC, minutos DESC
 LIMIT 10;

-- 3b. Nota média por gênero (RF06)
SELECT g.genero,
       round(avg(a.nota), 2) AS media,
       count(*)              AS avaliacoes,
       count(DISTINCT c.id)  AS titulos
  FROM avaliacoes a
  JOIN catalogo c ON c.id = a.titulo_id
 CROSS JOIN LATERAL unnest(c.generos) AS g(genero)
 GROUP BY g.genero
 ORDER BY media DESC;


-- ----------------------------------------------------------------------------
-- 4. Cinco recomendações para um perfil infantil + prova (RF03 · RF08)
-- ----------------------------------------------------------------------------
-- Perfis infantis para testar:
SELECT id, nome FROM perfis WHERE infantil ORDER BY random() LIMIT 5;

WITH perfil AS (
  SELECT 'conta_0698_p5'::text AS id                                  -- ← TROQUE o perfil
),
ranking AS (                             -- gêneros do perfil, do mais assistido ao menos (em minutos)
  SELECT g.genero,
         round(sum(m.minutos)) AS minutos,
         row_number() OVER (ORDER BY sum(m.minutos) DESC, count(*) DESC, g.genero) AS posicao
    FROM (SELECT titulo_id, sum(posicao_min) AS minutos
            FROM visualizacoes WHERE perfil_id = (SELECT id FROM perfil)
           GROUP BY titulo_id) m
    JOIN catalogo c ON c.id = m.titulo_id
   CROSS JOIN LATERAL unnest(c.generos) AS g(genero)
   GROUP BY g.genero
)
SELECT c.id, c.titulo, c.classificacao, c.generos, c.nota_media,
       r.genero AS por_causa_do_genero
  FROM catalogo c
  LEFT JOIN LATERAL (
    SELECT genero, posicao FROM ranking
     WHERE genero = ANY (c.generos) ORDER BY posicao LIMIT 1
  ) r ON TRUE
 WHERE c.id NOT IN (SELECT titulo_id FROM visualizacoes WHERE perfil_id = (SELECT id FROM perfil))
   AND NOT (c.tipo = 'ao_vivo' AND c.detalhes ->> 'status' = 'encerrado')
   AND c.classificacao <= 10                         -- perfil infantil: só Livre ou até 10 anos
 ORDER BY r.posicao NULLS LAST, c.nota_media DESC NULLS LAST, c.id
 LIMIT 5;

-- PROVA: cole os 5 ids recomendados acima. O resultado tem de ser 0.
SELECT count(*) AS improprios
  FROM catalogo
 WHERE id IN ('filme_0003', 'serie_0046', 'filme_0011', 'filme_0013', 'serie_0043')  -- ← TROQUE
   AND classificacao > 10;
