/* =========================================================================
   RotinaLab — Corpo (dentro de "Mais"): avaliação com fita métrica (direito e
   esquerdo), 6 fotos privadas, comparação entre datas, montagem de antes e
   depois, relatório em PDF e evolução em gráfico.
   As fotos ficam numa pasta privada do banco: só abrem com o login.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL;
  const esc = RL.esc;
  const PASTA = "ritual-corpo";
  const CHAVE_RASCUNHO = "rl-corpo-rascunho";
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const PDF_LIB = { src: "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js", integridade: "sha384-en/ztfPSRkGfME4KIm05joYXynqzUgbsG5nMrj/xEFAHXkeZfO3yMK8QQ+mP7p1/" };

  const UNICAS = [["cintura", "Cintura", "parte mais fina"], ["abdomen", "Abdômen", "altura do umbigo"], ["quadril", "Quadril", "parte mais larga"]];
  const LADOS = [["braco_relaxado", "Braço relaxado", "meio do braço"], ["braco_contraido", "Braço contraído", "fazendo muque"], ["coxa", "Coxa", "meio da coxa"], ["panturrilha", "Panturrilha", "parte mais larga"]];
  // tudo que dá pra comparar, na ordem (o valor sem lado só existe nas avaliações antigas)
  const METRICAS = [["peso", "Peso", "kg"]]
    .concat(UNICAS.map(([k, n]) => [k, n, "cm"]))
    .concat(LADOS.flatMap(([k, n]) => [[k + "_d", n + " D", "cm"], [k + "_e", n + " E", "cm"], [k, n + " (antiga)", "cm"]]));

  const POSES = [["frente_1", "Frente", "baixo"], ["frente_2", "Frente", "muque"], ["lado_1", "Lado", "lado"], ["lado_2", "Lado", "frente"], ["costas_1", "Costas", "baixo"], ["costas_2", "Costas", "muque"]];
  const DESCRICAO = { baixo: "braços pra baixo", muque: "fazendo muque", lado: "braços pra baixo", frente: "braços pra frente" };
  const BRACOS = {
    baixo: '<path d="M20 27L15 43L14 57M40 27L45 43L46 57"/>', muque: '<path d="M20 26L7 27L9 13M40 26L53 27L51 13"/>',
    lado: '<path d="M30 27L31 43L30 57"/>', frente: '<path d="M30 27L43 28L56 28"/>'
  };
  const figura = (b) => `<svg class="sil" viewBox="0 0 60 100" aria-hidden="true"><circle cx="30" cy="9" r="7"/>${b === "lado" || b === "frente" ? '<path d="M25 19h9q3 10 0 24l1 8-1 43h5v3H27l-2-46-1-14z"/>' : '<path d="M20 19h20q2 12-3 22l4 12-3 44h-6l-2-38-2 38h-6l-3-44 4-12q-5-10-3-22z"/>'}<g>${BRACOS[b]}</g></svg>`;

  let el = null, vez = 0;
  const s = { avals: [], pesos: [], vista: "inicio", id: null, editando: null, antes: null, depois: null, pose: "frente_1", metrica: "peso", fotos: {}, pronto: {} };
  const db = () => (RL.estado.usuario ? RL.db : null);
  const uid = () => RL.estado.usuario.id;

  /* ---------------- contas e textos ---------------- */
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const curta = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "sem data";
  const comAno = (iso) => iso ? `${curta(iso)}/${iso.slice(0, 4)}` : "sem data";
  const somarDias = (iso, n) => { const d = lerData(iso); d.setDate(d.getDate() + n); return RL.diaISO(d); };
  const num = (v) => { const t = String(v == null ? "" : v).trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
  const fmt = (n) => n == null ? "—" : String(Math.round(n * 100) / 100).replace(".", ",");
  const valor = (a, k) => k === "peso" ? num(a.peso_kg) : num((a.medidas || {})[k]);
  const mudou = (a, b) => { if (a == null || b == null) return "—"; const d = Math.round((b - a) * 100) / 100; return d === 0 ? "=" : (d > 0 ? "+" : "−") + fmt(Math.abs(d)); };
  const achar = (id) => s.avals.find(a => a.id === id) || null;
  const novas = () => s.avals.filter(a => !a.antiga && a.data);      // da mais recente pra mais antiga
  const perfil = () => RL.estado.perfil || {};
  const semanas = () => perfil().avaliacao_semanas || 8;
  const qtdFotos = (a) => Object.keys(a.fotos || {}).length;

  /* ---------------- carregar ---------------- */
  function ordenar(){ s.avals.sort((a, b) => (b.data || "").localeCompare(a.data || "") || String(b.created_at || "").localeCompare(String(a.created_at || ""))); }
  async function carregar(){
    const b = db();
    if (!b){ if (!s.avals.length) await exemplo(); return true; }
    const [av, ft, ps] = await Promise.all([
      b.from("ritual_avaliacoes").select("*").eq("user_id", uid()),
      b.from("ritual_avaliacao_fotos").select("avaliacao_id, pose, caminho").eq("user_id", uid()),
      b.from("ritual_pesos").select("id, data, peso_kg").eq("user_id", uid()).order("data")
    ]);
    const erro = av.error || ft.error || ps.error;
    if (erro){ console.error(erro); return false; }
    s.avals = (av.data || []).map(a => Object.assign(a, { fotos: {} }));
    (ft.data || []).forEach(f => { const a = achar(f.avaliacao_id); if (a) a.fotos[f.pose] = f.caminho; });
    s.pesos = ps.data || [];
    ordenar();
    return true;
  }
  // Prévia local: números e figuras de mentira, nada é salvo
  async function exemplo(){
    const m = (x) => ({ cintura: 70 - x * 2, abdomen: 80 - x * 2.5, quadril: 95 + x * .5, braco_relaxado_d: 25 + x * .5, braco_relaxado_e: 25, braco_contraido_d: 26 + x, braco_contraido_e: 26 + x * .5, coxa_d: 50 + x, coxa_e: 49.5 + x * 1.5, panturrilha_d: 33, panturrilha_e: 33 });
    const h = RL.diaISO();
    s.avals = [
      { id: "ex2", data: h, antiga: false, peso_kg: 59.2, altura_m: 1.6, medidas: m(1), fotos: {} },
      { id: "ex1", data: somarDias(h, -56), antiga: false, peso_kg: 60, altura_m: 1.6, medidas: m(0), fotos: {} },
      { id: "ex0", data: null, antiga: true, peso_kg: 62, altura_m: 1.6, medidas: { abdomen: 84, braco_relaxado: 25 }, extras: {}, fotos: {} }
    ];
    for (const id of ["ex1", "ex2"]) for (const [p, , b] of POSES){
      const cor = id === "ex1" ? "#A9A39A" : "#8E877C";
      const svg = figura(b).replace('class="sil"', `xmlns="http://www.w3.org/2000/svg" width="480" height="680" fill="${cor}"`).replace("<g>", `<g fill="none" stroke="${cor}" stroke-width="5" stroke-linecap="round">`);
      const c = document.createElement("canvas"); c.width = 600; c.height = 800;
      const x = c.getContext("2d"); x.fillStyle = "#EFEDE9"; x.fillRect(0, 0, 600, 800);
      x.drawImage(await imagem("data:image/svg+xml," + encodeURIComponent(svg)), 60, 60, 480, 680);
      const cam = `${id}/${p}`;
      s.fotos[cam] = URL.createObjectURL(await emJpeg(c));
      achar(id).fotos[p] = cam;
    }
  }

  /* ---------------- imagens ---------------- */
  const imagem = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("imagem")); i.src = src; });
  const emJpeg = (c) => new Promise((ok, erro) => c.toBlob(b => b ? ok(b) : erro(new Error("jpeg")), "image/jpeg", .86));
  // diminui a foto antes de enviar; refazer a imagem também tira o local (GPS) que o celular grava nela
  async function preparar(arquivo){
    const url = URL.createObjectURL(arquivo);
    try {
      const i = await imagem(url);
      const f = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(i.naturalWidth * f); c.height = Math.round(i.naturalHeight * f);
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      return await emJpeg(c);
    } finally { URL.revokeObjectURL(url); }
  }
  // baixa a foto privada e guarda só enquanto o app está aberto
  async function urlDaFoto(caminho){
    if (!caminho) return null;
    if (s.fotos[caminho]) return s.fotos[caminho];
    const b = db(); if (!b) return null;
    const { data, error } = await b.storage.from(PASTA).download(caminho);
    if (error){ console.error(error); return null; }
    if (!s.fotos[caminho]) s.fotos[caminho] = URL.createObjectURL(data);
    return s.fotos[caminho];
  }
  function esquecerFoto(caminho){ if (s.fotos[caminho]){ URL.revokeObjectURL(s.fotos[caminho]); delete s.fotos[caminho]; } s.pronto = {}; }
  async function preencherFotos(){
    await Promise.all(Array.from(el.querySelectorAll("img[data-caminho]")).map(async (i) => {
      const u = await urlDaFoto(i.dataset.caminho);
      if (u) i.src = u; else i.alt = "não abriu";
    }));
  }
  // no iPhone abre o menu (Salvar Imagem / Arquivos); no computador, baixa
  async function entregar(arquivos){
    const toque = matchMedia("(pointer: coarse)").matches;
    if (toque && navigator.canShare && navigator.canShare({ files: arquivos })){
      try { await navigator.share({ files: arquivos }); } catch (e) { if (e.name !== "AbortError") RL.avisar("Ficou pronto. Toca no botão de novo pra salvar."); }
      return;
    }
    for (const a of arquivos){
      const l = document.createElement("a"), u = URL.createObjectURL(a);
      l.href = u; l.download = a.name; document.body.appendChild(l); l.click(); l.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      await new Promise(r => setTimeout(r, 250));
    }
  }

  /* ---------------- telas ---------------- */
  const cab = (pequeno, titulo, direita) => `<div class="cab com-pil"><div><small>${pequeno}</small><h2>${titulo}</h2></div>${direita || ""}</div>`;
  const voltar = (texto, para) => `<button type="button" class="voltar-lista" data-ir="${para}">‹ ${texto}</button>`;

  function telaInicio(){
    const ns = novas(), prox = perfil().proxima_avaliacao, h = RL.diaISO();
    const ult = ns[0], faltam = ult ? 6 - qtdFotos(ult) : 0;
    const quando = prox ? `${DIAS[lerData(prox).getDay()]}, ${comAno(prox)}` : "escolha a data";
    const atraso = prox && prox < h ? `<span class="sub">A data já passou. Faça quando puder ou mude a data.</span>` : "";
    const antigas = s.avals.some(a => a.antiga);
    return `<button type="button" class="voltar-lista" data-mais>‹ Mais</button>${cab("medidas e fotos", "Corpo")}
      ${ult && ult.data === h ? `<div class="c"><div class="bl-cab"><b>Avaliação de hoje</b><span>${6 - faltam} de 6 fotos</span></div><button type="button" class="btn mt8" ${faltam ? "data-abrir" : "data-ver"}="${ult.id}">${faltam ? "Continuar as fotos" : "Ver"}</button></div>` : ""}
      <div class="c"><div class="bl-cab"><b>${ns.length ? "Próxima avaliação" : "Primeira avaliação"}</b><span>a cada ${semanas()} semanas</span></div>
        <div class="num-g mt8">${quando}</div>${atraso}
        <p class="sub mt8">De manhã, em jejum, depois do banheiro. Se estiver perto da menstruação, adie uma semana.</p>
        <button type="button" class="btn mt12" data-nova>Fazer avaliação</button>
        <button type="button" class="btn cont mt8" data-mudar-data>Mudar a data</button></div>
      ${ns.length >= 2 ? `<button type="button" class="op" data-ir="comparar"><span><b>Comparar</b><span class="s">medidas e fotos de antes e depois</span></span><span class="seta">›</span></button>` : ""}
      ${s.avals.length || s.pesos.length ? `<button type="button" class="op" data-ir="evolucao"><span><b>Evolução</b><span class="s">gráfico e todas as avaliações${antigas ? ", com as antigas" : ""}</span></span><span class="seta">›</span></button>` : ""}
      <button type="button" class="btn cont mt8" data-peso>+ Registrar só o peso</button>`;
  }

  function telaMedidas(){
    const a = s.editando ? achar(s.editando) : null;
    let r = {};
    if (a) r = Object.assign({ data: a.data, peso: fmt(num(a.peso_kg)), altura: fmt(num(a.altura_m)) }, Object.fromEntries(Object.entries(a.medidas || {}).map(([k, v]) => [k, fmt(num(v))])));
    else {
      try { r = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) || "{}") || {}; } catch (e) { r = {}; }
      if (r.dia !== RL.diaISO()) r = {}; // rascunho de outro dia não vale
      const alt = num(perfil().altura_m) || num((s.avals.find(x => x.altura_m) || {}).altura_m);
      r = Object.assign({ data: RL.diaISO(), altura: alt ? fmt(alt) : "" }, r);
    }
    const v = (k) => r[k] && r[k] !== "—" ? esc(r[k]) : "";
    const caixa = (k, un, rot) => `<span class="cp"><input type="text" inputmode="decimal" data-med="${k}" value="${v(k)}" aria-label="${rot}" maxlength="6" autocomplete="off"><i>${un}</i></span>`;
    const linha = (k, n, d, un) => `<div class="med"><span>${n}${d ? `<small>${d}</small>` : ""}</span>${caixa(k, un, n)}</div>`;
    return `${cab(a ? "corrigir avaliação" : "avaliação · 1 de 2", "Medidas", `<button type="button" class="pil" data-fechar-medidas aria-label="Fechar">✕</button>`)}
      <div class="c meds"><div class="med"><span>Data</span><span class="cp data"><input type="date" data-med="data" value="${v("data")}" max="${RL.diaISO()}" aria-label="Data"></span></div>
        ${linha("peso", "Peso", "", "kg")}${linha("altura", "Altura", "", "m")}${UNICAS.map(([k, n, d]) => linha(k, n, d, "cm")).join("")}</div>
      <div class="c meds"><div class="med dois h"><span></span><span>Direito</span><span>Esquerdo</span></div>
        ${LADOS.map(([k, n, d]) => `<div class="med dois"><span>${n}<small>${d}</small></span>${caixa(k + "_d", "cm", n + " direito")}${caixa(k + "_e", "cm", n + " esquerdo")}</div>`).join("")}</div>
      <p class="ajuda">O que você não medir pode ficar em branco.</p>
      <button type="button" class="btn" data-salvar-medidas>${a ? "Salvar" : "Continuar pras fotos"}</button>`;
  }

  function telaFotos(){
    const a = achar(s.id); if (!a) return telaInicio();
    const n = qtdFotos(a);
    return `${cab(`avaliação de ${curta(a.data)} · 2 de 2`, `Fotos · ${n} de 6`, `<button type="button" class="pil" data-ir="inicio" aria-label="Fechar">✕</button>`)}
      <div class="fotos">${POSES.map(([p, nome, b]) => { const c = a.fotos[p];
        return `<button type="button" class="ft ${c ? "ok" : ""}" data-foto="${p}" aria-label="${nome}, ${DESCRICAO[b]}${c ? ", já tem foto" : ""}">${c ? `<img data-caminho="${esc(c)}" alt="">` : figura(b)}<b>${c ? "" : "+ "}${nome}${c ? " ✓" : ""}</b></button>`; }).join("")}</div>
      <input type="file" accept="image/*" class="oculto" id="cpArquivo">
      <p class="ajuda centro mt12">Mesmo lugar, mesma luz e roupa parecida. Celular na altura da cintura. De lado, use sempre o mesmo lado.</p>
      <button type="button" class="btn" data-concluir>Salvar avaliação</button>
      ${n < 6 ? `<button type="button" class="btn cont mt8" data-concluir="depois">Terminar as fotos depois</button>` : ""}
      <p class="nota">As fotos ficam numa pasta privada e só abrem com o seu login.</p>
      <button type="button" class="link-sair perigo" data-apagar>Apagar esta avaliação</button>`;
  }

  function telaVer(){
    const a = achar(s.id); if (!a) return telaInicio();
    const x = a.extras || {};
    const linhas = METRICAS.filter(([k]) => valor(a, k) != null).map(([k, n, u]) => [n.replace(" (antiga)", ""), `${fmt(valor(a, k))} ${u}`]);
    if (num(a.altura_m)) linhas.splice(valor(a, "peso") == null ? 0 : 1, 0, ["Altura", `${fmt(num(a.altura_m))} m`]);
    if (x.gordura_pct != null) linhas.push(["Gordura", fmt(x.gordura_pct) + "%"]);
    if (x.massa_gorda_kg != null) linhas.push(["Massa gorda", fmt(x.massa_gorda_kg) + " kg"]);
    if (x.massa_magra_kg != null) linhas.push(["Massa magra", fmt(x.massa_magra_kg) + " kg"]);
    return `${voltar("Evolução", "evolucao")}${cab(a.antiga ? "avaliação antiga" : "avaliação", a.data ? comAno(a.data) : "Sem data")}
      ${qtdFotos(a) ? `<div class="fotos mb12">${POSES.filter(([p]) => a.fotos[p]).map(([p, nome]) => `<button type="button" class="ft ok" data-ver-foto="${p}"><img data-caminho="${esc(a.fotos[p])}" alt=""><b>${nome}</b></button>`).join("")}</div>` : ""}
      <div class="c meds">${linhas.map(([n, v]) => `<div class="med"><span>${n}</span><b>${v}</b></div>`).join("")}</div>
      ${a.antiga ? "" : `<button type="button" class="btn cont" data-corrigir>Corrigir medidas</button><button type="button" class="btn cont mt8" data-abrir="${a.id}">${qtdFotos(a) ? "Trocar ou completar fotos" : "Adicionar fotos"}</button>`}
      <button type="button" class="link-sair perigo" data-apagar>Apagar esta avaliação</button>`;
  }

  function escolherDatas(){
    const ns = novas();
    if (!achar(s.depois)) s.depois = ns[0] && ns[0].id;
    if (!achar(s.antes) || s.antes === s.depois) s.antes = (ns.find(a => a.id !== s.depois) || {}).id;
  }
  function linhasComparacao(){
    const a = achar(s.antes), b = achar(s.depois);
    return METRICAS.map(([k, n]) => [n, valor(a, k), valor(b, k)]).filter(([, x, y]) => x != null || y != null);
  }
  function telaComparar(){
    escolherDatas();
    const a = achar(s.antes), b = achar(s.depois);
    if (!a || !b) return `${voltar("Corpo", "inicio")}${cab("corpo", "Comparação")}<div class="c em-breve"><b>Ainda falta uma avaliação</b>A comparação aparece quando houver duas.</div>`;
    return `${voltar("Corpo", "inicio")}${cab("corpo", "Comparação", `<button type="button" class="pil" data-trocar-datas>trocar datas ▾</button>`)}
      <div class="c"><table class="tb"><thead><tr><th></th><th>${curta(a.data)}</th><th>${curta(b.data)}</th><th>mudou</th></tr></thead><tbody>
        ${linhasComparacao().map(([n, x, y]) => `<tr><td>${n}</td><td>${fmt(x)}</td><td>${fmt(y)}</td><td><b>${mudou(x, y)}</b></td></tr>`).join("")}</tbody></table>
        <p class="sub mt8">Peso em kg, medidas em cm. D = direito, E = esquerdo.</p></div>
      <button type="button" class="btn" data-ir="antesdepois">Ver antes e depois</button>
      <button type="button" class="btn cont mt8" data-pdf>Relatório em PDF</button>`;
  }

  const posesComuns = () => { const a = achar(s.antes), b = achar(s.depois); return a && b ? POSES.filter(([p]) => a.fotos[p] && b.fotos[p]) : []; };
  function telaAntesDepois(){
    escolherDatas();
    const a = achar(s.antes), b = achar(s.depois); if (!a || !b) return telaComparar();
    const comuns = posesComuns().map(([p]) => p);
    if (comuns.length && !comuns.includes(s.pose)) s.pose = comuns[0];
    const lado = (x) => `<div>${x.fotos[s.pose] ? `<img data-caminho="${esc(x.fotos[s.pose])}" alt="">` : `<span class="falta">sem foto</span>`}<b>${comAno(x.data)}</b></div>`;
    return `${voltar("Comparação", "comparar")}${cab(`${curta(a.data)} → ${curta(b.data)}`, "Antes e depois")}
      <div class="poses">${POSES.map(([p, n, br]) => `<button type="button" class="${s.pose === p ? "on" : ""}" data-pose="${p}" aria-label="${n}, ${DESCRICAO[br]}" ${comuns.includes(p) ? "" : "disabled"}>${figura(br)}<b>${n}</b></button>`).join("")}</div>
      <div class="ad">${lado(a)}${lado(b)}</div>
      ${comuns.length ? `<button type="button" class="btn mt12" data-montagem="uma">Salvar esta montagem</button>
        ${comuns.length > 1 ? `<button type="button" class="btn cont mt8" data-montagem="todas">Salvar as ${comuns.length} montagens</button>` : ""}`
        : `<p class="ajuda centro mt12">Pra montar, as duas avaliações precisam ter foto da mesma pose.</p>`}
      <p class="nota">Só sai do app se você salvar ou compartilhar.</p>`;
  }

  function pontos(k){
    const porData = {};
    if (k === "peso") s.pesos.forEach(p => { porData[p.data] = num(p.peso_kg); });
    s.avals.filter(a => a.data).forEach(a => { const v = valor(a, k); if (v != null) porData[a.data] = v; });
    return Object.keys(porData).sort().map(d => [d, porData[d]]);
  }
  function telaEvolucao(){
    const opcoes = METRICAS.filter(([k]) => pontos(k).length);
    if (!opcoes.some(([k]) => k === s.metrica)) s.metrica = opcoes.length ? opcoes[0][0] : "peso";
    const ps = pontos(s.metrica).slice(-6);
    let graf = `<p class="vazio">Ainda não há registros.</p>`;
    if (ps.length){
      const vs = ps.map(p => p[1]), mn = Math.min(...vs), mx = Math.max(...vs);
      const X = (i) => ps.length === 1 ? 160 : 30 + i * 260 / (ps.length - 1), Y = (v) => mx === mn ? 65 : 100 - (v - mn) / (mx - mn) * 65;
      graf = `<svg class="graf" viewBox="0 0 320 145" role="img" aria-label="${ps.map(([d, v]) => `${comAno(d)}: ${fmt(v)}`).join("; ")}"><path d="M10 116H310" stroke="#ECE9E4"/>${ps.length > 1 ? `<path d="M${ps.map(([, v], i) => `${X(i)} ${Y(v)}`).join("L")}" fill="none" stroke="#081886" stroke-width="2"/>` : ""}
        ${ps.map(([d, v], i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="4" fill="#081886"/><text x="${X(i)}" y="${Y(v) - 10}">${fmt(v)}</text><text class="dt" x="${X(i)}" y="134">${curta(d)}/${d.slice(2, 4)}</text>`).join("")}</svg>`;
    }
    return `${voltar("Corpo", "inicio")}${cab("corpo", "Evolução")}
      ${opcoes.length ? `<label class="campo"><span>O que ver</span><select data-metrica>${opcoes.map(([k, n, u]) => `<option value="${k}" ${k === s.metrica ? "selected" : ""}>${n} (${u})</option>`).join("")}</select></label>` : ""}
      <div class="c">${graf}</div>
      ${s.avals.length ? `<p class="secao">Avaliações</p>${s.avals.map(a => `<button type="button" class="op" data-ver="${a.id}"><span><b>${a.data ? comAno(a.data) : "Sem data"}</b><span class="s">${a.antiga ? "avaliação antiga" + (a.data ? "" : " · fora do gráfico") : qtdFotos(a) ? `medidas e ${qtdFotos(a)} ${qtdFotos(a) === 1 ? "foto" : "fotos"}` : "medidas"}</span></span><span class="seta">›</span></button>`).join("")}` : ""}
      ${s.pesos.length ? `<button type="button" class="link-sair" data-pesos>Ver pesos registrados</button>` : ""}`;
  }

  const TELAS = { inicio: telaInicio, medidas: telaMedidas, fotos: telaFotos, ver: telaVer, comparar: telaComparar, antesdepois: telaAntesDepois, evolucao: telaEvolucao };
  function desenhar(manter){
    const raiz = el && el.querySelector(".corpo"); if (!raiz) return; // já saiu pra outra aba
    raiz.innerHTML = TELAS[s.vista]();
    if (!manter) window.scrollTo(0, 0);
    preencherFotos();
    if (s.vista === "comparar") carregarPdf().catch(() => {}); // deixa pronto pro toque
    if (s.vista === "antesdepois") posesComuns().forEach(([p]) => pronta(p).catch(() => {}));
  }
  const ir = (v) => { s.vista = v; desenhar(); };

  /* ---------------- medidas ---------------- */
  function lerFormulario(){ const r = {}; el.querySelectorAll("[data-med]").forEach(i => { r[i.dataset.med] = i.value.trim(); }); return r; }
  async function salvarMedidas(botao){
    const r = lerFormulario();
    if (!r.data || r.data > RL.diaISO()){ RL.avisar("Confere a data."); return; }
    let altura = num(r.altura); if (altura && altura > 3) altura = altura / 100; // digitou em cm
    const campos = { peso: [num(r.peso), 25, 300, "o peso"], altura: [altura, 1, 2.3, "a altura"] };
    UNICAS.forEach(([k, n]) => { campos[k] = [num(r[k]), 10, 250, n.toLowerCase()]; });
    LADOS.forEach(([k, n]) => { campos[k + "_d"] = [num(r[k + "_d"]), 10, 250, `${n.toLowerCase()} direito`]; campos[k + "_e"] = [num(r[k + "_e"]), 10, 250, `${n.toLowerCase()} esquerdo`]; });
    const medidas = {};
    for (const k of Object.keys(campos)){
      const [v, mn, mx, n] = campos[k];
      if ((r[k] && v == null) || (v != null && (v < mn || v > mx))){ RL.avisar(`Confere: ${n}.`); const i = el.querySelector(`[data-med="${k}"]`); if (i) i.focus(); return; }
      if (v != null && k !== "peso" && k !== "altura") medidas[k] = v;
    }
    if (campos.peso[0] == null && !Object.keys(medidas).length){ RL.avisar("Preenche pelo menos uma medida."); return; }
    const linha = { data: r.data, peso_kg: campos.peso[0], altura_m: altura, medidas };
    const b = db(), texto = botao.textContent;
    botao.disabled = true; botao.textContent = "Salvando...";
    const falhou = (e) => { console.error(e); RL.avisar("Não deu pra salvar. Confere a internet."); botao.disabled = false; botao.textContent = texto; };
    if (s.editando){
      const a = achar(s.editando);
      if (b){ const { error } = await b.from("ritual_avaliacoes").update(linha).eq("id", a.id); if (error) return falhou(error); }
      Object.assign(a, linha); ordenar(); s.pronto = {};
      s.id = a.id; s.editando = null; RL.avisar("Corrigido ✓"); ir("ver"); return;
    }
    let nova;
    if (b){ const { data, error } = await b.from("ritual_avaliacoes").insert(linha).select().single(); if (error) return falhou(error); nova = data; }
    else nova = Object.assign({ id: "n" + Date.now(), antiga: false }, linha);
    nova.fotos = {};
    s.avals.push(nova); ordenar();
    localStorage.removeItem(CHAVE_RASCUNHO);
    // a próxima só anda quando esta é a avaliação combinada (um teste antes da data não mexe nela)
    const prox = perfil().proxima_avaliacao;
    if (!prox || linha.data >= prox) await guardarProxima(somarDias(linha.data, semanas() * 7));
    s.antes = s.depois = null; s.id = nova.id; ir("fotos");
  }
  async function guardarProxima(data){
    if (!db()){ RL.estado.perfil = Object.assign({}, perfil(), { proxima_avaliacao: data }); return true; }
    return RL.salvarPerfil({ proxima_avaliacao: data });
  }

  /* ---------------- fotos ---------------- */
  let poseEscolhida = null;
  function pedirFoto(pose){ poseEscolhida = pose; const i = el.querySelector("#cpArquivo"); i.value = ""; i.click(); }
  function tocarFoto(pose){
    const a = achar(s.id); if (!a.fotos[pose]){ pedirFoto(pose); return; }
    RL.abrirFolha(`<h3>${POSES.find(p => p[0] === pose)[1]}</h3><div class="foto-grande"><img id="cpGrande" alt=""></div>
      <button type="button" class="btn" data-f="trocar">Trocar foto</button><button type="button" class="link-sair perigo" data-f="apagar">Apagar foto</button><button type="button" class="link-sair" data-f="fechar">Fechar</button>`, (folha) => {
      urlDaFoto(a.fotos[pose]).then(u => { if (u) folha.querySelector("#cpGrande").src = u; });
      folha.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-f]"); if (!b) return;
        if (b.dataset.f === "trocar"){ RL.fecharFolha(); pedirFoto(pose); return; }
        if (b.dataset.f === "apagar"){
          if (!confirm("Apagar esta foto?")) return;
          if (!(await apagarFotos(a, [pose]))) return;
          desenhar(true);
        }
        RL.fecharFolha();
      });
    });
  }
  async function enviarFoto(arquivo){
    const a = achar(s.id), pose = poseEscolhida, b = db(); if (!a || !pose) return;
    const quadro = el.querySelector(`[data-foto="${pose}"]`); if (quadro){ quadro.disabled = true; quadro.querySelector("b").textContent = "Enviando..."; }
    const redesenhar = () => { if (s.vista === "fotos" && s.id === a.id) desenhar(true); };
    let jpeg;
    try { jpeg = await preparar(arquivo); } catch (e) { RL.avisar("Não consegui abrir essa foto. Tenta outra."); redesenhar(); return; }
    const caminho = `${b ? uid() + "/" : ""}${a.id}/${pose}-${Date.now()}.jpg`;
    const antigo = a.fotos[pose];
    if (b){
      const up = await b.storage.from(PASTA).upload(caminho, jpeg, { contentType: "image/jpeg" });
      let erro = up.error;
      if (!erro){
        erro = (await b.from("ritual_avaliacao_fotos").upsert({ user_id: uid(), avaliacao_id: a.id, pose, caminho }, { onConflict: "avaliacao_id,pose" })).error;
        if (erro) await b.storage.from(PASTA).remove([caminho]);
      }
      if (erro){ console.error(erro); RL.avisar("A foto não foi enviada. Confere a internet."); redesenhar(); return; }
      if (antigo) await b.storage.from(PASTA).remove([antigo]);
    }
    if (antigo) esquecerFoto(antigo);
    s.fotos[caminho] = URL.createObjectURL(jpeg); s.pronto = {};
    a.fotos[pose] = caminho;
    redesenhar();
  }
  async function apagarFotos(a, poses){
    const caminhos = poses.map(p => a.fotos[p]).filter(Boolean), b = db();
    if (!caminhos.length) return true;
    if (b){
      let { error } = await b.storage.from(PASTA).remove(caminhos);
      if (!error) error = (await b.from("ritual_avaliacao_fotos").delete().eq("avaliacao_id", a.id).in("pose", poses)).error;
      if (error){ console.error(error); RL.avisar("Não deu pra apagar. Confere a internet."); return false; }
    }
    caminhos.forEach(esquecerFoto);
    poses.forEach(p => { delete a.fotos[p]; });
    return true;
  }
  async function apagarAvaliacao(){
    const a = achar(s.id); if (!a) return;
    if (!confirm(`Apagar a avaliação ${a.data ? "de " + comAno(a.data) : "sem data"}, com medidas e fotos? Não dá pra desfazer.`)) return;
    if (!(await apagarFotos(a, Object.keys(a.fotos)))) return;
    const b = db();
    if (b){ const { error } = await b.from("ritual_avaliacoes").delete().eq("id", a.id); if (error){ RL.avisar("Não deu pra apagar. Confere a internet."); return; } }
    s.avals = s.avals.filter(x => x !== a); s.id = s.antes = s.depois = null;
    RL.avisar("Apagada ✓"); ir(s.vista === "fotos" ? "inicio" : "evolucao");
  }

  /* ---------------- montagem antes e depois ---------------- */
  async function montar(a, b, pose){
    const [u1, u2] = await Promise.all([urlDaFoto(a.fotos[pose]), urlDaFoto(b.fotos[pose])]);
    if (!u1 || !u2) throw new Error("foto");
    const [i1, i2] = await Promise.all([imagem(u1), imagem(u2)]);
    try { await document.fonts.load("600 54px Fraunces"); } catch (e) {}
    const L = 790, A = 1060, V = 20, R = 110, c = document.createElement("canvas");
    c.width = L * 2 + V; c.height = A + R;
    const x = c.getContext("2d");
    x.fillStyle = "#FAF9F7"; x.fillRect(0, 0, c.width, c.height);
    [[i1, a, 0], [i2, b, L + V]].forEach(([i, av, px]) => {
      x.fillStyle = "#EFEDE9"; x.fillRect(px, 0, L, A);
      const f = Math.min(L / i.naturalWidth, A / i.naturalHeight), w = i.naturalWidth * f, h = i.naturalHeight * f; // foto inteira, sem cortar
      x.drawImage(i, px + (L - w) / 2, (A - h) / 2, w, h);
      x.fillStyle = "#1C1C1C"; x.font = "600 54px Fraunces, serif"; x.textAlign = "center";
      x.fillText(comAno(av.data), px + L / 2, A + 74);
    });
    return new File([await emJpeg(c)], `antes-e-depois-${pose.replace("_", "-")}.jpg`, { type: "image/jpeg" });
  }
  // deixa cada montagem pronta antes do toque (o iPhone exige compartilhar logo depois de tocar)
  function pronta(pose){
    const k = `${s.antes}|${s.depois}|${pose}`, guardadas = s.pronto;
    if (!guardadas[k]){ guardadas[k] = montar(achar(s.antes), achar(s.depois), pose); guardadas[k].catch(() => { delete guardadas[k]; }); }
    return guardadas[k];
  }
  async function salvarMontagem(quais, botao){
    const texto = botao.textContent; botao.disabled = true; botao.textContent = "Preparando...";
    try { await entregar(await Promise.all(quais.map(pronta))); }
    catch (e) { console.error(e); RL.avisar("Não deu pra montar. Confere a internet."); }
    botao.disabled = false; botao.textContent = texto;
  }

  /* ---------------- relatório em PDF (só números, sem fotos) ---------------- */
  let pdfLib = null;
  function carregarPdf(){
    if (window.jspdf) return Promise.resolve();
    if (!pdfLib) pdfLib = new Promise((ok, erro) => {
      const t = document.createElement("script");
      t.src = PDF_LIB.src; t.integrity = PDF_LIB.integridade; t.crossOrigin = "anonymous";
      t.onload = ok; t.onerror = () => { pdfLib = null; t.remove(); erro(new Error("pdf")); };
      document.head.appendChild(t);
    });
    return pdfLib;
  }
  function gerarPdf(){
    const a = achar(s.antes), b = achar(s.depois), d = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    const nome = perfil().nome_completo || perfil().como_chamar || "";
    const txt = (t) => t.replace("−", "-").replace("—", "-"); // a letra do PDF não tem esses traços
    d.setFont("helvetica", "bold"); d.setFontSize(20); d.text("Comparação de medidas", 20, 26);
    d.setFont("helvetica", "normal"); d.setFontSize(11); d.setTextColor(94, 90, 84);
    d.text(`${nome ? nome + " · " : ""}${comAno(a.data)} a ${comAno(b.data)}`, 20, 34);
    let y = 50;
    const linha = (cs, negrito) => {
      d.setFont("helvetica", negrito ? "bold" : "normal"); d.text(cs[0], 20, y);
      [112, 150, 190].forEach((x, i) => d.text(cs[i + 1], x, y, { align: "right" }));
      d.setDrawColor(236, 233, 228); d.line(20, y + 3, 190, y + 3); y += 10;
    };
    linha(["Medida", comAno(a.data), comAno(b.data), "Mudou"], true);
    d.setTextColor(28, 28, 28);
    linhasComparacao().forEach(([n, v, w]) => linha([n === "Peso" ? "Peso (kg)" : n + " (cm)", txt(fmt(v)), txt(fmt(w)), txt(mudou(v, w))]));
    d.setFontSize(9); d.setTextColor(94, 90, 84); d.text("D = direito, E = esquerdo. Gerado pelo RotinaLab.", 20, y + 4);
    return new File([d.output("blob")], `medidas-${b.data || "comparacao"}.pdf`, { type: "application/pdf" });
  }
  async function salvarPdf(botao){
    botao.disabled = true;
    try { await carregarPdf(); await entregar([gerarPdf()]); }
    catch (e) { console.error(e); RL.avisar("Não deu pra gerar o PDF. Confere a internet."); }
    botao.disabled = false;
  }

  /* ---------------- folhas curtas ---------------- */
  function folhaData(){
    RL.abrirFolha(`<h3>Data da avaliação</h3><label class="campo"><span>Dia</span><input type="date" id="cpData" min="${RL.diaISO()}" value="${esc(perfil().proxima_avaliacao || "")}"></label>
      <button type="button" class="btn" data-f="salvar">Salvar</button><button type="button" class="link-sair" data-f="fechar">Cancelar</button>`, (folha) => folha.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-f]"); if (!b) return;
      if (b.dataset.f === "salvar"){
        const d = folha.querySelector("#cpData").value; if (!d){ RL.avisar("Escolhe o dia."); return; }
        if (!(await guardarProxima(d))) return;
        desenhar(true);
      }
      RL.fecharFolha();
    }));
  }
  function folhaPeso(){
    RL.abrirFolha(`<h3>Registrar peso</h3><p class="ajuda">Um por dia. Se já tiver o de hoje, troca pelo novo.</p><label class="campo"><span>Peso (kg)</span><input type="text" inputmode="decimal" id="cpPeso" maxlength="6" autocomplete="off"></label>
      <button type="button" class="btn" data-f="salvar">Salvar</button><button type="button" class="link-sair" data-f="fechar">Cancelar</button>`, (folha) => folha.addEventListener("click", async (e) => {
      const bt = e.target.closest("[data-f]"); if (!bt) return;
      if (bt.dataset.f === "salvar"){
        const p = num(folha.querySelector("#cpPeso").value), h = RL.diaISO(), b = db();
        if (!p || p < 25 || p > 300){ RL.avisar("Confere o peso."); return; }
        bt.disabled = true;
        const ja = s.pesos.find(x => x.data === h);
        if (b){
          const r = ja ? await b.from("ritual_pesos").update({ peso_kg: p }).eq("id", ja.id).select().single() : await b.from("ritual_pesos").insert({ data: h, peso_kg: p }).select().single();
          if (r.error){ RL.avisar("Não deu pra salvar. Confere a internet."); bt.disabled = false; return; }
          if (ja) Object.assign(ja, r.data); else s.pesos.push(r.data);
        } else if (ja) ja.peso_kg = p; else s.pesos.push({ id: "p" + Date.now(), data: h, peso_kg: p });
        RL.avisar("Peso salvo ✓"); desenhar(true);
      }
      RL.fecharFolha();
    }));
  }
  function folhaPesos(){
    RL.abrirFolha(`<h3>Pesos registrados</h3><div class="lista">${s.pesos.slice().reverse().map(p => `<div class="li"><span class="txt">${fmt(num(p.peso_kg))} kg<span class="s">${comAno(p.data)}</span></span><button type="button" class="x apagar" data-f="apagar" data-id="${p.id}">Apagar</button></div>`).join("")}</div><button type="button" class="link-sair" data-f="fechar">Fechar</button>`, (folha) => folha.addEventListener("click", async (e) => {
      const bt = e.target.closest("[data-f]"); if (!bt) return;
      if (bt.dataset.f === "apagar"){
        if (!confirm("Apagar este peso?")) return;
        const b = db();
        if (b){ const { error } = await b.from("ritual_pesos").delete().eq("id", bt.dataset.id); if (error){ RL.avisar("Não deu pra apagar."); return; } }
        s.pesos = s.pesos.filter(p => String(p.id) !== bt.dataset.id); desenhar(true);
      }
      RL.fecharFolha();
    }));
  }
  function folhaDatas(){
    const lista = (id, marcado) => `<select id="${id}">${s.avals.map(a => `<option value="${a.id}" ${a.id === marcado ? "selected" : ""}>${a.data ? comAno(a.data) : "Sem data"}${a.antiga ? " (antiga)" : ""}</option>`).join("")}</select>`;
    RL.abrirFolha(`<h3>Trocar datas</h3><label class="campo"><span>Antes</span>${lista("cpAntes", s.antes)}</label><label class="campo"><span>Depois</span>${lista("cpDepois", s.depois)}</label>
      <button type="button" class="btn" data-f="salvar">Comparar</button><button type="button" class="link-sair" data-f="fechar">Cancelar</button>`, (folha) => folha.addEventListener("click", (e) => {
      const b = e.target.closest("[data-f]"); if (!b) return;
      if (b.dataset.f === "salvar"){
        const x = folha.querySelector("#cpAntes").value, y = folha.querySelector("#cpDepois").value;
        if (x === y){ RL.avisar("Escolhe duas avaliações diferentes."); return; }
        s.antes = x; s.depois = y; desenhar();
      }
      RL.fecharFolha();
    }));
  }
  function folhaFoto(pose){
    const a = achar(s.id);
    RL.abrirFolha(`<div class="foto-grande"><img id="cpGrande" alt=""></div><button type="button" class="link-sair" data-f="fechar">Fechar</button>`, (folha) => {
      urlDaFoto(a.fotos[pose]).then(u => { if (u) folha.querySelector("#cpGrande").src = u; });
      folha.addEventListener("click", (e) => { if (e.target.closest("[data-f]")) RL.fecharFolha(); });
    });
  }

  /* ---------------- toques ---------------- */
  function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.mais != null) return RL.abrirAba("mais");
    if (d.ir) return ir(d.ir);
    if (d.nova != null){ s.editando = null; return ir("medidas"); }
    if (d.mudarData != null) return folhaData();
    if (d.peso != null) return folhaPeso();
    if (d.pesos != null) return folhaPesos();
    if (d.fecharMedidas != null){ const v = s.editando ? "ver" : "inicio"; s.editando = null; return ir(v); }
    if (d.salvarMedidas != null) return salvarMedidas(b);
    if (d.abrir){ s.id = d.abrir; return ir("fotos"); }
    if (d.ver){ s.id = d.ver; return ir("ver"); }
    if (d.foto) return tocarFoto(d.foto);
    if (d.verFoto) return folhaFoto(d.verFoto);
    if (d.concluir != null){
      RL.avisar(d.concluir === "depois" ? "Salvo. As fotos que faltam ficam pra depois." : "Avaliação salva ✓");
      return ir(d.concluir !== "depois" && novas().length >= 2 ? "comparar" : "inicio");
    }
    if (d.corrigir != null){ s.editando = s.id; return ir("medidas"); }
    if (d.apagar != null) return apagarAvaliacao();
    if (d.trocarDatas != null) return folhaDatas();
    if (d.pose){ s.pose = d.pose; return desenhar(true); }
    if (d.montagem) return salvarMontagem(d.montagem === "uma" ? [s.pose] : posesComuns().map(([p]) => p), b);
    if (d.pdf != null) return salvarPdf(b);
  }
  function aoMudar(e){
    if (e.target.id === "cpArquivo" && e.target.files[0]) enviarFoto(e.target.files[0]);
    if (e.target.dataset.metrica != null){ s.metrica = e.target.value; desenhar(true); }
  }
  function aoDigitar(e){
    if (e.target.dataset.med && !s.editando) localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify(Object.assign(lerFormulario(), { dia: RL.diaISO() })));
  }

  window.RL_Corpo = {
    async render(container){
      el = container;
      const minha = ++vez;
      el.innerHTML = `<div class="corpo"><p class="ajuda">Carregando…</p></div>`;
      const raiz = el.querySelector(".corpo");
      el.onclick = aoClicar;
      raiz.addEventListener("change", aoMudar);
      raiz.addEventListener("input", aoDigitar);
      s.vista = "inicio"; s.editando = null;
      window.scrollTo(0, 0);
      const ok = await carregar();
      if (minha !== vez || !raiz.isConnected) return;
      if (!ok){ raiz.innerHTML = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button><div class="c em-breve"><b>Não consegui abrir agora</b>Confere a internet e tenta de novo.</div>`; return; }
      desenhar();
    },
    // ao sair da conta, nada de medidas ou fotos fica na memória do aparelho
    limpar(){
      vez++;
      Object.values(s.fotos).forEach(u => URL.revokeObjectURL(u));
      Object.assign(s, { avals: [], pesos: [], id: null, antes: null, depois: null, fotos: {}, pronto: {} });
      localStorage.removeItem(CHAVE_RASCUNHO);
    }
  };
})();
