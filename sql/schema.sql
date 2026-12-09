-- ============================================================================
--  Maratona · Missão 3 · esquema do banco (PostgreSQL 18)
--  Executado por: npm run setup  (scripts/setup.js recria tudo do zero)
-- ============================================================================

-- Busca em português que ignora acentos: "agua" encontra "água".
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE TEXT SEARCH CONFIGURATION portugues_sem_acento (COPY = portuguese);
ALTER TEXT SEARCH CONFIGURATION portugues_sem_acento
  ALTER MAPPING FOR hword, hword_part, word WITH unaccent, portuguese_stem;


-- ============================================================================
--  CATÁLOGO (RF01): filmes, séries, documentários e programas ao vivo
--  numa tabela só. O que é comum a todos vira coluna; o que muda de um
--  tipo para outro fica em "detalhes" (JSONB), validado por CHECK.
-- ============================================================================
CREATE TABLE catalogo (
  id                text     PRIMARY KEY,                    -- ex.: serie_0042
  tipo              text     NOT NULL CHECK (tipo IN ('filme', 'serie', 'documentario', 'ao_vivo')),
  titulo            text     NOT NULL CHECK (titulo <> ''),
  sinopse           text     NOT NULL CHECK (length(sinopse) >= 10),
  generos           text[]   NOT NULL CHECK (cardinality(generos) >= 1),
  ano               int      NOT NULL CHECK (ano BETWEEN 1900 AND 2100),
  classificacao     int      NOT NULL CHECK (classificacao IN (0, 10, 12, 14, 16, 18)),  -- 0 = Livre
  elenco            text[]   NOT NULL DEFAULT '{}',
  detalhes          jsonb    NOT NULL DEFAULT '{}',          -- atributos próprios do tipo

  -- cache da nota média, mantido pela trigger de avaliacoes (RF06)
  nota_media        numeric(3, 2),
  total_avaliacoes  int      NOT NULL DEFAULT 0,

  -- RF02: texto pesquisável; título (peso A) vale mais que sinopse (peso B)
  busca tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('portugues_sem_acento', titulo), 'A') ||
    setweight(to_tsvector('portugues_sem_acento', sinopse), 'B')
  ) STORED,

  -- RF01: cada tipo é obrigado a ter os seus próprios atributos.
  -- COALESCE(…, false): campo ausente dá NULL, e um CHECK com NULL deixaria passar.
  CONSTRAINT detalhes_do_tipo CHECK (COALESCE(
    CASE tipo
      WHEN 'filme' THEN
            jsonb_typeof(detalhes -> 'duracao_min') = 'number'
        AND jsonb_typeof(detalhes -> 'diretor') = 'string'
      WHEN 'documentario' THEN
            jsonb_typeof(detalhes -> 'duracao_min') = 'number'
        AND jsonb_typeof(detalhes -> 'tema') = 'string'
      WHEN 'ao_vivo' THEN
            jsonb_typeof(detalhes -> 'inicio') = 'string'
        AND jsonb_typeof(detalhes -> 'duracao_prevista_min') = 'number'
        AND jsonb_typeof(detalhes -> 'canal') = 'string'
        AND detalhes ->> 'status' IN ('agendado', 'ao_vivo', 'encerrado')
      WHEN 'serie' THEN TRUE                                -- temporadas/episódios: tabela abaixo
    END, false)
  )
);

-- Temporadas e episódios de cada série
CREATE TABLE episodios (
  titulo_id    text  NOT NULL REFERENCES catalogo (id) ON DELETE CASCADE,
  temporada    int   NOT NULL CHECK (temporada >= 1),
  numero       int   NOT NULL CHECK (numero >= 1),
  titulo       text  NOT NULL,
  duracao_min  int   NOT NULL CHECK (duracao_min >= 1),
  PRIMARY KEY (titulo_id, temporada, numero)
);

-- RNF02: índice da busca por texto (GIN sobre o tsvector)
CREATE INDEX catalogo_busca      ON catalogo USING gin (busca);
-- filtro por gênero (recomendação) e por tipo + ano
CREATE INDEX catalogo_generos    ON catalogo USING gin (generos);
CREATE INDEX catalogo_tipo_ano   ON catalogo (tipo, ano DESC);

-- RF03: o que um perfil infantil pode ver (Livre ou até 10 anos)
CREATE VIEW catalogo_infantil AS
  SELECT * FROM catalogo WHERE classificacao <= 10;


-- ============================================================================
--  CONTAS E PERFIS (RF03, RNF01)
-- ============================================================================
CREATE TABLE contas (
  id         text         PRIMARY KEY,                      -- ex.: conta_0698
  dono_nome  text         NOT NULL CHECK (length(dono_nome) >= 2),
  email      text         NOT NULL UNIQUE CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  plano      text         NOT NULL CHECK (plano IN ('basico', 'padrao', 'premium')),
  criada_em  timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE perfis (
  id        text     PRIMARY KEY,                           -- ex.: conta_0698_p5
  conta_id  text     NOT NULL REFERENCES contas (id) ON DELETE CASCADE,
  nome      text     NOT NULL CHECK (length(nome) BETWEEN 1 AND 30),
  infantil  boolean  NOT NULL,
  avatar    text     NOT NULL DEFAULT '🙂'
);
CREATE INDEX perfis_conta ON perfis (conta_id);

-- RF03: no máximo 5 perfis por conta.
-- A trigger trava a linha da conta (FOR UPDATE) antes de contar, então dois
-- cadastros ao mesmo tempo não conseguem passar juntos do limite.
CREATE FUNCTION limitar_cinco_perfis() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM contas WHERE id = NEW.conta_id FOR UPDATE;
  IF (SELECT count(*) FROM perfis WHERE conta_id = NEW.conta_id) >= 5 THEN
    RAISE EXCEPTION 'A conta % já tem 5 perfis (máximo permitido)', NEW.conta_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER max_cinco_perfis
  BEFORE INSERT OR UPDATE OF conta_id ON perfis
  FOR EACH ROW EXECUTE FUNCTION limitar_cinco_perfis();


-- ============================================================================
--  VISUALIZAÇÕES (RF04, RF05, RF07, RF08): progresso de cada perfil
--  em cada filme ou episódio. Referencia perfil e título.
-- ============================================================================
CREATE TABLE visualizacoes (
  id             bigint        GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  perfil_id      text          NOT NULL REFERENCES perfis (id) ON DELETE CASCADE,
  titulo_id      text          NOT NULL REFERENCES catalogo (id),
  temporada      int,                                        -- NULL para filme/doc/ao vivo
  episodio       int,
  posicao_min    numeric(7, 1) NOT NULL CHECK (posicao_min >= 0),
  duracao_min    int           NOT NULL CHECK (duracao_min >= 1),
  concluido      boolean       NOT NULL DEFAULT false,
  iniciado_em    timestamptz   NOT NULL DEFAULT now(),
  atualizado_em  timestamptz   NOT NULL DEFAULT now(),

  CHECK ((temporada IS NULL) = (episodio IS NULL)),
  CHECK (posicao_min <= duracao_min),
  -- o episódio precisa existir (para filmes os dois são NULL e a regra não se aplica)
  FOREIGN KEY (titulo_id, temporada, episodio) REFERENCES episodios (titulo_id, temporada, numero),
  -- RF04: um único registro por perfil + título + episódio → base do upsert
  CONSTRAINT progresso_unico UNIQUE NULLS NOT DISTINCT (perfil_id, titulo_id, temporada, episodio)
);

-- RNF02: índice composto por perfil e data de atualização ("continuar assistindo")
CREATE INDEX visualizacoes_perfil_atualizacao ON visualizacoes (perfil_id, atualizado_em DESC);
-- RF07: top 10 filtra pelos últimos 7 dias
CREATE INDEX visualizacoes_atualizacao ON visualizacoes (atualizado_em DESC);


-- ============================================================================
--  AVALIAÇÕES (RF06, RNF01): nota de 1 a 5. Referencia perfil e título.
-- ============================================================================
CREATE TABLE avaliacoes (
  perfil_id      text         NOT NULL REFERENCES perfis (id) ON DELETE CASCADE,
  titulo_id      text         NOT NULL REFERENCES catalogo (id),
  nota           smallint     NOT NULL CHECK (nota BETWEEN 1 AND 5),
  criada_em      timestamptz  NOT NULL DEFAULT now(),
  atualizada_em  timestamptz,
  PRIMARY KEY (perfil_id, titulo_id)                         -- uma nota por perfil em cada título
);
CREATE INDEX avaliacoes_titulo ON avaliacoes (titulo_id);

-- RF06: mantém a média em cache no catálogo sempre que uma nota muda
CREATE FUNCTION atualizar_nota_media() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  alvo text := COALESCE(NEW.titulo_id, OLD.titulo_id);
BEGIN
  UPDATE catalogo c
     SET nota_media = a.media, total_avaliacoes = a.total
    FROM (SELECT round(avg(nota), 2) AS media, count(*) AS total
            FROM avaliacoes WHERE titulo_id = alvo) a
   WHERE c.id = alvo;
  RETURN NULL;
END $$;

CREATE TRIGGER nota_media
  AFTER INSERT OR UPDATE OR DELETE ON avaliacoes
  FOR EACH ROW EXECUTE FUNCTION atualizar_nota_media();
