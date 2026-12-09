# Maratona · Missão 3

Serviço de streaming de vídeo modelado em **PostgreSQL 18**.
O catálogo mistura filmes, séries com temporadas e episódios, documentários e transmissões ao vivo;
cada conta tem até cinco perfis (inclusive infantis); o app mostra "continuar assistindo",
top 10 da semana e recomendações.

```
maratona/
├── sql/
│   ├── schema.sql            ★ o banco: tabelas, CHECKs, chaves, triggers, índices, view
│   └── banca.sql             ★ as 4 perguntas da banca em SQL puro (para rodar no pgAdmin)
├── src/
│   ├── servicos.js           ★ todas as consultas SQL da aplicação (RF01–RF08)
│   ├── db.js                 conexão (driver pg, pool)
│   ├── banco-local.js        PostgreSQL embutido (liga/desliga com pg_ctl)
│   ├── regras.js             constantes (idade infantil, máx. de perfis)
│   └── dados/titulos.js      catálogo fictício (43 títulos)
├── scripts/
│   ├── dev.js                sobe banco + dados (se vazio) + site, num comando só
│   ├── banco.js              sobe só o banco
│   ├── setup.js              executa sql/schema.sql (recria tudo do zero)
│   ├── seed.js               gera os dados (RNF04)
│   ├── banca.js              responde as 4 perguntas da banca no terminal
│   ├── validar-schema.js     prova que o banco recusa dados inválidos (RNF01)
│   └── requisitos.js         confere RNF01, RNF02, RNF04 e RF03 no banco
├── server.js                 API REST (Express) + frontend estático
├── public/                   frontend (HTML/CSS/JS puro)
└── .dados/                   arquivos do PostgreSQL (criado ao rodar)
```

## Por que PostgreSQL (e não MongoDB)

O professor permitiu trocar o banco da missão. Trocamos o MongoDB pelo PostgreSQL por estes motivos:

1. **Domínio da equipe.** Conhecemos bem o PostgreSQL, então conseguimos explicar e defender cada
   consulta e cada decisão de modelagem. O que está sendo avaliado é a modelagem, não a ferramenta.
2. **Os dados são muito relacionados.** Conta → perfis → visualizações e avaliações, e essas duas
   apontam para os títulos. Isso é exatamente o que chaves estrangeiras e JOINs resolvem. O próprio
   cartão já pedia que visualizações e avaliações referenciassem perfil e título por id.
3. **Integridade garantida pelo banco.** `FOREIGN KEY`, `CHECK` (nota de 1 a 5), `UNIQUE` (uma nota
   por perfil e título) e transações impedem dado inconsistente, como uma avaliação de um perfil que
   não existe. No MongoDB parte disso ficaria por conta da aplicação.
4. **O que o MongoDB oferecia, o PostgreSQL também oferece.** A coluna `JSONB` guarda os atributos que
   mudam de um tipo de título para outro (como num documento); a busca textual nativa entende
   português e ignora acentos ("agua" encontra "água"); índices GIN e B-tree atendem o RNF02.
5. **Todos os requisitos continuam atendidos** (RF01 a RF08, RNF01 a RNF04), com o mesmo volume de
   dados e as mesmas 4 perguntas da banca.

| Requisito do cartão | Como era no MongoDB | Como ficou no PostgreSQL |
|---|---|---|
| RNF01 validação | `$jsonSchema` | `CHECK`, `NOT NULL`, `FOREIGN KEY`, `UNIQUE` e trigger |
| RNF02 índice de texto | índice `text` | coluna `tsvector` + índice **GIN** |
| RNF02 índice composto | `{ perfil_id: 1, atualizado_em: -1 }` | `(perfil_id, atualizado_em DESC)` |
| RF04 upsert | `updateOne(..., { upsert: true })` | `INSERT … ON CONFLICT DO UPDATE` |
| RF05 continuar assistindo | agregação `$group $first` | `DISTINCT ON (titulo_id)` |
| RF06/07/08 médias, top 10, recomendação | `$group`, `$lookup`, `$addToSet` | `AVG`, `JOIN`, `COUNT(DISTINCT)`, CTEs |
| RF03 máximo de 5 perfis | `maxItems: 5` | trigger `max_cinco_perfis` |

## Como rodar

Pré-requisito: só **Node 20+**. Não precisa de Docker nem de PostgreSQL instalado.

```bash
npm install
npm run dev          # sobe o PostgreSQL embutido, gera os dados se o banco estiver vazio e abre o site
```

O site fica em `http://localhost:3000` (se a porta estiver ocupada, ele usa 3001, 3002… e mostra o
endereço no terminal). Deixe esse terminal aberto; **Ctrl+C** desliga tudo.

Como funciona: o pacote `embedded-postgres` traz os executáveis **oficiais** do PostgreSQL 18 dentro do
`node_modules`. O projeto cria a pasta de dados com o `initdb` e liga/desliga o servidor com o `pg_ctl`
(as ferramentas oficiais), na porta **5434**. É um PostgreSQL de verdade, e os dados ficam salvos em
`.dados/`, então não somem ao desligar.

- `npm run reset` (com o `dev` rodando, em outro terminal): apaga e gera os dados de novo.
- `npm run banco`: sobe só o banco, sem o site.
- Porta 5434 ocupada? Use `$env:BANCO_PORTA=5435` antes do `npm run dev` (e nos outros comandos, no
  mesmo terminal).

### Ver o banco no pgAdmin ou DBeaver

Com o `npm run dev` rodando, crie uma conexão com:

| Campo | Valor |
|---|---|
| Host | `localhost` |
| Porta | `5434` |
| Banco | `maratona` |
| Usuário | `maratona` |
| Senha | `maratona` |

Lá aparecem as tabelas, as constraints, as triggers, os índices e a view `catalogo_infantil`.
O arquivo `sql/banca.sql` tem as 4 perguntas da banca prontas para colar e executar.

### Comandos para a apresentação

Em outro terminal, com o `npm run dev` rodando:

```bash
npm run requisitos                     # checklist RNF01 / RNF02 / RNF04 / RF03 lido do próprio banco
npm run validar                        # 14 registros inválidos recusados pelo banco
npm run banca                          # as 4 perguntas da banca, de uma vez
npm run banca -- --palavra floresta    # pergunta 1 com a palavra escolhida pela banca
npm run banca -- --pergunta 2 --perfil conta_0042_p1
npm run banca -- --pergunta 4 --infantil conta_0698_p5
```

No frontend, a aba **Banca** faz as mesmas quatro perguntas, com campo para a palavra e para o perfil,
e mostra o SQL de cada uma.

---

## Modelo de dados

```
contas 1───N perfis 1───N visualizacoes N───1 catalogo 1───N episodios
                    1───N avaliacoes    N───1 catalogo
```

| Tabela | O que guarda | Chaves |
|---|---|---|
| `catalogo` | filmes, séries, documentários e ao vivo, **numa tabela só** | PK `id` |
| `episodios` | temporadas e episódios de cada série | PK `(titulo_id, temporada, numero)`, FK → catalogo |
| `contas` | dono, e-mail e plano | PK `id`, `email` único |
| `perfis` | até 5 por conta, com `infantil` | PK `id`, FK → contas |
| `visualizacoes` | progresso de cada perfil em cada filme ou episódio | FK → perfis, catalogo e episodios; único `(perfil, título, temporada, episódio)` |
| `avaliacoes` | nota de 1 a 5 | PK `(perfil_id, titulo_id)`, FK → perfis e catalogo |
| `catalogo_infantil` (view) | só títulos Livre ou até 10 anos | — |

### catalogo: uma tabela, atributos próprios por tipo (RF01)

As colunas comuns a todos os tipos (`titulo`, `sinopse`, `generos text[]`, `ano`, `classificacao`,
`elenco text[]`) são colunas normais. O que muda de um tipo para outro fica na coluna **JSONB
`detalhes`**:

```sql
-- filme          detalhes = {"duracao_min": 88, "diretor": "Tati Nogueira"}
-- documentário   detalhes = {"duracao_min": 88, "tema": "natureza", "diretor": "..."}
-- ao vivo        detalhes = {"inicio": "2026-12-09T…", "duracao_prevista_min": 180,
--                            "canal": "Maratona Esportes", "status": "agendado"}
-- série          detalhes = {}   → temporadas e episódios na tabela episodios
```

O `CHECK detalhes_do_tipo` obriga cada tipo a ter os seus campos: um filme sem `diretor` ou um
programa ao vivo sem `canal` é recusado pelo banco, mesmo morando todos na mesma tabela.

`classificacao` usa os valores da classificação indicativa brasileira: `0` (Livre), `10`, `12`, `14`, `16`, `18`.

---

## O que fica junto e o que fica separado (RNF03)

O cartão pede para justificar o que é **embutido** e o que é **referenciado**. No PostgreSQL a mesma
pergunta vira: *o que fica dentro da linha* (colunas, arrays, JSONB) e *o que vai para uma tabela
própria com chave estrangeira*. A regra usada: fica na linha o que é pequeno, tem tamanho limitado e é
sempre lido junto; vai para tabela própria o que cresce sem limite, é escrito com frequência ou é
consultado sozinho.

### Gêneros, elenco e atributos do tipo → dentro da linha do título

- São poucos, pequenos e sempre lidos junto com o título.
- `generos` e `elenco` são arrays (`text[]`); o filtro por gênero usa o índice GIN `catalogo_generos`.
- Os atributos de cada tipo ficam em `detalhes` (JSONB), validados por `CHECK`. Isso evita uma tabela
  cheia de colunas vazias (um filme não tem `canal`, um programa ao vivo não tem `diretor`).

### Temporadas e episódios → tabela própria `episodios`

- O progresso aponta para um episódio específico: com tabela própria, a chave estrangeira
  `(titulo_id, temporada, episodio) → episodios` garante que ninguém registre progresso num episódio
  que não existe.
- A ordem dos episódios permite achar "o próximo episódio" com uma comparação de linha
  `(temporada, numero) > (…)`, usada no "continuar assistindo".

### Perfis → tabela própria `perfis`, com no máximo 5 por conta

- Visualizações e avaliações referenciam o **perfil**, então ele precisa de chave própria.
- O limite de 5 é garantido no banco pela trigger `max_cinco_perfis`, que trava a linha da conta
  (`FOR UPDATE`) antes de contar: dois cadastros ao mesmo tempo não passam juntos do limite.
- `ON DELETE CASCADE`: apagar a conta apaga os perfis junto.

### Visualizações e avaliações → tabelas próprias, referenciando perfil e título

- **Crescem sem limite.** Cada perfil gera um registro por filme e por episódio, para sempre; um título
  popular recebe milhões de notas.
- **Escrita frequente.** O player atualiza o progresso o tempo todo; cada atualização é um
  `INSERT … ON CONFLICT` numa linha pequena.
- **Consultadas por vários eixos.** Por perfil e data (continuar assistindo), por data (top 10), por
  título (média). Cada eixo tem seu índice.
- A média de cada título fica em **cache** no catálogo (`nota_media`, `total_avaliacoes`), atualizada
  pela trigger `nota_media` sempre que uma nota muda. A fonte da verdade continua sendo `avaliacoes`.

---

## Requisitos → onde estão

| Req.  | Como foi atendido | Código |
|-------|-------------------|--------|
| RF01  | Tabela única `catalogo`; colunas comuns + JSONB `detalhes`; `CHECK detalhes_do_tipo` exige os atributos de cada tipo; episódios em tabela própria | `sql/schema.sql`, `cadastrarTitulo` |
| RF02  | Coluna gerada `busca tsvector` (título peso A, sinopse peso B), configuração `portugues_sem_acento` (radical em português + `unaccent`); filtros por gênero, tipo, ano (exato ou faixa) e classificação; ordena por `ts_rank` | `buscarTitulos` |
| RF03  | Até 5 perfis (trigger `max_cinco_perfis`); perfil infantil recebe `classificacao <= 10` em **toda** consulta de catálogo (busca, detalhe, top 10, recomendação, progresso, avaliação); view `catalogo_infantil` | `adicionarPerfil`, `filtroIdade` |
| RF04  | `INSERT … ON CONFLICT ON CONSTRAINT progresso_unico DO UPDATE` com chave `perfil + título + temporada + episódio` (`UNIQUE NULLS NOT DISTINCT`, para filmes com temporada nula). Concluído = assistiu ≥ 95% | `registrarProgresso` |
| RF05  | `DISTINCT ON (titulo_id)` pega o último registro de cada título → `JOIN` catálogo → descarta os terminados → ordena por data. Série só termina no último episódio; se o episódio visto acabou, sugere o próximo | `continuarAssistindo` |
| RF06  | Upsert da nota + trigger que recalcula o cache; médias por título e por gênero (`unnest(generos)`) com `AVG … GROUP BY` | `registrarAvaliacao`, `notaMediaPorTitulo`, `notaMediaPorGenero` |
| RF07  | Visualizações dos últimos 7 dias, `COUNT(DISTINCT perfil_id)` por título, para quem maratona 10 episódios não valer por 10 pessoas | `top10Semana` |
| RF08  | Ranking dos gêneros do perfil por minutos assistidos (CTE + `row_number()`) → títulos que ele ainda não viu (`NOT IN`), do gênero mais bem colocado, ordenados por nota; filtro de idade no `WHERE` | `recomendar` |
| RNF01 | `CHECK`, `NOT NULL`, `FOREIGN KEY`, `UNIQUE` e trigger em `contas` e `avaliacoes` (e também `perfis`, `catalogo`, `visualizacoes`) | `npm run validar` |
| RNF02 | Índice GIN `catalogo_busca` (texto); índice composto `visualizacoes_perfil_atualizacao (perfil_id, atualizado_em DESC)` | `npm run requisitos`, `EXPLAIN` em `sql/banca.sql` |
| RNF03 | Seção acima | — |
| RNF04 | 43 títulos, 1.000 contas (3.185 perfis), 33.234 visualizações, 4.947 avaliações | `npm run requisitos` |

### Índices criados

| Tabela | Índice | Para quê |
|---|---|---|
| catalogo | `catalogo_busca` GIN `(busca)` | RF02, pergunta 1 |
| catalogo | `catalogo_generos` GIN `(generos)` | recomendação e filtro por gênero |
| catalogo | `catalogo_tipo_ano (tipo, ano DESC)` | filtro por tipo e ano |
| visualizacoes | `visualizacoes_perfil_atualizacao (perfil_id, atualizado_em DESC)` | RF05, histórico para RF08 |
| visualizacoes | `progresso_unico` único `(perfil_id, titulo_id, temporada, episodio)` | RF04 (chave do upsert) |
| visualizacoes | `visualizacoes_atualizacao (atualizado_em DESC)` | RF07 (janela de 7 dias) |
| avaliacoes | PK `(perfil_id, titulo_id)` | uma nota por perfil e título |
| avaliacoes | `avaliacoes_titulo (titulo_id)` | média de um título |
| contas | `email` único | login |
| perfis | `perfis_conta (conta_id)` | perfis da conta, limite de 5 |

---

## Perguntas da banca

Todas estão em `sql/banca.sql` (para o pgAdmin), em `npm run banca` (terminal) e na aba **Banca** do site.

1. **Documentários depois de 2015 com a palavra escolhida**:
   `WHERE busca @@ websearch_to_tsquery('portugues_sem_acento', '<palavra>') AND tipo = 'documentario' AND ano > 2015`.
   Palavras que funcionam bem: *água, floresta, oceano, música, café, dados, espaço, comida*.
   *Sertão Vivo* (2012) também fala de água e fica de fora pelo filtro de ano.
2. **Continuar assistindo**: `npm run banca -- --pergunta 2 --perfil <id>` ou a aba Banca.
3. **Top 10 da semana e nota média por gênero**: `npm run banca -- --pergunta 3`.
4. **5 recomendações para perfil infantil e a prova**: além de listar a classificação de cada
   recomendação, o sistema executa
   `SELECT count(*) FROM catalogo WHERE id IN (<5 ids>) AND classificacao > 10` e mostra que o
   resultado é **0**. A garantia não depende de "conferir depois": o filtro `classificacao <= 10` está
   no `WHERE` da própria consulta que gera os candidatos, então um título impróprio nunca é candidato.

---

## Decisões e limites conhecidos

- **Ids legíveis** (`serie_0042`, `conta_0698_p5`) facilitam a demonstração; em produção usaríamos
  `bigint GENERATED AS IDENTITY` ou UUID.
- **Todas as consultas usam parâmetros** (`$1`, `$2`…): o texto digitado pelo usuário nunca é colado
  dentro do SQL, o que evita SQL injection.
- **Busca textual** encontra palavras inteiras (com radical em português, sem acento), não pedaços de
  palavra. Para autocompletar e tolerância a erro de digitação, o caminho seria a extensão `pg_trgm`.
- **Top 10** conta perfis distintos na janela móvel de 7 dias; em produção seria uma
  `MATERIALIZED VIEW` atualizada de hora em hora, para não agregar a cada abertura do app.
- **Dados** são sintéticos (regra 6), gerados por `scripts/seed.js` com semente fixa: rodar de novo gera
  o mesmo banco (as datas são relativas ao momento do seed, para o "top 10 da semana" sempre ter dados).
