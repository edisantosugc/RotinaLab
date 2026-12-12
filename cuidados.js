/* =========================================================================
   RotinaLab — aba Cuidados: cronograma do cabelo e skincare.
   Cabelo: dias principais fixos (ex.: dia sim, dia não) seguem um ciclo; nos
   dias livres a lavagem comum é opcional e não mexe no ciclo. Tratamento que
   não deu pra fazer espera. Reconstrução nunca entra sozinha.
   Sugestões por regra, e só mudam alguma coisa se ela aceitar. Sem IA.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"], LETRA = ["D", "S", "T", "Q", "Q", "S", "S"];
  const CICLO = ["hidratacao", "nutricao", "hidratacao", "umectacao", "hidratacao", "nutricao", "leve"];
  const SH = ["Shampoo só na raiz", "a espuma que desce já limpa o comprimento"], CO = ["Condicionador", "do meio pras pontas, 2 a 3 min"], FI = ["Creme de pentear, pouquinho", "do meio pras pontas"];
  const TIPOS = {
    hidratacao: { nome: "Hidratação", curto: "Hidr.", dica: "máscara de hidratação", funcao: /hidrat/, passos: [SH, ["Máscara de hidratação", "do meio pras pontas, pelo tempo do rótulo"], ["Enxágue bem", "máscara sobrando é o que pesa"], FI] },
    nutricao: { nome: "Nutrição", curto: "Nutr.", dica: "máscara de nutrição", funcao: /nutri/, passos: [SH, ["Máscara de nutrição", "do meio pras pontas, pelo tempo do rótulo"], ["Enxágue bem", "máscara sobrando é o que pesa"], FI] },
    umectacao: { nome: "Umectação", curto: "Umec.", dica: "óleo antes da lavagem", funcao: /umect/, passos: [["Óleo no cabelo seco", "pouco, só do meio pras pontas · 30 min ou durante o treino"], SH, CO, FI] },
    leve: { nome: "Leve", curto: "Leve", dica: "sem máscara, pra tirar o acúmulo", funcao: null, passos: [["Shampoo na raiz, 2 vezes", "massageia com a ponta dos dedos"], CO, FI] },
    reconstrucao: { nome: "Reconstrução", curto: "Recon.", dica: "só nas pontas", funcao: /reconstr/, passos: [SH, ["Reconstrutor só nas pontas", "menos tempo que o rótulo, na primeira vez"], CO, FI] },
    comum: { nome: "Lavagem comum", curto: "comum", dica: "shampoo e condicionador", funcao: null, passos: [SH, CO, FI] },
    nao_lavei: { nome: "Não lavei", curto: "—", dica: "", funcao: null, passos: [] }
  };
  const SINAIS = [["frizz", "Frizz"], ["pontas", "Pontas secas"], ["pesado", "Pesado"], ["duro", "Duro, tipo palha"], ["elastico", "Elástico quando molhado"], ["quebra", "Quebrando"], ["oleoso", "Raiz oleosa"], ["otimo", "Tá ótimo"]];

  let el = null, vez = 0, tela = null;
  const s = { vista: "cabelo", regs: [], prods: [], passos: [], marcas: new Set(), sinais: [], periodo: null, abertas: {} };
  const db = () => (RL.estado.usuario ? RL.db : null), uid = () => RL.estado.usuario.id, perfil = () => RL.estado.perfil || {};
  const hoje = () => RL.diaISO();
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const mais = (iso, n) => { const d = lerData(iso); d.setDate(d.getDate() + n); return RL.diaISO(d); };
  const difDias = (a, b) => Math.round((lerData(b) - lerData(a)) / 864e5);
  const curta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const falhou = (e) => { console.error(e); RL.avisar("Não deu pra salvar. Confere a internet."); return false; };

  /* ---------------- contas do ciclo ---------------- */
  const ciclo = () => (perfil().cabelo_ciclo && perfil().cabelo_ciclo.length ? perfil().cabelo_ciclo : CICLO).filter(t => TIPOS[t]);
  const intervalo = () => Math.max(1, Number(perfil().cabelo_intervalo) || 2);
  const principal = (iso) => { const i = perfil().cabelo_inicio || hoje(); return ((difDias(i, iso) % intervalo()) + intervalo()) % intervalo() === 0; };
  const regDe = (iso) => s.regs.find(r => r.data === iso) || null;
  function proxima(){ // posição que vem agora no ciclo (a última feita + 1)
    const u = s.regs.filter(r => r.posicao != null).sort((a, b) => a.data < b.data ? 1 : -1)[0];
    return u ? (u.posicao + 1) % ciclo().length : 0;
  }
  // próximo tratamento: primeiro o encaixe que ela aceitou, depois a ordem do ciclo
  function daVez(){ const e = perfil().cabelo_extra; return e && TIPOS[e] ? { tipo: e, pos: null } : { tipo: ciclo()[proxima()], pos: proxima() }; }
  function agenda(dias){
    const l = []; let pos = proxima(), extra = perfil().cabelo_extra; const h = hoje();
    for (let i = 0; i < dias; i++){
      const iso = mais(h, i), r = regDe(iso); let tipo = null, feito = !!r;
      if (r) tipo = r.tipo; else if (principal(iso)){ if (extra && TIPOS[extra]){ tipo = extra; extra = null; } else { tipo = ciclo()[pos]; pos = (pos + 1) % ciclo().length; } }
      l.push({ iso, tipo, feito });
    }
    return l;
  }
  const produtoDe = (t) => t.funcao ? s.prods.find(p => p.area === "cabelo" && t.funcao.test(semAcento(p.funcao || ""))) : null;
  const semAcento = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  /* ---------------- carregar ---------------- */
  async function carregar(){
    const b = db();
    if (!b){ if (!s.prods.length) exemplo(); return true; }
    const h = hoje(), [rg, pr, ps, mk, et] = await Promise.all([
      b.from("ritual_cabelo_registros").select("*").eq("user_id", uid()).order("data", { ascending: false }).limit(120),
      b.from("ritual_produtos").select("*").eq("user_id", uid()).order("ordem"),
      b.from("ritual_skincare_passos").select("*").eq("user_id", uid()).order("ordem"),
      b.from("ritual_skincare_marcas").select("passo_id").eq("user_id", uid()).eq("data", h),
      b.from("ritual_cabelo_estados").select("sinais").eq("user_id", uid()).eq("data", h).maybeSingle()
    ]);
    const erro = rg.error || pr.error || ps.error || mk.error || et.error; if (erro){ console.error(erro); return false; }
    s.regs = rg.data || []; s.prods = pr.data || []; s.passos = ps.data || [];
    s.marcas = new Set((mk.data || []).map(m => m.passo_id)); s.sinais = (et.data && et.data.sinais) || [];
    return true;
  }
  function exemplo(){
    s.regs = [{ id: "r1", data: mais(hoje(), -2), tipo: "hidratacao", posicao: 0 }];
    s.prods = [{ id: "p1", area: "cabelo", nome: "Máscara exemplo", funcao: "Hidratação" }, { id: "p2", area: "cabelo", nome: "Óleo exemplo", funcao: "Umectação", acabando: true }, { id: "p3", area: "skincare", nome: "Sabonete exemplo", funcao: "Limpeza" }];
    s.passos = [{ id: "a", periodo: "manha", nome: "Sabonete", detalhe: "exemplo" }, { id: "b", periodo: "manha", nome: "Hidratante (um só)", alterna: ["Creme A", "Creme B"] }, { id: "c", periodo: "noite", nome: "Sabonete" }, { id: "d", periodo: "noite", nome: "Creme" }];
    RL.estado.perfil = Object.assign({ cabelo_inicio: hoje(), cabelo_intervalo: 2 }, RL.estado.perfil || {});
  }

  /* ================= CABELO ================= */
  const passosHtml = (t) => { const p = produtoDe(t); return `<div class="c dt-ref">${t.passos.map(([a, b], i) => { const doProduto = p && (/M[aá]scara|[OÓ]leo|Reconstrutor/.test(a)); return `<div class="cd-ps"><b>${i + 1}</b><span>${a}<span class="sub">${doProduto ? `<strong>${esc(p.nome)}</strong> · ` : ""}${b}</span></span></div>`; }).join("")}</div>`; };
  function telaCabelo(){
    const h = hoje(), r = regDe(h), v = daVez(), t = TIPOS[v.tipo], ehPrincipal = principal(h), n = ciclo().length;
    const cartao = (titulo, sub) => `<div class="c cd-hoje"><b>${titulo}</b><span>${sub}</span></div>`;
    const ordem = v.pos == null ? "encaixe que você aceitou" : `tratamento ${v.pos + 1} de ${n}`;
    const proxDia = agenda(15).slice(1).find(x => x.tipo && !x.feito), quando = proxDia ? (proxDia.iso === mais(h, 1) ? "amanhã" : `${DIAS[lerData(proxDia.iso).getDay()]}, ${curta(proxDia.iso)}`) : "";
    const falta = `<div class="c"><div class="bl-cab"><b>Próximo: ${proxDia ? TIPOS[proxDia.tipo].nome : ""}</b><span>${quando}</span></div></div>`;
    let corpo;
    if (r) corpo = `${cartao(r.tipo === "nao_lavei" ? "Hoje você não lavou" : `Feito: ${TIPOS[r.tipo].nome} ✓`, r.tipo === "nao_lavei" ? "sem problema, o cronograma espera você" : r.posicao == null ? "não mexe no cronograma" : `tratamento ${r.posicao + 1} de ${n}`)}${falta}<button type="button" class="link-sair" data-desfaz="${r.id}">Desfazer o de hoje</button>`;
    else if (ehPrincipal) corpo = `${cartao(`Hoje: ${t.nome}`, `${ordem} · ${t.dica}`)}${passosHtml(t)}
      <button type="button" class="btn" data-fiz="${v.tipo}" data-conta="1">Fiz: ${t.nome}</button><div class="duas mt8"><button type="button" class="btn cont" data-outro>Fiz outro</button><button type="button" class="btn cont" data-fiz="comum">Só lavei</button></div><button type="button" class="link-sair" data-fiz="nao_lavei">Hoje não deu pra lavar</button>`;
    else corpo = `${cartao("Hoje: lavagem comum, se quiser", "shampoo e condicionador · não mexe no cronograma")}${passosHtml(TIPOS.comum)}
      <button type="button" class="btn" data-fiz="comum">Lavei</button><button type="button" class="btn cont mt8" data-fiz="nao_lavei">Hoje não lavei</button><div class="mt12">${falta}</div><button type="button" class="link-sair" data-adianta>Quero adiantar: fazer ${t.nome} hoje</button>`;
    return `${corpo}<div class="dt-links mt12">
      <button type="button" class="op" data-agenda><span><b>Cronograma</b><span class="s">próximos dias, ciclo e histórico</span></span><span class="seta">›</span></button>
      <button type="button" class="op" data-estado><span><b>Como está seu cabelo?</b><span class="s">${s.sinais.length ? s.sinais.map(k => (SINAIS.find(x => x[0] === k) || ["", k])[1].toLowerCase()).join(", ") : "frizz, pontas, peso…"}</span></span><span class="seta">›</span></button>
      <button type="button" class="op" data-recon><span><b>Reconstrução</b><span class="s">só se precisar, com teste do fio</span></span><span class="seta">›</span></button></div>
      ${gavetaProdutos("cabelo")}
      <p class="nota">Não fique horas com o cabelo molhado: tire o excesso com toalha macia, sem esfregar, e deixe num lugar arejado.</p>`;
  }
  async function registrar(tipo, conta){
    const b = db(), v = daVez(), linha = { data: hoje(), tipo, posicao: conta ? v.pos : null };
    if (b){ const { data, error } = await b.from("ritual_cabelo_registros").upsert(Object.assign({ user_id: uid() }, linha), { onConflict: "user_id,data" }).select().single(); if (error) return falhou(error); linha.id = data.id; } else linha.id = "r" + Date.now();
    // fez um tratamento no lugar do encaixe: o encaixe já cumpriu o papel
    if (conta && v.pos == null) await salvarPerfil({ cabelo_extra: null });
    s.regs = s.regs.filter(r => r.data !== linha.data).concat(linha);
    RL.avisar(tipo === "nao_lavei" ? "Anotado ✓" : "Feito ✓"); desenhar(); if (tipo !== "nao_lavei") marcarHoje("banho", true);
    return true;
  }
  async function desfazer(id){
    const b = db(); if (b){ const { error } = await b.from("ritual_cabelo_registros").delete().eq("id", id); if (error) return falhou(error); }
    s.regs = s.regs.filter(r => r.id !== id); desenhar(); marcarHoje("banho", false);
  }
  async function salvarPerfil(c){ if (db()) return RL.salvarPerfil(c); RL.estado.perfil = Object.assign({}, perfil(), c); return true; }
  // marca (ou desmarca) o item do Hoje que corresponde
  async function marcarHoje(tipo, feito){
    const b = db(); if (!b) return;
    const { data } = await b.from("ritual_rotina_itens").select("id").eq("user_id", uid()).eq("tipo", tipo).eq("ativo", true).limit(1); if (!data || !data[0]) return;
    if (feito) await b.from("ritual_rotina_marcas").upsert({ item_id: data[0].id, data: hoje() }, { onConflict: "item_id,data", ignoreDuplicates: true });
    else await b.from("ritual_rotina_marcas").delete().eq("item_id", data[0].id).eq("data", hoje());
  }
  function folhaOutro(){
    RL.abrirFolha(`<h3>O que você fez?</h3><p class="ajuda">Conta no lugar do tratamento de hoje e o ciclo segue.</p>${["hidratacao", "nutricao", "umectacao", "leve"].map(k => `<button type="button" class="op" data-k="${k}"><span><b>${TIPOS[k].nome}</b><span class="s">${TIPOS[k].dica}</span></span></button>`).join("")}<button type="button" class="link-sair" data-k="">Cancelar</button>`, (f) => f.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (!b) return; RL.fecharFolha(); if (b.dataset.k) registrar(b.dataset.k, true); }));
  }

  /* ---------------- telas cheias ---------------- */
  function abrirCheia(html, clique){ fecharCheia(); tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo">${html}</div>`; tela.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.x != null) return fecharCheia(); clique(b, b.dataset); }); document.body.appendChild(tela); document.body.classList.add("sem-rolagem"); return tela; }
  function fecharCheia(){ if (tela){ tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); } }
  const topo = (p, t) => `<div class="cab com-pil"><div><small>${p}</small><h2>${t}</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>`;

  function abrirAgenda(){
    const pintar = () => {
      const dow = lerData(hoje()).getDay(), hist = s.regs.slice().sort((a, b) => a.data < b.data ? 1 : -1).slice(0, 20);
      const antes = Array.from({ length: dow }, (_, i) => { const iso = mais(hoje(), i - dow), r = regDe(iso); return { iso, tipo: r && r.tipo, feito: !!r }; });
      return `${topo("cabelo", "Cronograma")}<div class="c"><div class="cd-ag">${LETRA.map(l => `<small>${l}</small>`).join("")}${antes.concat(agenda(21 - dow)).map(x => `<span class="${x.tipo && !["comum", "nao_lavei"].includes(x.tipo) ? "p" : ""} ${x.iso === hoje() ? "hj" : ""} ${x.iso < hoje() ? "foi" : ""}" aria-label="${curta(x.iso)}: ${x.tipo ? TIPOS[x.tipo].nome : "livre"}"><b>${Number(x.iso.slice(8))}</b>${x.tipo ? TIPOS[x.tipo].curto : "livre"}${x.feito && x.tipo !== "nao_lavei" ? " ✓" : ""}</span>`).join("")}</div></div>
        <div class="c dt-ref"><div class="cd-ps"><span><strong>Ciclo de ${ciclo().length} lavagens</strong><span class="sub">${ciclo().map(t => TIPOS[t].nome).join(" · ")}. Depois recomeça.</span></span></div><div class="cd-ps"><span><strong>Não deu no dia?</strong><span class="sub">O tratamento espera o próximo dia principal. Nenhum é pulado.</span></span></div><div class="cd-ps"><span><strong>Dias livres</strong><span class="sub">A lavagem comum é opcional e não conta no ciclo.</span></span></div></div>
        <button type="button" class="btn cont" data-ciclo>Mudar o ciclo</button>
        ${hist.length ? `<p class="secao">Histórico</p><div class="c dt-ref">${hist.map(r => `<div class="dt-al"><span>${TIPOS[r.tipo].nome}</span><span>${DIAS[lerData(r.data).getDay()].slice(0, 3)}, ${curta(r.data)}</span></div>`).join("")}</div>` : ""}`;
    };
    const t = abrirCheia(pintar(), (b, d) => { if (d.ciclo != null) folhaCiclo(() => { if (tela === t) t.querySelector(".miolo").innerHTML = pintar(); desenhar(); }); });
  }
  function folhaCiclo(des){
    let c = ciclo().slice(), n = intervalo(), ini = perfil().cabelo_inicio || hoje();
    const html = () => `<div class="puxador"></div><h3>Mudar o ciclo</h3><div class="c dt-ref">${c.map((t, i) => `<div class="dt-al"><span>${i + 1}. ${TIPOS[t].nome}</span><span class="num"><button type="button" data-sobe="${i}" ${i ? "" : "disabled"} aria-label="Subir">↑</button><button type="button" class="dt-tira" data-tira="${i}" ${c.length > 1 ? "" : "disabled"} aria-label="Tirar">✕</button></span></div>`).join("")}</div>
      <div class="chips">${["hidratacao", "nutricao", "umectacao", "leve"].map(k => `<button type="button" class="chip" data-poe="${k}">+ ${TIPOS[k].nome}</button>`).join("")}</div>
      <div class="dt-al mt12"><span>Dias principais</span><span class="num"><button type="button" data-n="-1">−</button><b class="cd-int">${n === 1 ? "todo dia" : `a cada ${n}`}</b><button type="button" data-n="1">+</button></span></div>
      <label class="campo mt12"><span>Contando a partir de</span><input type="date" id="cdIni" value="${ini}"></label><button type="button" class="btn" data-k="ok">Salvar</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`;
    RL.abrirFolha("", (f) => { const p = () => { const y = f.scrollTop; f.innerHTML = html(); f.scrollTop = y; }; p();
      f.addEventListener("change", (e) => { if (e.target.id === "cdIni" && e.target.value) ini = e.target.value; });
      f.addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.sobe){ const i = Number(d.sobe); [c[i - 1], c[i]] = [c[i], c[i - 1]]; return p(); }
        if (d.tira){ c.splice(Number(d.tira), 1); return p(); }
        if (d.poe){ if (c.length < 14) c.push(d.poe); return p(); }
        if (d.n){ n = Math.max(1, Math.min(7, n + Number(d.n))); return p(); }
        if (d.k === "ok"){ b.disabled = true; if (!(await salvarPerfil({ cabelo_ciclo: c, cabelo_intervalo: n, cabelo_inicio: ini }))){ b.disabled = false; return; } RL.avisar("Ciclo atualizado ✓"); des(); }
        if (d.k != null){ RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela); } }); });
  }

  // regras do "como está": devolvem [texto, porquê, encaixe ou null]
  function sugerir(){
    const t = (k) => s.sinais.includes(k), v = daVez(), ultU = s.regs.filter(r => r.tipo === "umectacao").map(r => r.data).sort().pop(), diasU = ultU ? difDias(ultU, hoje()) : 99;
    if (!s.sinais.length) return null;
    if (t("elastico")) return ["Faça o <b>teste do fio</b>, na tela Reconstrução.", "Fio que estica demais molhado e não volta pode ter perdido estrutura. É o único caso em que a reconstrução pode ajudar.", null];
    if (t("duro")) return [v.tipo === "hidratacao" ? "Siga com a <b>Hidratação</b>, que já é a próxima." : "Encaixar uma <b>Hidratação</b> antes do próximo. E nada de reconstrução agora.", "Cabelo áspero ou duro pede maciez e deslize, não mais proteína.", v.tipo === "hidratacao" ? null : "hidratacao"];
    if (t("pesado") || t("oleoso")) return [v.tipo === "leve" ? "A próxima já é <b>Leve</b>. Siga assim." : "Encaixar uma lavagem <b>Leve</b> antes do próximo tratamento.", "Pesado ou raiz oleosa costuma ser produto acumulado. Depois, use menos máscara e só do meio pras pontas.", v.tipo === "leve" ? null : "leve"];
    if (t("pontas") || t("frizz")) return diasU >= 7 && !["umectacao", "nutricao"].includes(v.tipo) ? ["Encaixar uma <b>Umectação</b> antes do próximo tratamento.", "O óleo antes da lavagem diminui o atrito e protege as pontas.", "umectacao"] : [`Siga o ciclo: a próxima é <b>${TIPOS[v.tipo].nome}</b>.`, "Ela já ajuda nisso. Nos dias livres, não pule o condicionador.", null];
    if (t("quebra")) return ["Siga o ciclo, com <b>menos atrito</b>: desembarace com condicionador, das pontas pra raiz, com pente largo.", "Ponta já aberta não fecha com produto. Se continuar, um corte pequeno resolve mais. Se cair muito pela raiz, vale uma dermatologista.", null];
    return ["Não muda nada: continue o ciclo.", "Se está bom, é porque o equilíbrio está certo.", null];
  }
  function abrirEstado(){
    const pintar = () => { const g = sugerir(); return `${topo("cabelo", "Como está hoje?")}<div class="c"><div class="chips">${SINAIS.map(([k, n]) => `<button type="button" class="chip ${s.sinais.includes(k) ? "on" : ""}" data-sinal="${k}">${n}</button>`).join("")}</div></div>
      ${g ? `<div class="c"><b>Sugestão</b><p class="mt8">${g[0]}</p><span class="sub mt8">Por quê: ${g[1]}</span></div>${g[2] ? `<button type="button" class="btn" data-aceita="${g[2]}">Aceitar sugestão</button><button type="button" class="btn cont mt8" data-x>Deixar como está</button>` : `<button type="button" class="btn" data-x>Entendi</button>`}` : `<p class="ajuda centro">Toque no que você percebe. Pode ser mais de um.</p>`}`; };
    const t = abrirCheia(pintar(), async (b, d) => {
      if (d.sinal){ s.sinais = d.sinal === "otimo" ? (s.sinais.includes("otimo") ? [] : ["otimo"]) : s.sinais.includes(d.sinal) ? s.sinais.filter(k => k !== d.sinal) : s.sinais.filter(k => k !== "otimo").concat(d.sinal); t.querySelector(".miolo").innerHTML = pintar(); desenhar();
        const bb = db(); if (bb){ const { error } = await bb.from("ritual_cabelo_estados").upsert({ user_id: uid(), data: hoje(), sinais: s.sinais }, { onConflict: "user_id,data" }); if (error) falhou(error); } return; }
      if (d.aceita){ b.disabled = true; if (await salvarPerfil({ cabelo_extra: d.aceita })){ fecharCheia(); RL.avisar("Encaixado ✓"); desenhar(); } else b.disabled = false; }
    });
  }
  function abrirRecon(){
    let r = ""; const ult = s.regs.filter(x => x.tipo === "reconstrucao").map(x => x.data).sort().pop(), recente = ult && difDias(ult, hoje()) < 30;
    const op = (k, a, b) => `<button type="button" class="op ${r === k ? "on" : ""}" data-r="${k}"><span><b>${a}</b><span class="s">${b}</span></span></button>`;
    const pintar = () => `${topo("fora do ciclo", "Reconstrução")}<div class="c"><b>Teste do fio molhado</b><p class="sub mt8">Pegue um fio que caiu, molhado, e puxe de leve.</p></div>
      ${op("bom", "Estica um pouco e volta", "está bem")}${op("duro", "Fica duro ou quebra sem esticar", "precisa de maciez")}${op("elastico", "Estica demais e não volta", "pode ter perdido estrutura")}
      ${r === "bom" ? `<p class="dt-aviso">Não precisa de reconstrução. Siga o ciclo.</p>` : r === "duro" ? `<p class="dt-aviso">Não faça reconstrução agora. Hidratação e umectação ajudam mais.</p>` : r === "elastico" ? (recente ? `<p class="dt-aviso">A última foi em ${curta(ult)}. Espere completar 30 dias.</p>` : `<p class="dt-aviso">Aí pode ajudar, com cuidado: teste numa mecha escondida, espere secar e só continue se ficar macia. Só nas pontas, e 30 dias até a próxima. O efeito é temporário.</p>${regDe(hoje()) ? "" : `<button type="button" class="btn cont" data-fez>Fiz reconstrução hoje</button>`}`) : ""}
      <p class="nota">O app nunca coloca reconstrução sozinho no cronograma.</p>`;
    const t = abrirCheia(pintar(), async (b, d) => { if (d.r){ r = d.r; t.querySelector(".miolo").innerHTML = pintar(); } if (d.fez != null && await registrar("reconstrucao", false)) fecharCheia(); });
  }

  /* ================= SKINCARE ================= */
  const passosDe = (p) => s.passos.filter(x => x.periodo === p).sort((a, b) => a.ordem - b.ordem);
  const produtoDoDia = (p, iso) => p.alterna && p.alterna.length ? p.alterna[Math.abs(difDias("2026-01-01", iso)) % p.alterna.length] : null;
  async function marcarEm(tipo, iso, feito){
    const b = db(); if (!b) return;
    const { data } = await b.from("ritual_rotina_itens").select("id").eq("user_id", uid()).eq("tipo", tipo).eq("ativo", true).limit(1); if (!data || !data[0]) return;
    if (feito) await b.from("ritual_rotina_marcas").upsert({ item_id: data[0].id, data: iso }, { onConflict: "item_id,data", ignoreDuplicates: true });
    else await b.from("ritual_rotina_marcas").delete().eq("item_id", data[0].id).eq("data", iso);
  }
  function telaPele(){
    const per = s.periodo || (new Date().getHours() < 15 ? "manha" : "noite"), l = passosDe(per), ok = (p) => { const x = passosDe(p); return x.length > 0 && x.every(k => s.marcas.has(k.id)); };
    return `<div class="chips mb12">${[["manha", "Manhã"], ["noite", "Noite"]].map(([k, n]) => `<button type="button" class="chip ${per === k ? "on" : ""}" data-per="${k}">${n}${ok(k) ? " ✓" : ""}</button>`).join("")}</div>
      ${l.length ? `<div class="c dt-ref">${l.map(p => { const d = produtoDoDia(p, hoje()), m = s.marcas.has(p.id); return `<button type="button" class="cd-passo" data-passo="${p.id}"><span class="ck ${m ? "ok" : ""}"></span><span class="txt">${esc(p.nome)}<span class="sub">${d ? `<strong>hoje: ${esc(d)}</strong> · amanhã: ${esc(produtoDoDia(p, mais(hoje(), 1)))}` : esc(p.detalhe || "")}</span></span></button>`; }).join("")}</div>${ok(per) ? "" : `<button type="button" class="btn" data-tudo="${per}">Fiz tudo</button>`}` : `<div class="c em-breve"><b>Nenhum passo aqui</b>Monte em Mais → Revisar o primeiro acesso.</div>`}
      <div class="mt12">${gavetaProdutos("skincare")}</div>`;
  }
  async function marcarPassos(ids, liga){
    const b = db();
    if (b){ const r = liga ? await b.from("ritual_skincare_marcas").upsert(ids.map(passo_id => ({ passo_id, data: hoje() })), { onConflict: "passo_id,data", ignoreDuplicates: true }) : await b.from("ritual_skincare_marcas").delete().in("passo_id", ids).eq("data", hoje()); if (r.error) return falhou(r.error); }
    ids.forEach(i => liga ? s.marcas.add(i) : s.marcas.delete(i)); desenhar();
    const p = (s.passos.find(x => x.id === ids[0]) || {}).periodo; if (p) marcarHoje(p === "manha" ? "skincare_manha" : "skincare_noite", passosDe(p).every(x => s.marcas.has(x.id)));
  }

  /* ---------------- produtos (os "acabando" vão pra lista de compras) ---------------- */
  function gavetaProdutos(area){
    const l = s.prods.filter(p => p.area === area), n = l.filter(p => p.acabando).length, ab = s.abertas[area];
    return `<div class="c dt-ref"><button type="button" class="dt-cab" data-gaveta="${area}"><span class="txt"><b>Meus produtos</b><span class="sub">${l.length} cadastrados${n ? ` · ${n} acabando` : ""}</span></span><span class="dt-seta">${ab ? "▴" : "▾"}</span></button>
      ${ab ? `${l.map(p => `<div class="dt-al"><span>${esc(p.nome)}<span class="sub">${esc([p.marca, p.funcao].filter(Boolean).join(" · "))}</span></span><span class="num"><button type="button" class="pil ${p.acabando ? "cd-on" : ""}" data-acab="${p.id}">${p.acabando ? "na lista ✓" : "acabando"}</button><button type="button" class="dt-tira" data-prod="${p.id}" aria-label="Apagar ${esc(p.nome)}">✕</button></span></div>`).join("")}<button type="button" class="link-sair" data-novo-prod="${area}">+ Adicionar produto</button>` : ""}</div>`;
  }
  async function acabando(id){ const p = s.prods.find(x => x.id === id), v = !p.acabando, b = db(); if (b){ const { error } = await b.from("ritual_produtos").update({ acabando: v }).eq("id", id); if (error) return falhou(error); } p.acabando = v; RL.avisar(v ? "Foi pra lista de compras do mês" : "Saiu da lista"); desenhar(); }
  async function apagarProd(id){ const p = s.prods.find(x => x.id === id); if (!confirm(`Apagar "${p.nome}" dos seus produtos?`)) return; const b = db(); if (b){ const { error } = await b.from("ritual_produtos").delete().eq("id", id); if (error) return falhou(error); } s.prods = s.prods.filter(x => x !== p); desenhar(); }
  function novoProd(area){
    const fs = area === "cabelo" ? ["Hidratação", "Nutrição", "Umectação", "Reconstrução", "Finalização", "Shampoo"] : ["Limpeza", "Sérum", "Hidratante", "Protetor solar", "Outro"];
    RL.abrirFolha(`<h3>Novo produto</h3><label class="campo"><span>Nome</span><input type="text" id="npN" maxlength="60"></label><label class="campo"><span>Marca</span><input type="text" id="npM" maxlength="40"></label><label class="campo"><span>Pra que serve</span><select id="npF">${fs.map(x => `<option>${x}</option>`).join("")}</select></label><button type="button" class="btn" data-k="ok">Salvar</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`, (f) => f.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-k]"); if (!b) return;
      if (b.dataset.k === "ok"){ let p = { area, nome: f.querySelector("#npN").value.trim(), marca: f.querySelector("#npM").value.trim() || null, funcao: f.querySelector("#npF").value, ordem: s.prods.length + 1 }; if (!p.nome){ RL.avisar("Dá um nome pro produto."); return; } b.disabled = true; const bb = db(); if (bb){ const r = await bb.from("ritual_produtos").insert(p).select().single(); if (r.error){ falhou(r.error); b.disabled = false; return; } p = r.data; } else p.id = "p" + Date.now(); s.prods.push(p); desenhar(); }
      RL.fecharFolha();
    }));
  }

  /* ---------------- toques ---------------- */
  function desenhar(){
    const raiz = el && el.querySelector(".cuidados"); if (!raiz) return; const d = lerData(hoje());
    raiz.innerHTML = `<div class="cab"><small>${DIAS[d.getDay()]}, ${curta(hoje())}</small><h2>Cuidados</h2></div><div class="seg seg2 mb12">${[["cabelo", "Cabelo"], ["pele", "Skincare"]].map(([k, n]) => `<button type="button" class="${s.vista === k ? "on" : ""}" data-vista="${k}">${n}</button>`).join("")}</div>${s.vista === "cabelo" ? telaCabelo() : telaPele()}`;
  }
  function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.vista){ s.vista = d.vista; return desenhar(); }
    if (d.fiz){ b.disabled = true; return registrar(d.fiz, !!d.conta).then(ok => { if (!ok) b.disabled = false; }); }
    if (d.outro != null) return folhaOutro();
    if (d.adianta != null){ if (confirm(`Registrar ${TIPOS[daVez().tipo].nome} como feita hoje?`)) registrar(daVez().tipo, true); return; }
    if (d.desfaz) return desfazer(d.desfaz);
    if (d.agenda != null) return abrirAgenda();
    if (d.estado != null) return abrirEstado();
    if (d.recon != null) return abrirRecon();
    if (d.per){ s.periodo = d.per; return desenhar(); }
    if (d.passo) return marcarPassos([d.passo], !s.marcas.has(d.passo));
    if (d.tudo) return marcarPassos(passosDe(d.tudo).map(p => p.id), true);
    if (d.gaveta){ s.abertas[d.gaveta] = !s.abertas[d.gaveta]; return desenhar(); }
    if (d.acab) return acabando(d.acab);
    if (d.prod) return apagarProd(d.prod);
    if (d.novoProd) return novoProd(d.novoProd);
  }

  window.RL_Cuidados = {
    async render(container){
      el = container; const minha = ++vez; el.onclick = aoClicar;
      el.innerHTML = `<div class="cuidados"><div class="cab"><small>&nbsp;</small><h2>Cuidados</h2></div><p class="ajuda">Carregando…</p></div>`;
      const raiz = el.querySelector(".cuidados"), ok = await carregar(); if (minha !== vez || !raiz.isConnected) return;
      if (!ok){ raiz.innerHTML = `<div class="cab"><h2>Cuidados</h2></div><div class="c em-breve"><b>Não consegui abrir agora</b>Confere a internet e tenta de novo.</div>`; return; }
      desenhar();
    },
    // texto do cabelo pro item "Banho" da aba Hoje
    async resumo(){
      if (!(await carregar())) return "";
      const r = regDe(hoje()); if (r) return TIPOS[r.tipo].nome.toLowerCase() + (r.tipo === "nao_lavei" ? "" : " ✓");
      return principal(hoje()) ? "hoje: " + TIPOS[daVez().tipo].nome.toLowerCase() : "lavagem comum, se quiser";
    },
    // Constância: anotar o cabelo num dia que já passou. Conta no ciclo se for o tratamento que era a vez naquele dia.
    async registrarEm(iso, tipo){
      if (!(await carregar())){ RL.avisar("Não consegui abrir agora."); return false; }
      const antes = s.regs.filter(r => r.posicao != null && r.data < iso).sort((a, b) => a.data < b.data ? 1 : -1)[0];
      const pos = antes ? (antes.posicao + 1) % ciclo().length : 0, conta = principal(iso) && ciclo()[pos] === tipo;
      const b = db(), linha = { data: iso, tipo, posicao: conta ? pos : null };
      if (b){ const { error } = await b.from("ritual_cabelo_registros").upsert(Object.assign({ user_id: uid() }, linha), { onConflict: "user_id,data" }); if (error) return falhou(error); await marcarEm("banho", iso, tipo !== "nao_lavei"); }
      return true;
    },
    async desfazerEm(iso, id){
      const b = db(); if (b){ const { error } = await b.from("ritual_cabelo_registros").delete().eq("id", id); if (error) return falhou(error); await marcarEm("banho", iso, false); }
      return true;
    },
    abrirPele(periodo){ s.vista = "pele"; s.periodo = periodo; RL.abrirAba("cuidados"); },
    limpar(){ vez++; fecharCheia(); Object.assign(s, { regs: [], prods: [], passos: [], marcas: new Set(), sinais: [], periodo: null, abertas: {} }); }
  };
})();
