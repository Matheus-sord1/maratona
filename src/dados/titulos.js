// Catálogo fictício gerado para o trabalho (43 títulos, 4 tipos).
// Cada tipo tem atributos próprios (RF01): filme → duracao_min/diretor,
// serie → temporadas[].episodios[], documentario → duracao_min/tema,
// ao_vivo → inicio/canal/status/duracao_prevista_min.
// No banco, os atributos próprios vão para a coluna JSONB "detalhes" e os
// episódios para a tabela "episodios" (ver separarTitulo em src/servicos.js).

const NOMES_EPISODIOS = [
  'O começo', 'Sem volta', 'A ponte', 'Ninguém viu', 'Linha cruzada', 'O acordo',
  'Fogo cruzado', 'A visita', 'Silêncio', 'O outro lado', 'Antes do amanhecer', 'Fim da linha',
  'Velhos amigos', 'Ponto de partida', 'A escolha', 'Sob pressão', 'Recomeço', 'O segredo',
];

function temporadas(qtdTemporadas, epsPorTemporada, duracao, nomesFixos = []) {
  let n = 0;
  return Array.from({ length: qtdTemporadas }, (_, t) => ({
    numero: t + 1,
    episodios: Array.from({ length: epsPorTemporada }, (_, e) => {
      const titulo = nomesFixos[n] ?? NOMES_EPISODIOS[(n + t * 3) % NOMES_EPISODIOS.length];
      n++;
      return { numero: e + 1, titulo, duracao_min: duracao + ((e * 7 + t * 3) % 9) - 4 };
    }),
  }));
}

export function gerarTitulos(agora = new Date()) {
  const emHoras = (h) => new Date(agora.getTime() + h * 3600_000);

  const filmes = [
    ['filme_0001', 'O Último Trem para Itaquera', 'Na última viagem do metrô antes da greve, sete desconhecidos dividem um vagão e um segredo que muda a cidade.', ['drama'], 2019, 12, 104, 'Lia Matsumoto', ['Caio Prado', 'Rita Okafor', 'Joana Lins']],
    ['filme_0002', 'Maré Vermelha', 'Uma perita da polícia federal investiga cargas desaparecidas no porto de Santos e descobre uma rede de corrupção.', ['suspense', 'policial'], 2021, 16, 117, 'Bruno Seixas', ['Helena Duarte', 'Marcos Aurélio Pinto']],
    ['filme_0003', 'Nave Capivara', 'Uma capivara curiosa constrói um foguete de sucata e leva os amigos do lago para uma aventura no espaço.', ['animação', 'aventura', 'família'], 2020, 0, 88, 'Tati Nogueira', ['vozes: Pedro Lima', 'Ana Bia']],
    ['filme_0004', 'Quarenta Graus à Sombra', 'Uma família presa num engarrafamento a caminho da praia transforma o carro em casa de veraneio.', ['comédia'], 2018, 12, 96, 'Rafael Coelho', ['Dira Paes Lima', 'Tonho Reis']],
    ['filme_0005', 'Cidade Submersa', 'Em 2071, com o nível do mar elevado, uma engenheira tenta salvar o último bairro seco de Recife.', ['ficção científica', 'drama'], 2023, 14, 128, 'Ana Muylaert Costa', ['Sofia Barros', 'Igor Antunes']],
    ['filme_0006', 'Amor em Tempo de Seca', 'Um professor e uma agrônoma se apaixonam enquanto disputam a única fonte de água de uma vila no sertão.', ['romance', 'drama'], 2016, 12, 110, 'Glória Ventura', ['Davi Moura', 'Lúcia Sampaio']],
    ['filme_0007', 'A Casa do Fim da Rua', 'Um casal compra uma casa barata no interior de Minas e descobre por que ninguém fica nela mais de uma noite.', ['terror'], 2022, 18, 99, 'Heitor Brandão', ['Bia Furtado', 'Renan Quintela']],
    ['filme_0008', 'O Pequeno Inventor', 'Um menino de nove anos cria um robô de lata para ajudar a avó na feira e vira sensação no bairro.', ['animação', 'família', 'comédia'], 2017, 0, 84, 'Tati Nogueira', ['vozes: Lucas Ventura']],
    ['filme_0009', 'Rota de Fuga', 'Um motorista de aplicativo vira testemunha de um assalto milionário e precisa atravessar a cidade em uma noite.', ['ação', 'policial'], 2024, 16, 112, 'Bruno Seixas', ['Thiago Ramos', 'Clara Vidal']],
    ['filme_0010', 'Céu de Papel', 'Uma garota que coleciona pipas tenta reunir a família separada para o festival de inverno da cidade.', ['família', 'drama'], 2015, 10, 98, 'Glória Ventura', ['Maria Flor Lins', 'Antônio Sá']],
    ['filme_0011', 'Os Guardiões da Floresta', 'Três filhotes da Mata Atlântica se unem para proteger a nascente de água que mantém a floresta viva.', ['animação', 'aventura', 'natureza'], 2022, 0, 91, 'Iara Tupinambá', ['vozes: Kauê Santos']],
    ['filme_0012', 'Sinal Fraco', 'Isolados numa estação de pesquisa na Antártida, cientistas recebem uma transmissão que não deveria existir.', ['suspense', 'ficção científica'], 2020, 14, 106, 'Heitor Brandão', ['Paula Ivo', 'Samuel Teles']],
    ['filme_0013', 'Festa Junina do Barulho', 'A quadrilha da escola está ameaçada e só uma dupla de irmãos atrapalhados pode salvar o arraial.', ['comédia', 'família'], 2019, 0, 87, 'Rafael Coelho', ['Nina Alves', 'Téo Alves']],
    ['filme_0014', 'Duelo no Sertão', 'Um ex-cangaceiro volta à cidade natal para enfrentar o coronel que tomou as terras da família.', ['ação', 'drama'], 2013, 16, 121, 'Jorge Amaral', ['Wagner Reis', 'Clarice Matos']],
    ['filme_0015', 'A Receita da Vó Lurdes', 'Dois netos disputam o caderno de receitas da avó e acabam abrindo juntos um restaurante improvável.', ['comédia', 'romance'], 2021, 10, 101, 'Lia Matsumoto', ['Júlia Barreto', 'Enzo Faria']],
    ['filme_0016', 'Ponto Cego', 'Uma delegada investiga uma série de crimes registrados apenas pelos pontos cegos das câmeras de segurança.', ['policial', 'suspense'], 2025, 18, 118, 'Ana Muylaert Costa', ['Helena Duarte', 'Otávio Leme']],
  ].map(([id, titulo, sinopse, generos, ano, classificacao, duracao_min, diretor, elenco]) => ({
    id, tipo: 'filme', titulo, sinopse, generos, ano, classificacao, duracao_min, diretor, elenco,
  }));

  const series = [
    // o exemplo do cartão
    ['serie_0042', 'Fronteira Sul', 'Na fronteira com o Paraguai, um policial rodoviário e uma contrabandista arrependida formam uma aliança perigosa.', ['drama', 'policial'], 2022, 16, temporadas(2, 6, 50, ['A ponte', 'Sem volta']), ['Rodrigo Lombardi Neto', 'Yasmin Arruda']],
    ['serie_0043', 'Turma do Quintal', 'Cinco amigos transformam o quintal de casa em um universo de aventuras a cada episódio.', ['animação', 'família'], 2020, 0, temporadas(3, 8, 22), ['vozes: Bia Lopes', 'Gui Martins']],
    ['serie_0044', 'Código Aberto', 'Uma hacker de Porto Alegre descobre que o algoritmo de uma big tech decide quem consegue emprego no país.', ['ficção científica', 'suspense'], 2023, 14, temporadas(2, 8, 45), ['Camila Pitanga Sá', 'Ravi Bento']],
    ['serie_0045', 'Pensão Dona Neide', 'Os hóspedes mais excêntricos do Rio vivem sob as regras rígidas de Dona Neide numa pensão em Copacabana.', ['comédia'], 2019, 12, temporadas(3, 10, 28), ['Neide Carvalho', 'Paulinho Serra']],
    ['serie_0046', 'Os Exploradores do Mar', 'Uma tartaruga e um peixe-palhaço percorrem o litoral brasileiro ensinando sobre o oceano.', ['animação', 'aventura', 'natureza'], 2021, 0, temporadas(2, 10, 15), ['vozes: Mel Duarte']],
    ['serie_0047', 'Plantão Noturno', 'A rotina de médicos residentes num hospital público de Belo Horizonte durante as madrugadas mais difíceis.', ['drama'], 2024, 14, temporadas(1, 10, 52), ['Marina Ruy', 'Fábio Assunção Melo']],
    ['serie_0048', 'Herdeiros do Café', 'Três gerações de uma família cafeicultora do Sul de Minas disputam a fazenda e o próprio sobrenome.', ['drama', 'romance'], 2018, 12, temporadas(3, 8, 48), ['Glória Pires Vidal', 'Caio Castro Leme']],
    ['serie_0049', 'Detetive Mirim', 'Uma menina de onze anos resolve os mistérios do condomínio com a ajuda do avô e de um cachorro farejador.', ['família', 'aventura', 'comédia'], 2022, 10, temporadas(2, 8, 25), ['Malu Prado', 'Seu Jorge Lima']],
    ['serie_0050', 'Linha de Corte', 'Um grupo de elite da polícia enfrenta uma facção que domina o sistema prisional do estado.', ['ação', 'policial'], 2025, 18, temporadas(1, 8, 47), ['Wagner Reis', 'Taís Araújo Lins']],
    ['serie_0051', 'Laboratório Maluco', 'A cientista Dra. Pipoca faz experimentos divertidos e explica ciência para crianças curiosas.', ['animação', 'família', 'ciência'], 2023, 0, temporadas(2, 12, 12), ['vozes: Lara Moraes']],
  ].map(([id, titulo, sinopse, generos, ano, classificacao, temporadasArr, elenco]) => ({
    id, tipo: 'serie', titulo, sinopse, generos, ano, classificacao, temporadas: temporadasArr, elenco,
  }));

  const documentarios = [
    ['doc_0001', 'Rios Voadores', 'Como a umidade da floresta amazônica vira chuva e abastece de água o Sudeste do Brasil.', ['natureza', 'ciência'], 2019, 0, 78, 'clima'],
    ['doc_0002', 'O Som da Periferia', 'A história do funk e do rap nas periferias de São Paulo contada por quem fez a música acontecer.', ['música', 'sociedade'], 2021, 12, 94, 'música'],
    ['doc_0003', 'Onze Contra Todos', 'O futebol de várzea paulistano e os times de bairro que resistem há mais de cinquenta anos.', ['esporte', 'história'], 2014, 10, 82, 'futebol'],
    ['doc_0004', 'Oceano de Plástico', 'Pesquisadores seguem o caminho do lixo plástico das cidades até o fundo do oceano Atlântico.', ['natureza', 'sociedade'], 2020, 0, 86, 'meio ambiente'],
    ['doc_0005', 'Do Grão à Xícara', 'A jornada do café brasileiro, da colheita nas montanhas de Minas até a xícara em Tóquio.', ['culinária', 'sociedade'], 2017, 0, 74, 'café'],
    ['doc_0006', 'Além da Órbita', 'A história do programa espacial brasileiro e dos satélites que vigiam a floresta e o clima.', ['ciência', 'história'], 2023, 0, 90, 'espaço'],
    ['doc_0007', 'Sertão Vivo', 'Um ano na caatinga acompanhando animais e famílias que convivem com a falta de água.', ['natureza'], 2012, 0, 80, 'caatinga'],
    ['doc_0008', 'Vozes da Ditadura', 'Jornalistas, artistas e ex-presos políticos relembram os anos de censura no Brasil.', ['história', 'jornalismo'], 2016, 14, 105, 'memória'],
    ['doc_0009', 'Cozinha de Rua', 'Dos acarajés de Salvador ao pastel de feira paulistano: a comida de rua que alimenta o país.', ['culinária'], 2022, 10, 70, 'gastronomia'],
    ['doc_0010', 'Pantanal: o Ciclo das Águas', 'Cheias e secas do Pantanal mostram como a água comanda a vida na maior planície alagável do mundo.', ['natureza'], 2024, 0, 88, 'natureza'],
    ['doc_0011', 'Algoritmos do Poder', 'Como dados pessoais, redes sociais e inteligência artificial passaram a influenciar eleições.', ['ciência', 'sociedade', 'jornalismo'], 2025, 12, 97, 'tecnologia'],
    ['doc_0012', 'Música do Fundo do Mar', 'Cientistas gravam o canto das baleias-jubarte no litoral da Bahia e descobrem uma nova música.', ['natureza', 'música'], 2018, 0, 76, 'oceano'],
  ].map(([id, titulo, sinopse, generos, ano, classificacao, duracao_min, tema]) => ({
    id, tipo: 'documentario', titulo, sinopse, generos, ano, classificacao, duracao_min, tema,
    diretor: 'Coletivo Maratona Docs',
  }));

  const aoVivo = [
    ['live_0001', 'Clássico Estadual: Final', 'Transmissão ao vivo da grande final do campeonato estadual de futebol, com pré e pós-jogo.', ['esporte'], 0, emHoras(26), 180, 'Maratona Esportes', 'agendado'],
    ['live_0002', 'Festival de Verão ao Vivo', 'Os principais shows do festival de música direto da praia, com bastidores e entrevistas.', ['música'], 10, emHoras(-1), 300, 'Maratona Música', 'ao_vivo'],
    ['live_0003', 'Jornal da Noite', 'Telejornal diário com as principais notícias do Brasil e do mundo, ao vivo.', ['jornalismo'], 10, emHoras(-48), 60, 'Maratona News', 'encerrado'],
    ['live_0004', 'Show de Talentos Kids', 'Crianças de todo o país mostram seus talentos em música, dança e mágica ao vivo.', ['família'], 0, emHoras(50), 120, 'Maratona Kids', 'agendado'],
    ['live_0005', 'Debate dos Candidatos', 'Debate ao vivo entre os candidatos ao governo do estado, com perguntas do público.', ['jornalismo', 'sociedade'], 12, emHoras(-72), 150, 'Maratona News', 'encerrado'],
  ].map(([id, titulo, sinopse, generos, classificacao, inicio, duracao_prevista_min, canal, status]) => ({
    id, tipo: 'ao_vivo', titulo, sinopse, generos, ano: inicio.getFullYear(), classificacao,
    inicio, duracao_prevista_min, canal, status,
  }));

  return [...filmes, ...series, ...documentarios, ...aoVivo];
}
