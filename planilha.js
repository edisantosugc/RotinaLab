/* =========================================================================
   RotinaLab — "Atualizar planilha": ela escolhe o PDF do treino, o app lê
   (planilha-leitor.js), mostra tudo pra conferir e só salva quando ela manda.
   O PDF é lido no próprio aparelho e não fica guardado em lugar nenhum.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  const DIAS = [[1, "Seg"], [2, "Ter"], [3, "Qua"], [4, "Qui"], [5, "Sex"], [6, "Sáb"], [0, "Dom"]];
  let tela = null, p = null, abertos = {}, atuais = [];
  const db = () => (RL.estado.usuario ? RL.db : null), uid = () => RL.estado.usuario.id;
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const mais = (iso, n) => { const d = lerData(iso); d.setDate(d.getDate() + n); return RL.diaISO(d); };
  const curta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const segunda = (iso) => mais(iso, -((lerData(iso).getDay() + 6) % 7));
  // último dia com treino na última semana
  const fim = () => { const s = p.cronograma.semanas, u = s[s.length - 1] || {}, d = Math.max(0, ...Object.keys(u).map(k => (Number(k) + 6) % 7)); return mais(p.inicio, (s.length - 1) * 7 + d); };

  let lib = null;
  function carregarLib(){
    if (window.pdfjsLib) return Promise.resolve();
    if (!lib) lib = new Promise((ok, erro) => { const t = document.createElement("script"); t.src = "vendor/pdf.min.js"; t.onload = ok; t.onerror = () => { lib = null; t.remove(); erro(new Error("leitor")); }; document.head.appendChild(t); }).then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js"; });
    return lib;
  }
  async function lerPdf(arquivo){
    await carregarLib();
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), isEvalSupported: false }).promise, pgs = [];
    for (let n = 1; n <= Math.min(doc.numPages, 30); n++){ const g = await doc.getPage(n), v = g.getViewport({ scale: 1 }), t = await g.getTextContent(); pgs.push(t.items.map(i => ({ x: i.transform[4], y: v.height - i.transform[5], l: i.width, t: i.str }))); }
    doc.destroy();
    if (pgs.reduce((s, g) => s + g.length, 0) < 20) throw new Error("imagem");
    return window.RL_LeitorPlanilha.ler(pgs);
  }

  /* ---------------- tela ---------------- */
  function fechar(){ if (tela){ tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); } p = null; }
  function abrir(){
    fechar(); abertos = {};
    tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo"></div>`;
    tela.addEventListener("click", clique); tela.addEventListener("change", mudou);
    document.body.appendChild(tela); document.body.classList.add("sem-rolagem"); pintar();
    carregarLib().catch(() => {});
  }
  const topo = (a, b) => `<div class="cab com-pil"><div><small>${a}</small><h2>${b}</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>`;
  const qtd = (e) => `${e.series}×${e.tempo_seg ? e.tempo_seg + " seg" : e.reps || ""}`;
  const descanso = (s) => s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} seg`;
  function pintar(){
    if (!tela) return; const m = tela.querySelector(".miolo"), y = tela.scrollTop;
    if (!p){ m.innerHTML = `${topo("treino", "Atualizar planilha")}<div class="c"><b>Suba o PDF da planilha nova</b><p class="sub mt8">O app lê o cronograma, os treinos, as séries e os descansos. Nada muda até você conferir e salvar.</p><button type="button" class="btn mt12" data-escolher>Escolher o PDF</button></div><input type="file" accept="application/pdf,.pdf" class="oculto" id="plArq"><p class="nota">Suas cargas e seu histórico continuam: o app reconhece o exercício pelo nome. O PDF é lido aqui no aparelho e não fica guardado.</p>`; return; }
    const n = p.treinos.reduce((s, t) => s + t.blocos.reduce((a, b) => a + b.exercicios.length, 0), 0), duv = p.treinos.reduce((s, t) => s + t.duvidas.length, 0), hoje = RL.diaISO(), estaSeg = segunda(hoje), prox = mais(estaSeg, 7), m2 = mexeNosAtuais();
    m.innerHTML = `${topo("confira antes de salvar", "Planilha lida")}
      <div class="c"><label class="campo"><span>Nome do programa</span><input type="text" id="plNome" maxlength="60" value="${esc(p.nome)}"></label><span class="sub">${p.treinos.length} treinos · ${n} exercícios · ${p.cronograma.semanas.length} ${p.cronograma.semanas.length === 1 ? "semana" : "semanas"}</span></div>
      ${p.avisos.length || duv ? `<div class="dt-aviso"><b>Pra conferir</b>${p.avisos.map(a => `<br>${esc(a)}`).join("")}${duv ? `<br>${duv} ${duv === 1 ? "ponto marcado" : "pontos marcados"} nos treinos abaixo.` : ""}</div>` : ""}
      <p class="secao">Começa quando</p><div class="chips">${[[estaSeg, "Esta semana"], [prox, "Semana que vem"]].map(([d, t]) => `<button type="button" class="chip ${p.inicio === d ? "on" : ""}" data-ini="${d}">${t} · ${curta(d)}</button>`).join("")}<label class="chip pl-data ${![estaSeg, prox].includes(p.inicio) ? "on" : ""}">Outra data<input type="date" id="plIni" value="${p.inicio}"></label></div>
      <p class="sub mt8">De segunda, ${curta(p.inicio)}, até ${curta(fim())}.${m2 ? " " + m2 : ""}</p>
      <p class="secao">Cronograma</p><div class="c"><div class="pl-cron" style="--s:${p.cronograma.semanas.length}"><small></small>${p.cronograma.semanas.map((_, i) => `<small>S${i + 1}</small>`).join("")}${DIAS.map(([d, t]) => `<small>${t}</small>${p.cronograma.semanas.map((s, i) => { const c = s[String(d)]; return `<button type="button" class="${c ? "t" : ""}" data-cel="${i}|${d}" aria-label="${t}, semana ${i + 1}">${c ? c.slice(1) : "–"}</button>`; }).join("")}`).join("")}</div><p class="sub mt8">Número do treino em cada dia. Toque pra trocar.</p></div>
      <p class="secao">Treinos</p>${p.treinos.map((t, ti) => cartao(t, ti)).join("")}
      <button type="button" class="btn mt12" data-salvar>Salvar e usar esta planilha</button><button type="button" class="link-sair" data-de-novo>Escolher outro PDF</button>`;
    tela.scrollTop = y;
  }
  function cartao(t, ti){
    const n = t.blocos.reduce((a, b) => a + b.exercicios.length, 0), ab = abertos[ti], dv = (b, e) => t.duvidas.filter(d => d[0] === b && d[1] === e).map(d => `<span class="pl-duv">${esc(d[2])}</span>`).join("");
    return `<div class="c dt-ref"><button type="button" class="dt-cab" data-abre="${ti}"><span class="txt"><b>${esc(t.nome)}</b><span class="sub">${t.blocos.length} blocos · ${n} exercícios${t.duvidas.length ? ` · <span class="pl-duv">${t.duvidas.length} pra conferir</span>` : ""}</span></span><span class="dt-seta">${ab ? "▴" : "▾"}</span></button>
      ${ab ? t.blocos.map((b, bi) => `<div class="pl-bl"><div class="bl-cab"><b>${esc(b.nome)}</b><span>${b.tipo === "tabata" ? `Tabata ${b.tabata.faz}/${b.tabata.descansa} × ${b.tabata.rodadas}` : `descanso ${descanso(b.descanso_seg)}`}</span></div>${b.instrucao ? `<p class="instr">${esc(b.instrucao)}</p>` : ""}${dv(bi, null)}${b.exercicios.map((e, ei) => `<button type="button" class="ex-linha toque" data-ed="${ti}|${bi}|${ei}"><span class="txt"><span>${esc(e.nome)}</span>${dv(bi, ei)}</span><span class="q">${esc(qtd(e))} ✎</span></button>`).join("")}<button type="button" class="link-sair" data-edb="${ti}|${bi}">Mudar bloco ou adicionar exercício</button></div>`).join("") : ""}</div>`;
  }
  // o que acontece com os programas que batem com as datas novas
  const batem = () => ({ troca: atuais.filter(a => a.inicio >= p.inicio && a.inicio <= fim()), corta: atuais.filter(a => a.inicio < p.inicio && a.fim >= p.inicio) });
  function mexeNosAtuais(){ const { troca, corta } = batem(), l = []; troca.forEach(a => l.push(`Substitui ${a.nome} (${curta(a.inicio)}).`)); corta.forEach(a => l.push(`${a.nome} termina em ${curta(mais(p.inicio, -1))}.`)); return l.map(esc).join(" "); }

  /* ---------------- toques ---------------- */
  async function mudou(e){
    if (e.target.id === "plNome") p.nome = e.target.value.trim() || p.nome;
    if (e.target.id === "plIni" && e.target.value){ const s = segunda(e.target.value); if (s !== e.target.value) RL.avisar(`O programa começa na segunda: ${curta(s)}.`); p.inicio = s; pintar(); }
    if (e.target.id === "plArq" && e.target.files[0]){
      const b = tela.querySelector("[data-escolher]"), arq = e.target.files[0]; e.target.value = "";
      b.disabled = true; b.textContent = "Lendo a planilha...";
      try {
        const r = await lerPdf(arq); if (!tela) return;
        if (!r.treinos.length) throw new Error("modelo");
        if (!r.cronograma) r.cronograma = { semanas: Array.from({ length: 4 }, () => Object.fromEntries(r.treinos.slice(0, 5).map((t, i) => [String(i + 1), t.codigo]))) };
        const bb = db(); if (bb){ const { data, error } = await bb.from("ritual_programas").select("id, nome, inicio, fim").eq("user_id", uid()); if (error) throw error; atuais = data || []; }
        const h = RL.diaISO(), ult = atuais.map(a => a.fim).sort().pop();
        // sugere a segunda depois do programa atual; sem programa, a próxima segunda
        r.inicio = ult && ult >= h ? segunda(mais(ult, 7)) : mais(segunda(h), 7);
        p = r; tela.scrollTop = 0; pintar();
      } catch (x) {
        console.error(x); if (!tela) return; b.disabled = false; b.textContent = "Escolher o PDF";
        RL.avisar(x.message === "imagem" ? "Esse PDF é uma foto, não dá pra ler. Me manda no chat." : x.message === "modelo" ? "Não entendi esse modelo de planilha. Me manda no chat." : x.message === "leitor" ? "Precisa de internet pra abrir o leitor." : "Não consegui ler esse arquivo. Tenta de novo.");
      }
    }
  }
  async function clique(e){
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.x != null){ if (!p || confirm("Sair sem salvar a planilha?")) fechar(); return; }
    if (d.escolher != null) return tela.querySelector("#plArq").click();
    if (d.deNovo != null){ p = null; abertos = {}; tela.scrollTop = 0; return pintar(); }
    if (d.ini){ p.inicio = d.ini; return pintar(); }
    if (d.abre){ abertos[d.abre] = !abertos[d.abre]; return pintar(); }
    if (d.cel) return folhaCelula(...d.cel.split("|").map(Number));
    if (d.ed) return folhaExercicio(...d.ed.split("|").map(Number));
    if (d.edb) return folhaBloco(...d.edb.split("|").map(Number));
    if (d.salvar != null) return salvar(b);
  }
  const voltarRolagem = () => { RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela); };
  const semDuvida = (ti, bi, ei) => { const t = p.treinos[ti]; t.duvidas = t.duvidas.filter(d => !(d[0] === bi && d[1] === ei)); };
  function folhaCelula(i, dia){
    RL.abrirFolha(`<h3>${DIAS.find(x => x[0] === dia)[1]}, semana ${i + 1}</h3>${p.treinos.map(t => `<button type="button" class="op ${p.cronograma.semanas[i][String(dia)] === t.codigo ? "on" : ""}" data-k="${esc(t.codigo)}"><span><b>${esc(t.nome)}</b></span></button>`).join("")}<button type="button" class="op" data-k=""><span><b>Sem treino</b><span class="s">dia de cardio</span></span></button>`, (f) => f.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (!b) return; if (b.dataset.k) p.cronograma.semanas[i][String(dia)] = b.dataset.k; else delete p.cronograma.semanas[i][String(dia)]; voltarRolagem(); pintar(); }));
  }
  function folhaExercicio(ti, bi, ei){
    const b = p.treinos[ti].blocos[bi], novo = ei == null, x = novo ? { nome: "", series: 3, reps: "10" } : b.exercicios[ei];
    RL.abrirFolha(`<h3>${novo ? "Novo exercício" : "Corrigir exercício"}</h3><label class="campo"><span>Nome</span><input type="text" id="exN" maxlength="80" value="${esc(x.nome)}"></label><div class="duas"><label class="campo"><span>Séries</span><input type="text" inputmode="numeric" id="exS" maxlength="2" value="${x.series || 1}"></label><label class="campo"><span>Repetições ou tempo</span><input type="text" id="exR" maxlength="16" value="${esc(x.tempo_seg ? x.tempo_seg + " seg" : x.reps || "")}" placeholder="10+10 ou 30 seg"></label></div><button type="button" class="btn" data-k="ok">${novo ? "Adicionar" : "Salvar"}</button>${novo ? "" : `<button type="button" class="link-sair perigo" data-k="tira">Tirar do treino</button>`}<button type="button" class="link-sair" data-k="nao">Cancelar</button>`, (f) => f.addEventListener("click", (e) => {
      const k = e.target.closest("[data-k]"); if (!k) return;
      if (k.dataset.k === "ok"){
        const nome = f.querySelector("#exN").value.trim(), s = Number(f.querySelector("#exS").value), r = f.querySelector("#exR").value.trim(), t = r.match(/^(\d+)\s*(seg|s|min)\b/i);
        if (!nome || !(s >= 1 && s <= 20) || !r){ RL.avisar("Confere nome, séries e repetições."); return; }
        const q = Object.assign({ nome, series: s }, t ? { tempo_seg: Number(t[1]) * (/min/i.test(t[2]) ? 60 : 1) } : { reps: r });
        if (novo) b.exercicios.push(q); else { b.exercicios[ei] = q; semDuvida(ti, bi, ei); }
      }
      if (k.dataset.k === "tira"){ if (b.exercicios.length === 1){ RL.avisar("O bloco ficaria vazio."); return; } b.exercicios.splice(ei, 1); p.treinos[ti].duvidas = p.treinos[ti].duvidas.filter(d => !(d[0] === bi && d[1] === ei)).map(d => d[0] === bi && d[1] > ei ? [d[0], d[1] - 1, d[2]] : d); }
      voltarRolagem(); pintar();
    }));
  }
  function folhaBloco(ti, bi){
    const b = p.treinos[ti].blocos[bi], tb = b.tabata || { faz: 20, descansa: 10, rodadas: 8 }; let tab = b.tipo === "tabata";
    const c = (id, n, v) => `<label class="campo"><span>${n}</span><input type="text" inputmode="numeric" id="${id}" maxlength="4" value="${v}"></label>`;
    const html = () => `<div class="puxador"></div><h3>Mudar bloco</h3><label class="campo"><span>Nome</span><input type="text" id="blN" maxlength="40" value="${esc(b.nome)}"></label><div class="seg seg2"><button type="button" class="${tab ? "" : "on"}" data-t="0">Circuito</button><button type="button" class="${tab ? "on" : ""}" data-t="1">Tabata</button></div><div class="duas mt12">${tab ? c("tbF", "Faz (seg)", tb.faz) + c("tbD", "Descansa (seg)", tb.descansa) + c("tbR", "Rodadas", tb.rodadas) : c("blD", "Descanso (seg)", b.descanso_seg)}</div><label class="campo"><span>Instrução</span><input type="text" id="blI" maxlength="300" value="${esc(b.instrucao || "")}"></label><button type="button" class="btn" data-k="ok">Salvar</button><button type="button" class="btn cont mt8" data-k="mais">+ Adicionar exercício</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`;
    RL.abrirFolha("", (f) => { f.innerHTML = html(); f.addEventListener("click", (e) => {
      const k = e.target.closest("button"); if (!k) return;
      if (k.dataset.t){ b.nome = f.querySelector("#blN").value.trim() || b.nome; tab = k.dataset.t === "1"; f.innerHTML = html(); return; }
      if (k.dataset.k === "mais"){ voltarRolagem(); return folhaExercicio(ti, bi, null); }
      if (k.dataset.k === "ok"){
        const v = (id) => Number(f.querySelector("#" + id).value), ins = f.querySelector("#blI").value.trim();
        if (tab ? !(v("tbF") > 0 && v("tbD") >= 0 && v("tbR") > 0) : !(v("blD") >= 0)){ RL.avisar("Confere os números."); return; }
        b.nome = f.querySelector("#blN").value.trim() || b.nome; if (ins) b.instrucao = ins; else delete b.instrucao;
        if (tab){ b.tipo = "tabata"; b.tabata = { faz: v("tbF"), descansa: v("tbD"), rodadas: v("tbR") }; } else { b.tipo = "circuito"; delete b.tabata; b.descanso_seg = v("blD"); }
        semDuvida(ti, bi, null);
      }
      voltarRolagem(); pintar();
    }); });
  }

  /* ---------------- salvar ---------------- */
  async function salvar(botao){
    const usados = new Set(p.cronograma.semanas.flatMap(s => Object.values(s)));
    if (!usados.size){ RL.avisar("Coloque pelo menos um treino no cronograma."); return; }
    const perdido = [...usados].find(c => !p.treinos.some(t => t.codigo === c)); if (perdido){ RL.avisar(`O cronograma usa o Treino ${perdido.slice(1)}, que não está na planilha. Troque esse dia.`); return; }
    const n = p.treinos.reduce((s, t) => s + t.duvidas.length, 0), { troca, corta } = batem();
    if (n && !confirm(`Ainda ${n === 1 ? "tem 1 ponto" : `tem ${n} pontos`} pra conferir. Salvar assim mesmo?`)) return;
    if (troca.length && !confirm(`Substituir ${troca.map(a => a.nome).join(", ")}? Os treinos que você já fez e as cargas continuam guardados.`)) return;
    const b = db(); if (!b){ RL.avisar("Na prévia nada é salvo."); return; }
    botao.disabled = true; botao.textContent = "Salvando...";
    const falhou = (e) => { console.error(e); RL.avisar("Não deu pra salvar. Nada mudou no seu treino."); botao.disabled = false; botao.textContent = "Salvar e usar esta planilha"; };
    const novo = await b.from("ritual_programas").insert({ nome: p.nome, origem: "planilha em PDF", inicio: p.inicio, fim: fim(), cronograma: p.cronograma }).select("id").single(); if (novo.error) return falhou(novo.error);
    const tr = await b.from("ritual_treinos").insert(p.treinos.map((t, i) => ({ programa_id: novo.data.id, codigo: t.codigo, nome: t.nome, ordem: i + 1, blocos: t.blocos })));
    if (tr.error){ await b.from("ritual_programas").delete().eq("id", novo.data.id); return falhou(tr.error); }
    // só mexe no antigo depois que o novo está inteiro no banco
    for (const a of corta){ const r = await b.from("ritual_programas").update({ fim: mais(p.inicio, -1) }).eq("id", a.id); if (r.error) console.error(r.error); }
    if (troca.length){ const r = await b.from("ritual_programas").delete().in("id", troca.map(a => a.id)); if (r.error) console.error(r.error); }
    RL.avisar("Planilha salva ✓"); fechar(); RL.abrirAba("treino");
  }
  window.RL_Planilha = { abrir, limpar(){ atuais = []; fechar(); } };
})();
