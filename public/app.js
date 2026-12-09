// Frontend da Maratona — SPA simples sem framework, consumindo a API em /api.
const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const estado = { perfil: null, conta: null };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(caminho, corpo) {
  const opcoes = corpo === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) };
  const r = await fetch(`/api${caminho}`, opcoes);
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || r.statusText);
  return dados;
}
const qp = (extra = {}) => {
  const p = new URLSearchParams(extra);
  if (estado.perfil) p.set('perfil', estado.perfil.id);
  return p.toString();
};

function toast(html, erro = false) {
  const el = document.createElement('div');
  el.className = `toast${erro ? ' erro' : ''}`;
  el.innerHTML = html;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4200);
}
const falhou = (e) => toast(`<b>Ops:</b> ${esc(e.message)}`, true);

// ------------------------------------------------------------------ peças visuais
const TIPO = { filme: 'Filme', serie: 'Série', documentario: 'Documentário', ao_vivo: 'Ao vivo' };
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
function fundo(t) {
  const h = hash(t.id);
  const a = h % 360;
  const b = (a + 30 + ((h >> 4) % 90)) % 360;
  return `background: radial-gradient(120% 90% at 85% 10%, hsl(${b} 70% 45% / .55), transparent 60%), linear-gradient(140deg, hsl(${a} 55% 34%), hsl(${(a + 200) % 360} 45% 12%));`;
}
const cl = (c) => `<span class="cl cl-${c}" title="${c === 0 ? 'Livre' : `Não recomendado para menores de ${c} anos`}">${c === 0 ? 'L' : c}</span>`;
const estrelas = (m) => (m ? `<span><span class="estrela">★</span> ${Number(m).toFixed(1)}</span>` : '');

function poster(t, extra = '') {
  const selo = t.tipo === 'ao_vivo' && t.status === 'ao_vivo' ? '<span class="tag tag-ao-vivo">AO VIVO</span>' : cl(t.classificacao);
  return `<div class="poster t-${t.tipo}" style="${fundo(t)}">
    <div class="canto"><span class="tipo">${TIPO[t.tipo]}</span>${selo}</div>
    <div class="poster-titulo">${esc(t.titulo)}</div>${extra}</div>`;
}
function card(t, { sub, extra = '' } = {}) {
  return `<button class="card" data-titulo="${esc(t.id)}">${poster(t, extra)}
    <div class="card-info"><span class="sec">${sub ?? esc(t.generos.join(' · '))}</span>${estrelas(t.avaliacao?.media)}</div></button>`;
}
const fileira = (titulo, req, conteudo, classe = '') => `<section class="fileira">
  <div class="fileira-topo"><h2>${titulo}</h2><span class="nota-req">${req}</span></div>
  ${conteudo || '<div class="vazio">Nada por aqui ainda.</div>'}</section>`;
const trilho = (itens, classe = '') => (itens.length ? `<div class="trilho ${classe}">${itens.join('')}</div>` : '');
const progressoTexto = (r) => `${Math.round(r.posicao_min)} de ${r.duracao_min} min`;

// ------------------------------------------------------------------ perfil
function definirPerfil(p) {
  estado.perfil = p;
  if (p) localStorage.setItem('maratona.perfil', p.id); else localStorage.removeItem('maratona.perfil');
  const chip = $('#perfil-chip');
  chip.innerHTML = p
    ? `<span class="avatar">${esc(p.avatar || '🙂')}</span><span>${esc(p.nome)}</span>${p.infantil ? '<span class="tag tag-infantil">Infantil</span>' : ''}`
    : '<span>Entrar</span>';
}
$('#perfil-chip').addEventListener('click', () => { location.hash = estado.perfil ? `#/entrar?conta=${estado.perfil.conta_id}` : '#/entrar'; });

// ------------------------------------------------------------------ telas
async function telaEntrar(params) {
  const contaId = params.get('conta');
  if (contaId) return telaPerfis(contaId);
  app.innerHTML = '<div class="entrar"><p class="carregando">Carregando contas…</p></div>';
  const contas = await api('/contas/amostra');
  app.innerHTML = `<div class="entrar">
    <div class="marca"><span class="marca-faixas"><i></i><i></i><i></i></span>MARATONA</div>
    <h1>Escolha uma conta</h1>
    <p class="sub">Amostra das 1.000 contas geradas no banco. Cada conta tem de 1 a 5 perfis.</p>
    <div class="contas">${contas.map((c) => `
      <a class="conta-card" href="#/entrar?conta=${esc(c.id)}" style="text-decoration:none">
        <strong>${esc(c.dono_nome)}</strong><small>${esc(c.id)} · plano ${esc(c.plano)} · ${c.perfis.length} perfis</small>
        <div class="mini-perfis">${c.perfis.map((p) => `<span title="${esc(p.nome)}${p.infantil ? ' (infantil)' : ''}">${esc(p.avatar)}</span>`).join('')}</div>
      </a>`).join('')}</div>
    <form class="form-inline" id="form-conta">
      <input class="campo" name="conta" placeholder="ou digite o id, ex.: conta_0042" aria-label="Id da conta" required>
      <button class="btn">Entrar</button>
      <button type="button" class="btn" id="outra-amostra">↻ Outras contas</button>
    </form></div>`;
  $('#form-conta').addEventListener('submit', (e) => { e.preventDefault(); location.hash = `#/entrar?conta=${encodeURIComponent(e.target.conta.value.trim())}`; });
  $('#outra-amostra').addEventListener('click', () => telaEntrar(new URLSearchParams()));
}

async function telaPerfis(contaId) {
  const conta = await api(`/contas/${encodeURIComponent(contaId)}`);
  estado.conta = conta;
  app.innerHTML = `<div class="entrar">
    <div class="marca"><span class="marca-faixas"><i></i><i></i><i></i></span>MARATONA</div>
    <h1>Quem está assistindo?</h1>
    <p class="sub">${esc(conta.dono_nome)} · ${esc(conta.id)} · plano ${esc(conta.plano)}</p>
    <div class="perfis">
      ${conta.perfis.map((p) => `<button class="perfil-btn" data-perfil="${esc(p.id)}">
        <span class="avatar">${esc(p.avatar || '🙂')}</span><span>${esc(p.nome)}</span>${p.infantil ? '<span class="tag tag-infantil">Infantil</span>' : ''}</button>`).join('')}
      <button class="perfil-btn novo" id="novo-perfil" title="Uma conta aceita até 5 perfis"><span class="avatar">＋</span><span>Adicionar perfil</span></button>
    </div>
    <form class="form-inline" id="form-perfil" hidden>
      <input class="campo" name="nome" placeholder="Nome do perfil" required maxlength="30">
      <label class="tag"><input type="checkbox" name="infantil"> Infantil</label>
      <button class="btn btn-primario">Criar</button>
    </form>
    <div class="linha-acoes"><a class="btn" href="#/entrar">← Trocar de conta</a></div></div>`;
  app.querySelectorAll('[data-perfil]').forEach((b) => b.addEventListener('click', () => {
    const p = conta.perfis.find((x) => x.id === b.dataset.perfil);
    definirPerfil({ ...p, conta_id: conta.id });
    location.hash = '#/inicio';
  }));
  $('#novo-perfil').addEventListener('click', () => { $('#form-perfil').hidden = false; $('#form-perfil').nome.focus(); });
  $('#form-perfil').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const p = await api(`/contas/${encodeURIComponent(conta.id)}/perfis`, { nome: e.target.nome.value, infantil: e.target.infantil.checked, avatar: '🐣' });
      toast(`Perfil <b>${esc(p.nome)}</b> criado (<code>INSERT INTO perfis</code>, limite de 5 garantido pela trigger)`);
      telaPerfis(conta.id);
    } catch (err) { falhou(err); }
  });
}

async function telaInicio() {
  app.innerHTML = '<p class="carregando">Montando sua tela…</p>';
  const id = encodeURIComponent(estado.perfil.id);
  const [continuar, top, rec] = await Promise.all([
    api(`/perfis/${id}/continuar`), api(`/top10?${qp()}`), api(`/perfis/${id}/recomendacoes?n=12`),
  ]);
  const destaque = rec.recomendacoes[0];
  const hero = destaque ? `<section class="hero">
    <div class="poster-fundo" style="${fundo(destaque)}"></div>
    <div class="hero-texto">
      <span class="motivo">${esc(destaque.motivo)}</span>
      <h1>${esc(destaque.titulo)}</h1>
      <div class="meta">${cl(destaque.classificacao)}<span>${destaque.ano}</span><span>${TIPO[destaque.tipo]}</span><span>${esc(destaque.generos.join(' · '))}</span>${estrelas(destaque.avaliacao?.media)}</div>
      <p>${esc(destaque.sinopse)}</p>
      <button class="btn btn-claro" data-titulo="${esc(destaque.id)}">▶ Assistir</button>
      <button class="btn" data-titulo="${esc(destaque.id)}">Mais informações</button>
    </div></section>` : '';

  const cardsContinuar = continuar.map(({ titulo: t, retomar: r }) => card(t, {
    sub: `<span class="retomar">${t.tipo === 'serie' ? `${r.proximo ? 'Próximo: ' : ''}T${r.temporada}:E${r.episodio}` : progressoTexto(r)}</span>`,
    extra: `<div class="barra"><i style="width:${(100 * r.posicao_min) / r.duracao_min}%"></i></div>`,
  }));
  const cardsTop = top.map((l) => `<div class="top-item"><span class="top-num">${l.posicao}</span>${card(l.titulo, { sub: `${l.espectadores} perfis na semana` })}</div>`);
  const cardsRec = rec.recomendacoes.slice(1).map((t) => card(t, { sub: esc(t.motivo) }));

  app.innerHTML = hero
    + fileira('Continuar assistindo', 'RF05 · índice (perfil_id, atualizado_em DESC)', trilho(cardsContinuar))
    + fileira('Top 10 da semana', `RF07 · perfis distintos nos últimos 7 dias${estado.perfil.infantil ? ' · filtrado para infantil' : ''}`, trilho(cardsTop, 'trilho-top'))
    + fileira(rec.generoFavorito ? `Porque você assiste ${esc(rec.generoFavorito)}` : 'Bem avaliados na Maratona', `RF08 · gênero mais assistido, sem títulos já vistos (${rec.jaVistos})`, trilho(cardsRec));
}

async function telaBuscar(params) {
  const generos = await api(`/generos?${qp()}`);
  const v = (k) => esc(params.get(k) ?? '');
  const sel = (k, val) => (params.get(k) === String(val) ? 'selected' : '');
  app.innerHTML = `<h1 class="titulo-pagina">Buscar</h1>
    <p class="sub-pagina">RF02 · busca textual do PostgreSQL (índice GIN sobre <code>tsvector</code>): <code>titulo</code> pesa mais (A) que <code>sinopse</code> (B), em português, ignorando acentos.${estado.perfil.infantil ? ' <span class="tag tag-infantil">Perfil infantil: só L e 10</span>' : ''}</p>
    <form class="filtros" id="form-busca">
      <label>Texto<input class="campo" name="texto" value="${v('texto')}" placeholder="ex.: água, floresta, polícia…"></label>
      <label>Tipo<select class="campo" name="tipo"><option value="">Todos</option>${Object.entries(TIPO).map(([k, n]) => `<option value="${k}" ${sel('tipo', k)}>${n}</option>`).join('')}</select></label>
      <label>Gênero<select class="campo" name="genero"><option value="">Todos</option>${generos.map((g) => `<option ${sel('genero', g)}>${esc(g)}</option>`).join('')}</select></label>
      <label>Ano de<input class="campo" name="anoMin" type="number" min="1900" max="2100" value="${v('anoMin')}"></label>
      <label>até<input class="campo" name="anoMax" type="number" min="1900" max="2100" value="${v('anoMax')}"></label>
      <label>Classificação até<select class="campo" name="classificacaoMax"><option value="">Qualquer</option>${[0, 10, 12, 14, 16, 18].map((c) => `<option value="${c}" ${sel('classificacaoMax', c)}>${c === 0 ? 'Livre' : `${c} anos`}</option>`).join('')}</select></label>
      <button class="btn btn-primario">Buscar</button>
    </form>
    <div id="consulta"></div><div id="resultados"><p class="carregando">Buscando…</p></div>`;
  $('#form-busca').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = new URLSearchParams([...new FormData(e.target)].filter(([, val]) => val !== ''));
    location.hash = `#/buscar?${p}`;
  });

  const filtros = Object.fromEntries([...params].filter(([, val]) => val !== ''));
  const res = await api(`/catalogo?${qp(filtros)}`);
  // mostra, de forma legível, o SQL que o servidor executou
  const onde = [];
  const txt = (v) => `'${String(v).replace(/'/g, "''")}'`;
  if (filtros.texto) onde.push(`busca @@ websearch_to_tsquery('portugues_sem_acento', ${txt(filtros.texto)})`);
  if (filtros.tipo) onde.push(`tipo = ${txt(filtros.tipo)}`);
  if (filtros.genero) onde.push(`generos @> ARRAY[${txt(filtros.genero)}]`);
  if (filtros.anoMin) onde.push(`ano >= ${+filtros.anoMin}`);
  if (filtros.anoMax) onde.push(`ano <= ${+filtros.anoMax}`);
  const teto = Math.min(filtros.classificacaoMax ?? 18, estado.perfil.infantil ? 10 : 18);
  if (teto < 18) onde.push(`classificacao <= ${teto}`);
  const sql = `SELECT * FROM catalogo${onde.length ? `\n WHERE ${onde.join('\n   AND ')}` : ''}\n ORDER BY ${filtros.texto ? 'ts_rank(busca, …) DESC' : 'ano DESC, titulo'}`;
  $('#consulta').innerHTML = `<div class="consulta">${esc(sql)};   →  ${res.length} resultado(s)</div>`;
  $('#resultados').innerHTML = res.length
    ? `<div class="grade">${res.map((t) => card(t, { sub: `${t.ano} · ${esc(t.generos.join(' · '))}${t.relevancia ? ` · relevância ${t.relevancia.toFixed(2)}` : ''}` })).join('')}</div>`
    : '<div class="vazio" style="margin-top:20px">Nenhum título encontrado com esses filtros.</div>';
}

async function telaNotas() {
  app.innerHTML = '<p class="carregando">Calculando médias…</p>';
  const [generos, titulos] = await Promise.all([api('/notas/generos'), api('/notas/titulos')]);
  app.innerHTML = `<h1 class="titulo-pagina">Notas</h1>
    <p class="sub-pagina">RF06 · médias calculadas com <code>AVG(nota) … GROUP BY</code> sobre a tabela <code>avaliacoes</code> (que referencia perfil e título por chave estrangeira).</p>
    <div class="duas-col">
      <div class="painel"><h3>Média por gênero</h3>
        ${generos.map((g) => `<div class="barra-gen"><span>${esc(g.genero)} <small>(${g.avaliacoes})</small></span><span class="trilha"><i style="width:${(g.media / 5) * 100}%"></i></span><span class="num">${g.media.toFixed(2)}</span></div>`).join('')}
      </div>
      <div class="painel"><h3>Média por título</h3>
        <table class="tabela"><thead><tr><th>Título</th><th>Tipo</th><th class="n">Notas</th><th class="n">Média</th></tr></thead><tbody>
        ${titulos.map((t) => `<tr><td><button class="link" data-titulo="${esc(t.titulo_id)}">${esc(t.titulo)}</button></td><td>${TIPO[t.tipo]}</td><td class="n">${t.avaliacoes}</td><td class="n"><span class="estrela">★</span> ${t.media.toFixed(2)}</td></tr>`).join('')}
        </tbody></table>
      </div>
    </div>`;
}

// ------------------------------------------------------------------ banca
async function telaBanca() {
  const st = await api('/stats');
  const perfilAtual = estado.perfil?.id ?? '';
  const infantilAtual = estado.perfil?.infantil ? estado.perfil.id : '';
  app.innerHTML = `<h1 class="titulo-pagina">Perguntas da banca</h1>
    <p class="sub-pagina">Cada resposta roda ao vivo no PostgreSQL. Os dados atendem o RNF04:</p>
    <div class="stats">
      <div class="stat"><b>${st.catalogo}</b><span>títulos</span><br><small>${Object.entries(st.porTipo).map(([k, n]) => `${n} ${TIPO[k].toLowerCase()}`).join(' · ')}</small></div>
      <div class="stat"><b>${st.contas.toLocaleString('pt-BR')}</b><span>contas</span><br><small>${st.perfis.toLocaleString('pt-BR')} perfis · ${st.perfisInfantis} infantis</small></div>
      <div class="stat"><b>${st.visualizacoes.toLocaleString('pt-BR')}</b><span>visualizações</span><br><small>mínimo exigido: 50</small></div>
      <div class="stat"><b>${st.avaliacoes.toLocaleString('pt-BR')}</b><span>avaliações</span><br><small>mínimo exigido: 20</small></div>
    </div>

    <div class="pergunta" id="q1">
      <div class="pergunta-topo"><span class="pergunta-num">1</span><div><h3>Documentários lançados depois de 2015 com a palavra escolhida no título ou na sinopse</h3><span class="req">RF02 · RNF02 (índice de texto)</span></div></div>
      <form class="pergunta-controles"><input class="campo" name="palavra" value="água" aria-label="Palavra"><button class="btn btn-primario">Buscar</button></form>
      <div class="pergunta-resultado"></div></div>

    <div class="pergunta" id="q2">
      <div class="pergunta-topo"><span class="pergunta-num">2</span><div><h3>“Continuar assistindo” do perfil escolhido</h3><span class="req">RF04 · RF05 · RNF02 (índice composto)</span></div></div>
      <form class="pergunta-controles"><input class="campo" name="perfil" value="${esc(perfilAtual)}" placeholder="id do perfil, ex.: conta_0042_p1" aria-label="Perfil"><button class="btn btn-primario">Mostrar</button><button type="button" class="btn" data-sortear>Sortear perfil</button></form>
      <div class="pergunta-resultado"></div></div>

    <div class="pergunta" id="q3">
      <div class="pergunta-topo"><span class="pergunta-num">3</span><div><h3>Top 10 da semana e nota média por gênero</h3><span class="req">RF06 · RF07</span></div></div>
      <form class="pergunta-controles"><button class="btn btn-primario">Calcular</button></form>
      <div class="pergunta-resultado"></div></div>

    <div class="pergunta" id="q4">
      <div class="pergunta-topo"><span class="pergunta-num">4</span><div><h3>5 recomendações para um perfil infantil, com prova de que nenhuma é imprópria</h3><span class="req">RF03 · RF08</span></div></div>
      <form class="pergunta-controles"><input class="campo" name="perfil" value="${esc(infantilAtual)}" placeholder="id de perfil infantil (vazio = sorteia)" aria-label="Perfil infantil"><button class="btn btn-primario">Recomendar</button><button type="button" class="btn" data-sortear>Sortear perfil infantil</button></form>
      <div class="pergunta-resultado"></div></div>`;

  const ligar = (id, fn) => {
    const box = $(`#${id}`);
    const form = $('form', box);
    const out = $('.pergunta-resultado', box);
    const rodar = async (sortear) => {
      out.innerHTML = '<p class="carregando">Consultando…</p>';
      try { out.innerHTML = await fn(form, sortear); } catch (e) { out.innerHTML = ''; falhou(e); }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); rodar(false); });
    $('[data-sortear]', form)?.addEventListener('click', () => rodar(true));
  };

  ligar('q1', async (f) => {
    const r = await api(`/banca/1?palavra=${encodeURIComponent(f.palavra.value)}`);
    const consulta = `<div class="consulta">SELECT * FROM catalogo
 WHERE busca @@ websearch_to_tsquery('portugues_sem_acento', '${esc(r.palavra.replace(/'/g, "''"))}')
   AND tipo = 'documentario'
   AND ano > 2015
 ORDER BY ts_rank(busca, …) DESC;</div>`;
    return consulta + (r.resultado.length
      ? `<div class="grade">${r.resultado.map((t) => card(t, { sub: `${t.ano} · relevância ${t.relevancia.toFixed(2)}` })).join('')}</div>`
      : '<div class="vazio" style="margin-top:14px">Nenhum documentário pós-2015 contém essa palavra.</div>');
  });

  ligar('q2', async (f, sortear) => {
    const r = await api(`/banca/2${sortear || !f.perfil.value ? '' : `?perfil=${encodeURIComponent(f.perfil.value.trim())}`}`);
    f.perfil.value = r.perfil.id;
    const linhas = r.resultado.map(({ titulo: t, retomar: x, atualizado_em }) => `<tr>
      <td><button class="link" data-titulo="${esc(t.id)}">${esc(t.titulo)}</button></td><td>${TIPO[t.tipo]}</td>
      <td>${t.tipo === 'serie' ? `T${x.temporada}:E${x.episodio}${x.proximo ? ' (próximo)' : ''}` : '—'}</td>
      <td class="n">${progressoTexto(x)}</td><td class="n">${new Date(atualizado_em).toLocaleString('pt-BR')}</td></tr>`).join('');
    return `<div class="consulta">perfil ${esc(r.perfil.nome)} (${esc(r.perfil.id)}${r.perfil.infantil ? ', infantil' : ''})
SELECT DISTINCT ON (titulo_id) … FROM visualizacoes WHERE perfil_id = '${esc(r.perfil.id)}'   -- último registro de cada título
→ JOIN catalogo → descarta os terminados → ORDER BY atualizado_em DESC   (índice perfil_id, atualizado_em DESC)</div>
      ${r.resultado.length ? `<table class="tabela" style="margin-top:12px"><thead><tr><th>Título</th><th>Tipo</th><th>Retomar em</th><th class="n">Progresso</th><th class="n">Atualizado em ↓</th></tr></thead><tbody>${linhas}</tbody></table>` : '<div class="vazio" style="margin-top:14px">Esse perfil não tem nada em andamento.</div>'}`;
  });

  ligar('q3', async () => {
    const r = await api('/banca/3');
    return `<div class="duas-col">
      <div class="painel"><h3>Top 10 da semana</h3><table class="tabela"><thead><tr><th>#</th><th>Título</th><th>Tipo</th><th class="n">Perfis</th><th class="n">Minutos</th></tr></thead><tbody>
        ${r.top10.map((l) => `<tr><td>${l.posicao}</td><td><button class="link" data-titulo="${esc(l.titulo.id)}">${esc(l.titulo.titulo)}</button></td><td>${TIPO[l.titulo.tipo]}</td><td class="n">${l.espectadores}</td><td class="n">${l.minutos.toLocaleString('pt-BR')}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="painel"><h3>Nota média por gênero</h3>
        ${r.generos.map((g) => `<div class="barra-gen"><span>${esc(g.genero)} <small>(${g.avaliacoes})</small></span><span class="trilha"><i style="width:${(g.media / 5) * 100}%"></i></span><span class="num">${g.media.toFixed(2)}</span></div>`).join('')}
      </div></div>`;
  });

  ligar('q4', async (f, sortear) => {
    const r = await api(`/banca/4${sortear || !f.perfil.value ? '' : `?perfil=${encodeURIComponent(f.perfil.value.trim())}`}`);
    f.perfil.value = r.perfil.id;
    const ok = r.prova.improprios === 0;
    return `<div class="consulta">perfil ${esc(r.perfil.nome)} (${esc(r.perfil.id)}) · infantil: <b>${r.perfil.infantil}</b> · gênero mais assistido: <b>${esc(r.generoFavorito ?? 'sem histórico')}</b> · já viu ${r.jaVistos} título(s)
SELECT * FROM catalogo
 WHERE '${esc(r.generoFavorito)}' = ANY (generos)
   AND id NOT IN (SELECT titulo_id FROM visualizacoes WHERE perfil_id = '${esc(r.perfil.id)}')
   AND classificacao <= 10
 ORDER BY nota_media DESC LIMIT 5;</div>
      <div class="grade">${r.recomendacoes.map((t) => card(t, { sub: esc(t.motivo) })).join('')}</div>
      <div class="prova ${ok ? '' : 'falhou'}"><b>${r.prova.improprios}</b><div>
        <div>${ok ? 'títulos impróprios entre as recomendações ✓' : 'títulos impróprios encontrados ✗'}</div>
        <code>${esc(r.prova.sql)}</code><br>
        <small>Classificações recomendadas: ${r.recomendacoes.map((t) => (t.classificacao === 0 ? 'L' : t.classificacao)).join(', ')} — limite do perfil infantil: 10 anos.</small>
      </div></div>`;
  });
}

// ------------------------------------------------------------------ detalhe do título (modal)
const modal = $('#modal');
let precisaRecarregar = false;
modal.addEventListener('close', () => { if (precisaRecarregar) { precisaRecarregar = false; navegar(); } });
modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });

async function abrirTitulo(id, temporadaAtiva) {
  if (!estado.perfil) { toast('Escolha um perfil para assistir.', true); return; }
  let dados;
  try { dados = await api(`/catalogo/${encodeURIComponent(id)}?${qp()}`); } catch (e) { return falhou(e); }
  const { titulo: t, progresso, minhaNota } = dados;
  const prog = (temp, ep) => progresso.find((p) => p.temporada === temp && p.episodio === ep);
  const barraEp = (p) => (p ? `<div class="ep-barra"><i class="${p.concluido ? 'ok' : ''}" style="width:${(100 * p.posicao_min) / p.duracao_min}%"></i></div>` : '');

  let assistir = '';
  if (t.tipo === 'serie') {
    const tempNum = temporadaAtiva ?? (progresso.length ? Math.max(...progresso.map((p) => p.temporada)) : 1);
    const temp = t.temporadas.find((x) => x.numero === tempNum) ?? t.temporadas[0];
    assistir = `<div class="episodios">
      <div class="episodios-topo"><h3>Episódios</h3>
        <select class="campo" id="sel-temp">${t.temporadas.map((x) => `<option value="${x.numero}" ${x.numero === temp.numero ? 'selected' : ''}>Temporada ${x.numero} · ${x.episodios.length} episódios</option>`).join('')}</select></div>
      ${temp.episodios.map((e) => {
        const p = prog(temp.numero, e.numero);
        return `<div class="ep"><span class="ep-num">${e.numero}</span>
          <div><b>${esc(e.titulo)}</b> <small>· ${e.duracao_min} min${p ? ` · ${p.concluido ? 'assistido' : `parou em ${Math.round(p.posicao_min)} min`}` : ''}</small>${barraEp(p)}</div>
          <div class="ep-acoes">
            <button class="btn btn-pequeno" data-prog data-t="${temp.numero}" data-e="${e.numero}" data-pos="${Math.min((p?.posicao_min ?? 0) + 10, e.duracao_min)}">▶ +10 min</button>
            <button class="btn btn-pequeno" data-prog data-t="${temp.numero}" data-e="${e.numero}" data-pos="${e.duracao_min}">✓ Concluir</button>
          </div></div>`;
      }).join('')}</div>`;
  } else {
    const p = prog(null, null);
    const dur = t.duracao_min ?? t.duracao_prevista_min;
    assistir = `<div class="assistir-box">
      <button class="btn btn-claro" data-prog data-pos="${Math.min((p?.posicao_min ?? 0) + 15, dur)}">▶ ${p ? 'Continuar' : 'Assistir'} (+15 min)</button>
      <button class="btn" data-prog data-pos="${dur}">✓ Marcar como visto</button>
      <span class="tag">${p ? `${p.concluido ? 'Assistido' : `Parou em ${Math.round(p.posicao_min)} de ${dur} min`}` : `${dur} min`}</span>
    </div>${p ? `<div class="ep-barra" style="margin:-8px 0 18px"><i class="${p.concluido ? 'ok' : ''}" style="width:${(100 * p.posicao_min) / dur}%"></i></div>` : ''}`;
  }

  const extras = {
    filme: () => `<span>Direção: <b>${esc(t.diretor)}</b></span><span>Duração: <b>${t.duracao_min} min</b></span>`,
    serie: () => `<span><b>${t.temporadas.length}</b> temporada(s) · <b>${t.temporadas.reduce((s, x) => s + x.episodios.length, 0)}</b> episódios</span>`,
    documentario: () => `<span>Tema: <b>${esc(t.tema)}</b></span><span>Duração: <b>${t.duracao_min} min</b></span>`,
    ao_vivo: () => `<span>Canal: <b>${esc(t.canal)}</b></span><span>Início: <b>${new Date(t.inicio).toLocaleString('pt-BR')}</b></span><span>Status: <b>${esc(t.status.replace('_', ' '))}</b></span>`,
  }[t.tipo]();

  $('#modal-conteudo').innerHTML = `
    <div class="modal-capa"><div class="poster-fundo" style="${fundo(t)}"></div>
      <button class="fechar" aria-label="Fechar" id="fechar">✕</button>
      <div><div class="meta">${t.tipo === 'ao_vivo' && t.status === 'ao_vivo' ? '<span class="tag tag-ao-vivo">AO VIVO</span>' : ''}<span class="tag">${TIPO[t.tipo]}</span></div><h2>${esc(t.titulo)}</h2></div></div>
    <div class="modal-corpo">
      <div>
        <div class="meta">${cl(t.classificacao)}<span>${t.ano}</span><span>${esc(t.generos.join(' · '))}</span>${estrelas(t.avaliacao?.media)}${t.avaliacao ? `<span>(${t.avaliacao.total} notas)</span>` : ''}</div>
        <p>${esc(t.sinopse)}</p>
        ${t.tipo === 'serie' ? '' : assistir}
      </div>
      <div class="lado">
        ${extras}
        ${t.elenco?.length ? `<span>Elenco: <b>${esc(t.elenco.join(', '))}</b></span>` : ''}
        <span>Sua nota (RF06):</span>
        <div class="avaliar" role="radiogroup" aria-label="Sua nota">${[1, 2, 3, 4, 5].map((n) => `<button data-nota="${n}" class="${minhaNota >= n ? 'on' : ''}" aria-label="${n} estrela(s)">★</button>`).join('')}</div>
        <small style="color:var(--texto-3)">id: ${esc(t.id)}</small>
      </div>
      ${t.tipo === 'serie' ? assistir : ''}
    </div>`;

  $('#fechar').addEventListener('click', () => modal.close());
  $('#sel-temp')?.addEventListener('change', (e) => abrirTitulo(id, Number(e.target.value)));
  $('#modal-conteudo').querySelectorAll('[data-prog]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const r = await api('/progresso', {
        perfilId: estado.perfil.id, tituloId: t.id,
        temporada: b.dataset.t ? Number(b.dataset.t) : null, episodio: b.dataset.e ? Number(b.dataset.e) : null,
        posicaoMin: Number(b.dataset.pos),
      });
      toast(`Progresso <b>${r.operacao}</b> (INSERT … ON CONFLICT): ${Math.round(r.posicao_min)}/${r.duracao_min} min${r.concluido ? ' · concluído ✓' : ''}`);
      precisaRecarregar = true;
      abrirTitulo(id, r.temporada ?? undefined);
    } catch (e) { falhou(e); }
  }));
  $('#modal-conteudo').querySelectorAll('[data-nota]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const r = await api('/avaliacoes', { perfilId: estado.perfil.id, tituloId: t.id, nota: Number(b.dataset.nota) });
      toast(`Nota ${r.nota} ${r.operacao}. Nova média do título: <b>${r.avaliacao.media.toFixed(2)}</b> (${r.avaliacao.total} notas)`);
      precisaRecarregar = true;
      abrirTitulo(id, temporadaAtiva);
    } catch (e) { falhou(e); }
  }));
  if (!modal.open) modal.showModal();
}

document.addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-titulo]');
  if (alvo) { e.preventDefault(); abrirTitulo(alvo.dataset.titulo); }
});

// ------------------------------------------------------------------ roteador
const ROTAS = { entrar: telaEntrar, inicio: telaInicio, buscar: telaBuscar, notas: telaNotas, banca: telaBanca };
async function navegar() {
  const [caminho, busca = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const rota = ROTAS[caminho] ? caminho : 'inicio';
  if (!estado.perfil && !['entrar', 'banca'].includes(rota)) { location.hash = '#/entrar'; return; }
  $('#topo').hidden = rota === 'entrar';
  document.querySelectorAll('.menu a').forEach((a) => a.classList.toggle('ativo', a.dataset.rota === rota));
  try { await ROTAS[rota](new URLSearchParams(busca)); } catch (e) { app.innerHTML = ''; falhou(e); }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', navegar);

(async () => {
  const salvo = localStorage.getItem('maratona.perfil');
  if (salvo) { try { definirPerfil(await api(`/perfis/${encodeURIComponent(salvo)}`)); } catch { definirPerfil(null); } }
  else definirPerfil(null);
  navegar();
})();
