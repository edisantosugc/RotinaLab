/* =========================================================================
   RotinaLab — aba Treino.
   Treino do dia pelo cronograma do programa, blocos com instruções,
   peso do corpo ou carga por exercício, treinador por regra, cronômetro,
   descanso com bipe/voz e tela acesa, exercícios por tempo, Tabata,
   cardio guiado na bike e o calendário de constância.
   Os treinos ficam no banco (nunca no código). Nada aqui usa IA.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL;
  const esc = RL.esc;
  const CHAVE_SESSAO = "rl-treino-sessao";
  const CHAVE_MEU_CARDIO = "rl-cardio-meu";
  const LIMITE_SEG = 2 * 60 * 60; // cronômetro para sozinho em 2 horas
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  let el = null;
  const t = { programas: [], programa: null, treinos: [], historico: {}, escolhido: null, vista: "dia", mes: null, carregado: false };
  const db = () => (RL.estado.usuario ? RL.db : null);

  /* ---------------- datas ---------------- */
  const hojeISO = () => RL.diaISO();
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const difDias = (a, b) => Math.round((lerData(b) - lerData(a)) / 864e5);
  const dataCurta = (iso) => { const d = lerData(iso); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const mmss = (seg) => { seg = Math.max(0, Math.round(seg)); return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`; };
  const hhmmss = (seg) => { seg = Math.max(0, Math.floor(seg)); const h = Math.floor(seg / 3600), m = Math.floor(seg % 3600 / 60), s = seg % 60; return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; };
  const chaveEx = (nome) => String(nome || "").trim().toLowerCase();
  const textoSeries = (ex) => `${ex.series}×${ex.tempo_seg ? ex.tempo_seg + " seg" : (ex.reps || "")}`;
  const textoDescanso = (seg) => !seg ? "sem descanso" : seg % 60 === 0 ? `${seg / 60} min` : `${seg} seg`;

  /* ---------------- exemplo pra prévia local (genérico, sem dados pessoais) ---------------- */
  function exemplo(){
    const ini = new Date(); ini.setDate(ini.getDate() - ((ini.getDay() + 6) % 7) - 7); // segunda da semana passada
    const fim = new Date(ini); fim.setDate(fim.getDate() + 25);
    const sem = { 1: "A", 2: "B", 3: "A", 4: "B", 5: "A" };
    t.programas = [{ id: "p", nome: "Programa de exemplo", origem: "prévia", inicio: RL.diaISO(ini), fim: RL.diaISO(fim), cronograma: { semanas: [sem, sem, sem, sem] } }];
    t.treinos = [
      { id: "a", programa_id: "p", codigo: "A", nome: "Treino A · Perna", ordem: 1, blocos: [
        { nome: "Bloco 1", descanso_seg: 60, tipo: "circuito", instrucao: "Faça 1 série de cada exercício, descanse e repita a sequência.", exercicios: [
          { nome: "Agachamento", series: 3, reps: "15" }, { nome: "Afundo", series: 3, reps: "10+10" }, { nome: "Elevação Pélvica", series: 3, reps: "15" }] },
        { nome: "Tabata", descanso_seg: 0, tipo: "tabata", tabata: { faz: 20, descansa: 10, rodadas: 8 }, instrucao: "20 seg fazendo, 10 seg descansando, 8 rodadas.", exercicios: [
          { nome: "Polichinelo" }, { nome: "Agachamento com salto" }] }] },
      { id: "b", programa_id: "p", codigo: "B", nome: "Treino B · Superiores", ordem: 2, blocos: [
        { nome: "Bloco 1", descanso_seg: 60, tipo: "circuito", exercicios: [
          { nome: "Remada", series: 3, reps: "12" }, { nome: "Desenvolvimento", series: 3, reps: "12" }] },
        { nome: "Cárdio", descanso_seg: 60, tipo: "circuito", instrucao: "30 segundos de cada, na sequência.", exercicios: [
          { nome: "Corrida Estacionada", series: 2, tempo_seg: 30 }, { nome: "Pular Corda", series: 2, tempo_seg: 30 }] }] }
    ];
  }

  /* ---------------- carregar ---------------- */
  async function carregar(){
    const b = db();
    if (!b){ if (!t.carregado) exemplo(); escolherPrograma(); t.carregado = true; return; }
    const uid = RL.estado.usuario.id;
    const [progs, sess] = await Promise.all([
      b.from("ritual_programas").select("*").eq("user_id", uid).order("inicio", { ascending: false }),
      b.from("ritual_treino_sessoes").select("data, detalhes").eq("user_id", uid).order("data", { ascending: false }).order("created_at", { ascending: false }).limit(40)
    ]);
    t.programas = progs.data || [];
    escolherPrograma();
    t.treinos = [];
    if (t.programa){
      const { data } = await b.from("ritual_treinos").select("*").eq("programa_id", t.programa.id).order("ordem");
      t.treinos = data || [];
    }
    // histórico: a última vez de cada exercício (pelo nome, vale entre treinos diferentes)
    t.feitoHoje = (sess.data || []).some(s => s.data === hojeISO());
    t.historico = {};
    (sess.data || []).forEach(s => (s.detalhes || []).forEach(d => {
      const k = chaveEx(d.nome);
      if (!t.historico[k]) t.historico[k] = Object.assign({ data: s.data }, d);
    }));
    t.carregado = true;
  }
  // programa de hoje; se não houver, o próximo; se não, o último
  function escolherPrograma(){
    const h = hojeISO();
    const ps = t.programas;
    t.programa = ps.find(p => p.inicio <= h && h <= p.fim)
      || ps.filter(p => p.inicio > h).sort((a, b) => a.inicio < b.inicio ? -1 : 1)[0]
      || ps[0] || null;
  }

  /* ---------------- o que tem hoje ---------------- */
  function programado(iso){
    const p = t.programa;
    if (!p) return { tipo: "sem" };
    if (iso < p.inicio) return { tipo: "antes" };
    if (iso > p.fim) return { tipo: "acabou" };
    const semanas = (p.cronograma && p.cronograma.semanas) || [];
    const semana = Math.floor(difDias(p.inicio, iso) / 7);
    const dow = lerData(iso).getDay();
    const codigo = semanas[semana] && semanas[semana][String(dow)];
    if (!codigo) return { tipo: "cardio", semana, de: semanas.length };
    return { tipo: "treino", codigo, semana, de: semanas.length };
  }
  const treinoPorCodigo = (c) => t.treinos.find(x => x.codigo === c) || null;

  /* ---------------- sessão em andamento (fica guardada no aparelho) ---------------- */
  const lerSessao = () => { try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO) || "null"); } catch (e) { return null; } };
  const guardarSessao = (s) => { if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s)); else localStorage.removeItem(CHAVE_SESSAO); };
  function segundosDeTreino(s){
    if (!s) return 0;
    const agora = s.pausadoEm || Date.now();
    return Math.min(LIMITE_SEG, (agora - s.inicio - (s.pausaTotal || 0)) / 1000);
  }
  function exDaSessao(s, bi, ei){
    const k = `${bi}-${ei}`;
    if (!s.ex[k]){
      const ex = s.blocos[bi].exercicios[ei];
      const h = t.historico[chaveEx(ex.nome)];
      const modo = h && h.modo === "carga" ? "carga" : "corpo";
      const kgs = h && h.modo === "carga" ? (h.series || []).map(x => Number(x.kg) || 0) : [];
      const kgBase = kgs.length ? Math.max(...kgs) : 2;
      s.ex[k] = { modo, series: Array.from({ length: ex.series || 1 }, (_, i) => ({ kg: kgs[i] != null ? kgs[i] : kgBase, feito: false })), obs: (h && h.obs) || "" };
    }
    return s.ex[k];
  }
  const feitasDoEx = (s, bi, ei) => { const e = s.ex[`${bi}-${ei}`]; return e ? e.series.filter(x => x.feito).length : 0; };
  const exCompleto = (s, bi, ei) => feitasDoEx(s, bi, ei) >= (s.blocos[bi].exercicios[ei].series || 1);
  const blocoCompleto = (s, bi) => {
    const b = s.blocos[bi];
    if (b.tipo === "tabata") return !!(s.tabatas && s.tabatas[bi]);
    return b.exercicios.every((_, ei) => exCompleto(s, bi, ei));
  };
  function contarExercicios(s){
    let total = 0, feitos = 0;
    s.blocos.forEach((b, bi) => {
      if (b.tipo === "tabata"){ total++; if (blocoCompleto(s, bi)) feitos++; return; }
      b.exercicios.forEach((_, ei) => { total++; if (exCompleto(s, bi, ei)) feitos++; });
    });
    return { total, feitos };
  }

  /* ---------------- som, voz e tela acesa ---------------- */
  let ac = null, trava = null, querTrava = false;
  function audio(){
    if (!ac){ const A = window.AudioContext || window.webkitAudioContext; if (A) ac = new A(); }
    if (ac && ac.state === "suspended") ac.resume();
    return ac;
  }
  function bipe(freq, dur){
    const a = audio(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = freq || 880;
    o.connect(g); g.connect(a.destination);
    const d = dur || 0.15;
    g.gain.setValueAtTime(0.3, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + d);
    o.start(); o.stop(a.currentTime + d + 0.02);
  }
  function falar(texto){
    try {
      if (!window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = "pt-BR"; u.rate = 1.05;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }
  async function telaAcesa(ligar){
    querTrava = ligar;
    try {
      if (ligar && !trava && navigator.wakeLock){
        trava = await navigator.wakeLock.request("screen");
        trava.addEventListener("release", () => { trava = null; });
      }
      if (!ligar && trava){ await trava.release(); trava = null; }
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && querTrava) telaAcesa(true); });

  /* ---------------- tela cheia (por cima das abas) ---------------- */
  let cheia = null;
  function abrirCheia(html, aoClicar){
    fecharCheia(true);
    cheia = document.createElement("div");
    cheia.className = "tela-cheia";
    cheia.innerHTML = `<div class="miolo">${html}</div>`;
    cheia.addEventListener("click", aoClicar);
    document.body.appendChild(cheia);
    document.body.classList.add("sem-rolagem");
    return cheia;
  }
  function fecharCheia(trocando){
    pararCorredor();
    if (cheia){ cheia.remove(); cheia = null; }
    if (!trocando) document.body.classList.remove("sem-rolagem");
  }

  /* ---------------- corredor de etapas: descanso, exercício por tempo, Tabata, cardio guiado ----------------
     etapas = [{ fase: "FAZ!" , nome, seg, cor: "forte"|"leve", rodada, de }]  (seg 0 = tempo livre, conta pra cima) */
  let corr = null;
  function pararCorredor(){ if (corr){ clearInterval(corr.timer); corr = null; } }
  function correr(cfg){
    pararCorredor();
    audio();
    telaAcesa(true);
    corr = { cfg, i: 0, fimEm: 0, inicioLivre: 0, pausado: false, resta: 0, avisados: {}, decorrido: 0 };
    const iniciarEtapa = () => {
      const et = cfg.etapas[corr.i];
      corr.avisados = {};
      if (et.seg){ corr.fimEm = Date.now() + et.seg * 1000; corr.resta = et.seg; }
      else { corr.inicioLivre = Date.now(); }
      if (et.falar) falar(et.falar);
      desenharCorredor();
    };
    const proxima = () => {
      const et = cfg.etapas[corr.i];
      corr.decorrido += et.seg || Math.round((Date.now() - corr.inicioLivre) / 1000);
      corr.i++;
      if (corr.i >= cfg.etapas.length){
        const total = corr.decorrido;
        bipe(660, 0.5);
        pararCorredor();
        cfg.aoFim(total);
        return;
      }
      bipe(990, 0.35);
      iniciarEtapa();
    };
    corr.proxima = proxima;
    const tique = () => {
      if (!corr || corr.pausado) return;
      const et = cfg.etapas[corr.i];
      if (!et.seg){ atualizarRelogio(); return; }
      corr.resta = (corr.fimEm - Date.now()) / 1000;
      const r = Math.ceil(corr.resta);
      if (r <= 3 && r >= 1 && !corr.avisados[r]){ corr.avisados[r] = 1; bipe(740, 0.12); }
      if (corr.resta <= 0){ proxima(); return; }
      atualizarRelogio();
    };
    iniciarEtapa();
    corr.timer = setInterval(tique, 200);
  }
  function desenharCorredor(){
    if (!corr || !cheia) return;
    const cfg = corr.cfg, et = cfg.etapas[corr.i];
    const prox = cfg.etapas[corr.i + 1];
    const bolinhas = et.de ? `<div class="rodadas">${Array.from({ length: et.de }, (_, k) => `<i class="${k < et.rodada - 1 ? "f" : k === et.rodada - 1 ? "a" : ""}"></i>`).join("")}</div>` : "";
    cheia.querySelector(".miolo").innerHTML = `
      <div class="corredor">
        <p class="fase ${et.cor === "leve" ? "suave" : ""}">${esc(et.fase)}</p>
        <div class="anel ${et.cor === "leve" ? "leve" : ""}" id="crAnel"><div><b id="crTempo">${et.seg ? mmss(et.seg) : "0:00"}</b><span>${et.seg ? "de " + textoDescanso(et.seg) : "tempo livre"}</span></div></div>
        ${bolinhas}
        ${et.nome ? `<p class="cr-nome">${esc(et.nome)}</p>` : ""}
        ${prox && prox.nome && et.cor === "leve" ? `<p class="cr-prox">Próximo: <b>${esc(prox.nome)}</b></p>` : ""}
        ${cfg.nota ? `<p class="nota">${esc(cfg.nota)}</p>` : ""}
        <div class="duas cr-botoes">
          ${et.mais30 ? `<button type="button" class="btn cont" data-cr="mais30">+30 seg</button>` : `<button type="button" class="btn cont" data-cr="pausar">${corr.pausado ? "Continuar" : "Pausar"}</button>`}
          <button type="button" class="btn" data-cr="pular">${et.seg ? (et.botaoPular || "Pular") : "Terminar"}</button>
        </div>
        <button type="button" class="link-sair" data-cr="sair">${esc(cfg.sair || "Sair")}</button>
      </div>`;
    atualizarRelogio();
  }
  function atualizarRelogio(){
    if (!corr || !cheia) return;
    const et = corr.cfg.etapas[corr.i];
    const tempo = cheia.querySelector("#crTempo"), anel = cheia.querySelector("#crAnel");
    if (!tempo) return;
    if (et.seg){
      const r = Math.max(0, corr.resta);
      tempo.textContent = mmss(Math.ceil(r));
      const pct = Math.min(100, Math.max(0, (1 - r / et.seg) * 100));
      anel.style.setProperty("--pct", pct + "%");
    } else {
      const seg = (Date.now() - corr.inicioLivre) / 1000;
      tempo.textContent = mmss(seg);
      anel.style.setProperty("--pct", "100%");
    }
  }
  function cliqueCorredor(e){
    const b = e.target.closest("[data-cr]"); if (!b || !corr) return false;
    const a = b.dataset.cr;
    if (a === "pausar"){
      if (corr.pausado){ corr.pausado = false; corr.fimEm = Date.now() + corr.resta * 1000; }
      else corr.pausado = true;
      desenharCorredor();
    }
    if (a === "mais30"){ corr.fimEm += 30000; corr.resta += 30; const et = corr.cfg.etapas[corr.i]; et.seg += 30; desenharCorredor(); }
    if (a === "pular") corr.proxima();
    if (a === "sair"){ const f = corr.cfg.aoSair; pararCorredor(); if (f) f(); }
    return true;
  }

  /* ---------------- treinador por regra (só nos exercícios com carga) ---------------- */
  function dicaTreinador(nome){
    const h = t.historico[chaveEx(nome)];
    if (!h || h.modo !== "carga" || !(h.series || []).length) return "";
    const kgs = h.series.map(x => Number(x.kg) || 0);
    const todas = h.series.every(x => x.feito);
    const max = Math.max(...kgs), iguais = kgs.every(k => k === kgs[0]);
    const fmt = (k) => String(k).replace(".", ",");
    if (todas && iguais){
      const passo = max < 5 ? 0.5 : 1;
      return `<b>Hora de progredir:</b> da última vez você fechou as ${kgs.length} séries com ${fmt(max)} kg. Tenta ${fmt(max + passo)} kg.`;
    }
    if (!todas) return `<b>Segura a carga:</b> da última vez faltou fechar todas as séries com ${fmt(max)} kg. Mantém ${fmt(max)} kg até fechar todas.`;
    return `<b>Quase lá:</b> da última vez foi ${kgs.map(fmt).join(" / ")} kg. Tenta fechar todas as séries com ${fmt(max)} kg.`;
  }

  /* ================= TELAS DA ABA ================= */
  function desenhar(){
    if (!el || !document.body.contains(el)) return;
    pararRelogioTreino();
    const sessao = lerSessao();
    const nav = `<div class="seg seg-treino">${[["dia", "Treino"], ["cardio", "Cardio"], ["constancia", "Constância"]].map(([k, n]) => `<button type="button" class="${t.vista === k ? "on" : ""}" data-vista="${k}">${n}</button>`).join("")}</div>`;
    if (t.vista === "cardio"){ el.innerHTML = nav + telaCardio(); return; }
    if (t.vista === "constancia"){ el.innerHTML = nav + `<p class="ajuda">Carregando…</p>`; desenharConstancia(nav); return; }
    if (sessao){ el.innerHTML = nav + telaSessao(sessao); ligarRelogioTreino(); return; }
    el.innerHTML = nav + (t.feitoHoje ? `<div class="c linha2"><b>Treino de hoje feito ✓</b><button type="button" class="link-sair sem-mt" data-vista="constancia">ver ou apagar</button></div>` : "") + telaDia() + (t.feitoHoje ? "" : `<button type="button" class="btn cont mt8" data-treino-feito>Treino feito, sem abrir a ficha</button>`) + `<button type="button" class="op mt12" data-planilha><span><b>Atualizar planilha</b><span class="s">mudou o treino? suba o PDF novo</span></span><span class="seta">›</span></button>`;
  }

  // ---------- Treino do dia (antes de começar) ----------
  function telaDia(){
    const h = hojeISO();
    const p = t.programa;
    if (!p) return `<div class="cab"><small>treino</small><h2>Treino</h2></div>
      <div class="c em-breve"><b>Nenhum programa cadastrado ainda</b>Suba o PDF da planilha aqui embaixo.</div>
      <button type="button" class="btn cont" data-vista="cardio">Ir pro cardio</button>`;
    const prog = programado(h);
    const dow = DIAS[new Date().getDay()];
    let aviso = "";
    if (prog.tipo === "antes") aviso = `<div class="c aviso-prog"><b>${esc(p.nome)} começa em ${DIAS[lerData(p.inicio).getDay()]}, ${dataCurta(p.inicio)}</b><span class="sub">Até lá, dá pra treinar escolhendo um dos treinos abaixo.</span></div>`;
    if (prog.tipo === "acabou") aviso = `<div class="c aviso-prog"><b>O programa ${esc(p.nome)} terminou em ${dataCurta(p.fim)}</b><span class="sub">Suba a planilha do próximo mês aqui embaixo. Enquanto isso, dá pra repetir um dos treinos.</span></div>`;

    let codigo = t.escolhido;
    if (!codigo && prog.tipo === "treino") codigo = prog.codigo;
    const tr = codigo && codigo !== "cardio" ? treinoPorCodigo(codigo) : null;
    const semanaTxt = prog.semana != null ? ` · semana ${prog.semana + 1} de ${prog.de}` : "";

    if (!tr && (codigo === "cardio" || prog.tipo === "cardio")){
      const voltarC = t.escolhido ? `<button type="button" class="voltar-lista" data-voltar-lista>‹ Treino de hoje</button>` : "";
    return `${voltarC}<div class="cab com-pil"><div><small>${dow}${semanaTxt}</small><h2>Dia de cardio</h2></div><button type="button" class="pil" data-trocar>trocar ▾</button></div>
        <div class="c"><p>Hoje a ficha está <b>OFF</b>. Na sua rotina, é dia de <b>cardio na bike</b>.</p></div>
        <button type="button" class="btn" data-vista="cardio">Começar cardio guiado</button>
        <button type="button" class="btn cont mt8" data-registrar-cardio>Registrar cardio feito</button>
        <p class="nota">Quer treinar mesmo assim? Toque em "trocar" e escolha um dos treinos.</p>`;
    }
    if (!tr){
      return `<div class="cab"><small>${dow}</small><h2>Treino</h2></div>${aviso}
        <p class="secao">Escolha um treino</p>
        <div class="lista-treinos">${t.treinos.map(x => `<button type="button" class="op" data-escolher="${esc(x.codigo)}"><span><b>${esc(x.nome)}</b><span class="s">${(x.blocos || []).length} blocos</span></span><span class="seta">›</span></button>`).join("") || `<div class="c em-breve">Nenhum treino neste programa.</div>`}</div>`;
    }
    const blocos = (tr.blocos || []).map(b => {
      const exs = b.tipo === "tabata"
        ? `<div class="ex-linha"><span class="txt"><span>Tabata · ${b.tabata.faz}/${b.tabata.descansa} × ${b.tabata.rodadas}</span><span class="sub">${b.exercicios.map(x => esc(x.nome)).join(" · ")}</span></span></div>`
        : b.exercicios.map(x => {
          const hist = t.historico[chaveEx(x.nome)];
          const carga = hist && hist.modo === "carga" ? `última vez: ${Math.max(...hist.series.map(s => Number(s.kg) || 0)).toString().replace(".", ",")} kg` : "";
          return `<div class="ex-linha"><span class="txt"><span>${esc(x.nome)}</span>${carga ? `<span class="sub">${carga}</span>` : ""}</span><span class="q">${textoSeries(x)}</span></div>`;
        }).join("");
      return `<div class="c bloco"><div class="bl-cab"><b>${esc(b.nome)}</b><span>${b.tipo === "tabata" ? "Tabata" : "descanso " + textoDescanso(b.descanso_seg)}</span></div>${b.instrucao ? `<p class="instr">${esc(b.instrucao)}</p>` : ""}${exs}</div>`;
    }).join("");
    const voltar = t.escolhido ? `<button type="button" class="voltar-lista" data-voltar-lista>‹ ${prog.tipo === "antes" || prog.tipo === "acabou" ? "Todos os treinos" : "Treino de hoje"}</button>` : "";
    return `${voltar}<div class="cab com-pil"><div><small>${dow}${semanaTxt}</small><h2>${esc(tr.nome)}</h2></div><button type="button" class="pil" data-trocar>trocar ▾</button></div>
      ${aviso}
      <button type="button" class="btn" data-comecar="${esc(tr.codigo)}">Começar treino</button>
      <p class="secao">Blocos</p>${blocos}
      <button type="button" class="btn" data-comecar="${esc(tr.codigo)}">Começar treino</button>`;
  }

  // ---------- Treino em andamento ----------
  function telaSessao(s){
    const { total, feitos } = contarExercicios(s);
    const blocos = s.blocos.map((b, bi) => {
      if (b.tipo === "tabata"){
        const ok = blocoCompleto(s, bi);
        return `<div class="c bloco"><div class="bl-cab"><b>${esc(b.nome)}</b><span>Tabata · ${b.tabata.faz}/${b.tabata.descansa} × ${b.tabata.rodadas}</span></div>${b.instrucao ? `<p class="instr">${esc(b.instrucao)}</p>` : ""}
          <div class="ex-linha ${ok ? "ok" : ""}"><span class="ck ${ok ? "ok" : ""}"></span><span class="txt"><span>${b.exercicios.map(x => esc(x.nome)).join(" · ")}</span><span class="sub">${b.tabata.rodadas} rodadas, alternando os exercícios</span></span></div>
          <button type="button" class="btn ${ok ? "cont" : ""} mt8" data-tabata="${bi}">${ok ? "Fazer de novo" : "Começar Tabata"}</button></div>`;
      }
      const prontos = b.exercicios.filter((_, ei) => exCompleto(s, bi, ei)).length;
      const linhas = b.exercicios.map((x, ei) => {
        const ok = exCompleto(s, bi, ei);
        const e = s.ex[`${bi}-${ei}`];
        const sub = e && e.modo === "carga" ? e.series.map(z => String(z.kg).replace(".", ",")).join(" / ") + " kg" : (e ? `${feitasDoEx(s, bi, ei)} de ${x.series} séries` : "");
        return `<button type="button" class="ex-linha toque ${ok ? "ok" : ""}" data-ex="${bi}-${ei}"><span class="ck ${ok ? "ok" : ""}"></span><span class="txt"><span class="nome">${esc(x.nome)}</span>${sub ? `<span class="sub">${sub}</span>` : ""}</span><span class="q">${textoSeries(x)}</span></button>`;
      }).join("");
      return `<div class="c bloco"><div class="bl-cab"><b>${esc(b.nome)}</b><span>descanso ${textoDescanso(b.descanso_seg)} · ${prontos} de ${b.exercicios.length}</span></div>${b.instrucao ? `<p class="instr">${esc(b.instrucao)}</p>` : ""}${linhas}</div>`;
    }).join("");
    const parou = segundosDeTreino(s) >= LIMITE_SEG;
    return `<div class="cab"><small>${esc(DIAS[lerData(s.data).getDay()])} · ${feitos} de ${total} feitos</small><h2>${esc(s.treino_nome)}</h2></div>
      <div class="c crono-c"><div class="crono" id="tCrono">${hhmmss(segundosDeTreino(s))}</div>
        ${parou ? `<p class="sub centro">O cronômetro parou sozinho em 2 horas. Encerre quando puder.</p>` : s.pausadoEm ? `<p class="sub centro">pausado</p>` : ""}
        <div class="duas mt8"><button type="button" class="btn cont" data-pausar-treino>${s.pausadoEm ? "Continuar" : "Pausar"}</button><button type="button" class="btn" data-encerrar>Encerrar</button></div></div>
      ${blocos}
      <button type="button" class="btn cont" data-extra>+ Exercício extra</button>
      <button type="button" class="link-sair perigo" data-descartar>Descartar este treino</button>`;
  }
  let relogioTreino = null;
  function ligarRelogioTreino(){
    telaAcesa(true);
    relogioTreino = setInterval(() => {
      const c = document.getElementById("tCrono"); const s = lerSessao();
      if (!c || !s){ pararRelogioTreino(); return; }
      c.textContent = hhmmss(segundosDeTreino(s));
    }, 1000);
  }
  function pararRelogioTreino(){ if (relogioTreino){ clearInterval(relogioTreino); relogioTreino = null; } }

  function comecar(codigo){
    const tr = treinoPorCodigo(codigo); if (!tr) return;
    audio();
    const s = { data: hojeISO(), programa_id: tr.programa_id, treino_codigo: tr.codigo, treino_nome: tr.nome, inicio: Date.now(), pausaTotal: 0, pausadoEm: null,
      blocos: JSON.parse(JSON.stringify(tr.blocos || [])), ex: {}, tabatas: {} };
    guardarSessao(s);
    t.escolhido = null;
    desenhar();
  }
  function pausarTreino(){
    const s = lerSessao(); if (!s) return;
    if (s.pausadoEm){ s.pausaTotal += Date.now() - s.pausadoEm; s.pausadoEm = null; }
    else s.pausadoEm = Date.now();
    guardarSessao(s); desenhar();
  }

  // ---------- Exercício aberto ----------
  function abrirExercicio(bi, ei){
    const s = lerSessao(); if (!s) return;
    const b = s.blocos[bi], x = b.exercicios[ei];
    const e = exDaSessao(s, bi, ei); guardarSessao(s);
    const h = t.historico[chaveEx(x.nome)];
    const ultima = h && h.modo === "carga" ? `última vez: ${Math.max(...h.series.map(z => Number(z.kg) || 0)).toString().replace(".", ",")} kg` : `descanso ${textoDescanso(b.descanso_seg)}`;
    const dica = e.modo === "carga" ? dicaTreinador(x.nome) : "";
    const series = e.series.map((z, i) => {
      if (x.tempo_seg) return `<div class="serie-pc"><span class="n">${i + 1}ª</span><button type="button" class="btn cont mini-tempo" data-tempo="${i}">▶ ${x.tempo_seg} seg</button><button type="button" class="ck-bt" data-serie="${i}"><span class="ck ${z.feito ? "ok" : ""}"></span></button></div>`;
      if (e.modo === "carga") return `<div class="serie"><span class="n">${i + 1}ª</span><button type="button" class="mm" data-kg="${i}" data-d="-1" aria-label="Menos carga">−</button><div class="kg">${String(z.kg).replace(".", ",")} kg<small>${esc(x.reps || "")} reps</small></div><button type="button" class="mm" data-kg="${i}" data-d="1" aria-label="Mais carga">+</button><button type="button" class="ck-bt" data-serie="${i}"><span class="ck ${z.feito ? "ok" : ""}"></span></button></div>`;
      return `<div class="serie-pc"><span class="n">${i + 1}ª</span><span>${esc(x.reps || "")} repetições</span><button type="button" class="ck-bt" data-serie="${i}"><span class="ck ${z.feito ? "ok" : ""}"></span></button></div>`;
    }).join("");
    const ultimoDoBloco = ei === b.exercicios.length - 1;
    const html = `
      <div class="cab com-pil"><div><small>${esc(b.nome)}</small><h2>${esc(x.nome)}</h2></div><button type="button" class="pil" data-fechar-ex aria-label="Fechar">✕</button></div>
      <div class="c"><div class="bl-cab"><b>${x.series} ${x.series > 1 ? "séries" : "série"} × ${x.tempo_seg ? x.tempo_seg + " seg" : esc(x.reps || "")}</b><span>${ultima}</span></div>
        ${b.instrucao ? `<p class="instr">${esc(b.instrucao)}</p>` : ""}
        ${x.tempo_seg ? "" : `<div class="seg seg2"><button type="button" class="${e.modo === "corpo" ? "on" : ""}" data-modo="corpo">Peso do corpo</button><button type="button" class="${e.modo === "carga" ? "on" : ""}" data-modo="carga">Usar carga</button></div>`}
        ${series}
        ${dica ? `<div class="dica">${dica}</div>` : ""}
      </div>
      <label class="campo"><span>Observação (opcional)</span><input type="text" id="exObs" value="${esc(e.obs || "")}" placeholder="ex.: elástico verde" maxlength="120"></label>
      <button type="button" class="btn" data-proximo>${ultimoDoBloco ? "Terminar a volta" : "Próximo exercício"}</button>`;
    abrirCheia(html, (ev) => cliqueExercicio(ev, bi, ei));
  }
  function salvarObs(bi, ei){
    const i = cheia && cheia.querySelector("#exObs"); if (!i) return;
    const s = lerSessao(); if (!s) return;
    exDaSessao(s, bi, ei).obs = i.value.trim(); guardarSessao(s);
  }
  function cliqueExercicio(ev, bi, ei){
    if (cliqueCorredor(ev)) return;
    const b = ev.target.closest("button"); if (!b) return;
    const d = b.dataset;
    const s = lerSessao(); if (!s){ fecharCheia(); return; }
    if (d.fecharEx != null){ salvarObs(bi, ei); fecharCheia(); desenhar(); return; }
    salvarObs(bi, ei);
    const s2 = lerSessao(); const e2 = exDaSessao(s2, bi, ei);
    if (d.modo){ e2.modo = d.modo; guardarSessao(s2); abrirExercicio(bi, ei); return; }
    if (d.kg != null){
      const z = e2.series[Number(d.kg)];
      const passo = z.kg < 5 || (z.kg === 5 && Number(d.d) < 0) ? 0.5 : 1;
      z.kg = Math.max(0, Math.round((z.kg + Number(d.d) * passo) * 10) / 10);
      // mudou a 1ª série? as seguintes que ainda não foram feitas acompanham
      if (Number(d.kg) === 0) e2.series.forEach((w, k) => { if (k > 0 && !w.feito) w.kg = z.kg; });
      guardarSessao(s2); abrirExercicio(bi, ei); return;
    }
    if (d.serie != null){ const z = e2.series[Number(d.serie)]; z.feito = !z.feito; guardarSessao(s2); abrirExercicio(bi, ei); return; }
    if (d.tempo != null){
      const i = Number(d.tempo), x = s2.blocos[bi].exercicios[ei];
      correr({ etapas: [{ fase: `${i + 1}ª série`, nome: x.nome, seg: x.tempo_seg, falar: "Vai!" }], sair: "Voltar",
        aoSair: () => abrirExercicio(bi, ei),
        aoFim: () => { const s3 = lerSessao(); exDaSessao(s3, bi, ei).series[i].feito = true; guardarSessao(s3); falar("Acabou"); abrirExercicio(bi, ei); } });
      return;
    }
    if (d.proximo != null){
      const bl = s2.blocos[bi];
      if (ei < bl.exercicios.length - 1){ abrirExercicio(bi, ei + 1); return; }
      // fim da volta: descanso do bloco, depois volta pro 1º exercício que ainda tem série
      const pendente = bl.exercicios.findIndex((_, k) => !exCompleto(s2, bi, k));
      if (pendente < 0){ fecharCheia(); RL.avisar(`${bl.nome} concluído`); desenhar(); return; }
      const volta = Math.max(...bl.exercicios.map((_, k) => feitasDoEx(s2, bi, k)));
      const voltas = Math.max(...bl.exercicios.map(x => x.series || 1));
      if (!bl.descanso_seg){ abrirExercicio(bi, pendente); return; }
      correr({ etapas: [{ fase: `${bl.nome} · volta ${volta} de ${voltas} feita`, nome: "Descanso", seg: bl.descanso_seg, cor: "leve", mais30: true, botaoPular: "Pular descanso", falar: "Descansa" }],
        nota: `Próximo: ${bl.exercicios[pendente].nome} · bipe e voz no fim · tela acesa`, sair: "Voltar pra lista",
        aoSair: () => { fecharCheia(); desenhar(); },
        aoFim: () => { falar("Bora, " + bl.exercicios[pendente].nome); abrirExercicio(bi, pendente); } });
    }
  }

  // ---------- Tabata ----------
  function comecarTabata(bi){
    const s = lerSessao(); if (!s) return;
    const b = s.blocos[bi], tb = b.tabata || { faz: 20, descansa: 10, rodadas: 8 };
    const exs = b.exercicios.length ? b.exercicios : [{ nome: "Tabata" }];
    const etapas = [{ fase: "Prepara", nome: exs[0].nome, seg: 10, cor: "leve", falar: "Prepara" }];
    for (let r = 1; r <= tb.rodadas; r++){
      const x = exs[(r - 1) % exs.length];
      etapas.push({ fase: `Faz! · rodada ${r} de ${tb.rodadas}`, nome: x.nome, seg: tb.faz, rodada: r, de: tb.rodadas, falar: "Faz!" });
      if (r < tb.rodadas && tb.descansa) etapas.push({ fase: `Respira · rodada ${r} de ${tb.rodadas}`, nome: exs[r % exs.length].nome, seg: tb.descansa, cor: "leve", rodada: r + 1, de: tb.rodadas, falar: "Descansa" });
    }
    abrirCheia("", (ev) => { cliqueCorredor(ev); });
    correr({ etapas, nota: "Bipe aos 3, 2, 1 · voz avisa · tela acesa", sair: "Parar o Tabata",
      aoSair: () => { fecharCheia(); desenhar(); },
      aoFim: () => { const s2 = lerSessao(); if (s2){ s2.tabatas = s2.tabatas || {}; s2.tabatas[bi] = true; guardarSessao(s2); } falar("Tabata concluído!"); fecharCheia(); desenhar(); } });
  }

  // ---------- Exercício extra ----------
  function abrirExtra(){
    RL.abrirFolha(`<h3>Exercício extra</h3><p class="ajuda">Entra só neste treino, num bloco "Extras".</p>
      <label class="campo"><span>Nome</span><input type="text" id="xNome" maxlength="80" placeholder="ex.: Prancha"></label>
      <div class="duas"><label class="campo"><span>Séries</span><input type="number" id="xSeries" value="3" min="1" max="10" inputmode="numeric"></label>
      <label class="campo"><span>Repetições</span><input type="text" id="xReps" value="12" maxlength="12"></label></div>
      <button type="button" class="btn" data-x-salvar>Adicionar</button><button type="button" class="link-sair" data-x-fechar>Cancelar</button>`, (folha) => {
      folha.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.xFechar != null){ RL.fecharFolha(); return; }
        if (b.dataset.xSalvar != null){
          const nome = folha.querySelector("#xNome").value.trim();
          if (!nome){ RL.avisar("Dá um nome pro exercício."); return; }
          const series = Math.max(1, Math.min(10, Number(folha.querySelector("#xSeries").value) || 1));
          const reps = folha.querySelector("#xReps").value.trim();
          const s = lerSessao(); if (!s) return;
          let bi = s.blocos.findIndex(x => x.extra);
          if (bi < 0){ s.blocos.push({ nome: "Extras", descanso_seg: 60, tipo: "circuito", extra: true, exercicios: [] }); bi = s.blocos.length - 1; }
          s.blocos[bi].exercicios.push({ nome, series, reps });
          guardarSessao(s); RL.fecharFolha(); desenhar();
        }
      });
    });
  }

  // ---------- Fim do treino ----------
  function abrirFim(){
    const s = lerSessao(); if (!s) return;
    const seg = segundosDeTreino(s);
    const { total, feitos } = contarExercicios(s);
    let novas = 0;
    Object.keys(s.ex).forEach(k => {
      const [bi, ei] = k.split("-").map(Number); const e = s.ex[k]; if (e.modo !== "carga") return;
      const h = t.historico[chaveEx(s.blocos[bi].exercicios[ei].nome)];
      const antes = h && h.modo === "carga" ? Math.max(...h.series.map(z => Number(z.kg) || 0)) : 0;
      if (Math.max(...e.series.filter(z => z.feito).map(z => z.kg), 0) > antes) novas++;
    });
    const html = `<div class="cab"><small>${esc(DIAS[lerData(s.data).getDay()])}</small><h2>Treino concluído</h2></div>
      <div class="c centro"><div class="crono grande">${seg >= 3600 ? hhmmss(seg) : mmss(seg)}</div><p class="sub">tempo de treino</p>
        <div class="duas mt12"><div class="c sem-mb"><div class="num-g">${feitos}/${total}</div><p class="sub">exercícios</p></div><div class="c sem-mb"><div class="num-g">${novas}</div><p class="sub">cargas novas</p></div></div></div>
      <button type="button" class="btn" data-salvar-treino>Marcar treino feito</button>
      <p class="nota">Conta no Plano 2027 e marca "Treino do dia" no Hoje.</p>
      <button type="button" class="btn cont mt8" data-salvar-treino="cardio">Marcar feito e ir pro cardio</button>
      <button type="button" class="link-sair" data-voltar-treino>Voltar pro treino</button>`;
    abrirCheia(html, async (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.voltarTreino != null){ fecharCheia(); desenhar(); return; }
      if (b.dataset.salvarTreino != null){
        b.disabled = true;
        const ok = await salvarTreino(s, seg);
        if (!ok){ b.disabled = false; return; }
        fecharCheia();
        telaAcesa(false);
        t.vista = b.dataset.salvarTreino === "cardio" ? "cardio" : "dia";
        RL.avisar("Treino salvo ✓");
        desenhar();
        if (b.dataset.salvarTreino !== "cardio") oferecerFigurinha("treino", s.treino_nome, Math.round(seg / 60));
      }
    });
  }
  // treinou fora da ficha do app: registra só que foi feito (e o tempo, se ela quiser)
  function folhaTreinoFeito(){
    let min = 0; const html = () => `<div class="puxador"></div><h3>Treino feito</h3><p class="ajuda">Pra quando você treinou e não usou a ficha daqui. Conta na constância e no Hoje.</p><label class="campo"><span>Qual treino (opcional)</span><input type="text" id="tfN" maxlength="60" placeholder="ex.: pernas"></label><div class="campo"><span>Quanto tempo (opcional)</span><div class="num"><button type="button" data-m="-5">−</button><b class="cd-int">${min ? min + " min" : "—"}</b><button type="button" data-m="5">+</button></div></div><button type="button" class="btn" data-k="ok">Marcar treino feito</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`;
    RL.abrirFolha("", (f) => { f.innerHTML = html(); f.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.m){ min = Math.max(0, Math.min(240, (min || (b.dataset.m > 0 ? 40 : 0)) + Number(b.dataset.m))); const v = f.querySelector("#tfN").value; f.innerHTML = html(); f.querySelector("#tfN").value = v; return; }
      if (b.dataset.k === "ok"){
        const nome = f.querySelector("#tfN").value.trim() || "Treino", bb = db(); b.disabled = true;
        if (bb){ const { error } = await bb.from("ritual_treino_sessoes").insert({ data: hojeISO(), treino_nome: nome, duracao_seg: min * 60, detalhes: [] }); if (error){ console.error(error); RL.avisar("Não deu pra salvar. Confere a internet."); b.disabled = false; return; } await marcarNoHoje("treino", hojeISO()); }
        t.feitoHoje = true; RL.fecharFolha(); RL.avisar("Treino feito ✓"); desenhar(); oferecerFigurinha("treino", nome, min); return;
      }
      RL.fecharFolha();
    }); });
  }
  // terminou: oferece a figurinha pro Story (só abre se ela quiser)
  function oferecerFigurinha(tipo, nome, minutos){
    if (!window.RL_Figurinhas) return;
    RL.abrirFolha(`<h3>${tipo === "cardio" ? "Cardio" : "Treino"} salvo ✓</h3><p class="ajuda">Quer uma figurinha pro Story?</p>
      <button type="button" class="btn" data-fig="sim">Criar figurinha</button><button type="button" class="link-sair" data-fig="nao">Agora não</button>`, (folha) => folha.addEventListener("click", (e) => {
      const b = e.target.closest("[data-fig]"); if (!b) return;
      RL.fecharFolha();
      if (b.dataset.fig === "sim") window.RL_Figurinhas.abrirPronta(tipo, nome, minutos);
    }));
  }
  async function salvarTreino(s, seg){
    const detalhes = [];
    s.blocos.forEach((b, bi) => {
      if (b.tipo === "tabata"){ if (s.tabatas && s.tabatas[bi]) detalhes.push({ bloco: b.nome, nome: "Tabata", modo: "corpo", series: [{ feito: true }] }); return; }
      b.exercicios.forEach((x, ei) => {
        const e = s.ex[`${bi}-${ei}`]; if (!e) return;
        detalhes.push({ bloco: b.nome, nome: x.nome, modo: e.modo, obs: e.obs || null,
          series: e.series.map(z => e.modo === "carga" ? { kg: z.kg, reps: x.reps || null, feito: z.feito } : { reps: x.tempo_seg ? x.tempo_seg + " seg" : (x.reps || null), feito: z.feito }) });
      });
    });
    const b = db();
    if (b){
      const { error } = await b.from("ritual_treino_sessoes").insert({ data: s.data, programa_id: s.programa_id && s.programa_id.length > 10 ? s.programa_id : null, treino_codigo: s.treino_codigo,
        treino_nome: s.treino_nome, iniciado_em: new Date(s.inicio).toISOString(), duracao_seg: Math.round(seg), detalhes });
      if (error){ console.error(error); RL.avisar("Não deu pra salvar. Confere a internet e tenta de novo."); return false; }
      await marcarNoHoje("treino", s.data);
    }
    if (s.data === hojeISO()) t.feitoHoje = true;
    detalhes.forEach(d => { t.historico[chaveEx(d.nome)] = Object.assign({ data: s.data }, d); });
    guardarSessao(null);
    return true;
  }
  // marca o item da rotina do tipo (treino/cardio) como feito naquele dia
  async function marcarNoHoje(tipo, data){
    const b = db(); if (!b) return;
    const { data: itens } = await b.from("ritual_rotina_itens").select("id").eq("user_id", RL.estado.usuario.id).eq("tipo", tipo).eq("ativo", true).limit(1);
    if (!itens || !itens.length) return;
    await b.from("ritual_rotina_marcas").upsert({ item_id: itens[0].id, data }, { onConflict: "item_id,data", ignoreDuplicates: true });
  }

  /* ================= CARDIO ================= */
  const MODELOS = [
    { id: "leve20", nome: "Bike leve · 20 min", desc: "ritmo confortável do começo ao fim", modalidade: "bike",
      etapas: [{ fase: "Ritmo confortável", seg: 1200, falar: "Bora, ritmo confortável" }] },
    { id: "int30", nome: "Bike intervalada · 30 min", desc: "8 etapas: forte e leve alternados", modalidade: "bike",
      etapas: [{ fase: "Aquece", seg: 300, cor: "leve", falar: "Aquece, leve" },
        { fase: "Forte · 1 de 3", seg: 180, falar: "Forte!" }, { fase: "Leve", seg: 180, cor: "leve", falar: "Leve" },
        { fase: "Forte · 2 de 3", seg: 180, falar: "Forte!" }, { fase: "Leve", seg: 180, cor: "leve", falar: "Leve" },
        { fase: "Forte · 3 de 3", seg: 180, falar: "Último forte!" }, { fase: "Leve", seg: 180, cor: "leve", falar: "Leve" },
        { fase: "Desacelera", seg: 420, cor: "leve", falar: "Desacelera" }] },
    { id: "b45", nome: "Bike 45 min", desc: "aquece, ritmo constante, desacelera", modalidade: "bike",
      etapas: [{ fase: "Aquece", seg: 300, cor: "leve", falar: "Aquece" }, { fase: "Ritmo constante", seg: 2100, falar: "Ritmo constante" }, { fase: "Desacelera", seg: 300, cor: "leve", falar: "Desacelera" }] },
    { id: "cam", nome: "Caminhada", desc: "tempo livre", modalidade: "caminhada", etapas: [{ fase: "Caminhada", seg: 0, falar: "Bora caminhar" }] }
  ];
  function telaCardio(){
    return `<div class="cab"><small>cardio</small><h2>Bike</h2></div>
      ${MODELOS.map(m => `<button type="button" class="op" data-modelo="${m.id}"><span><b>${esc(m.nome)}</b><span class="s">${esc(m.desc)}</span></span><span class="seta">›</span></button>`).join("")}
      <button type="button" class="op" data-montar><span><b>Montar o meu</b><span class="s">você escolhe as etapas e os tempos</span></span><span class="seta">›</span></button>
      <button type="button" class="btn cont mt8" data-registrar-cardio>Registrar cardio feito (sem guia)</button>`;
  }
  function correrCardio(m){
    abrirCheia("", (ev) => { cliqueCorredor(ev); });
    const etapas = m.etapas.map(e => Object.assign({}, e, { nome: m.nome }));
    correr({ etapas, nota: "Bipe e voz a cada troca · tela acesa", sair: "Parar o cardio",
      aoSair: () => { fecharCheia(); telaAcesa(false); },
      aoFim: (seg) => { falar("Cardio concluído!"); fimCardio(m, seg); } });
  }
  function fimCardio(m, seg){
    const min = Math.max(1, Math.round(seg / 60));
    abrirCheia(`<div class="cab"><small>cardio</small><h2>Cardio concluído</h2></div>
      <div class="c centro"><div class="crono grande">${min} min</div><p class="sub">${esc(m.nome)}</p></div>
      <button type="button" class="btn" data-salvar-cardio>Registrar cardio</button>
      <button type="button" class="link-sair" data-sair-cardio>Não registrar</button>`, async (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.sairCardio != null){ fecharCheia(); telaAcesa(false); return; }
      if (b.dataset.salvarCardio != null){
        b.disabled = true;
        if (await salvarCardio({ modalidade: m.modalidade, modelo: m.nome, duracao_min: min })){ fecharCheia(); telaAcesa(false); RL.avisar("Cardio salvo ✓"); desenhar(); oferecerFigurinha("cardio", m.nome, min); }
        else b.disabled = false;
      }
    });
  }
  async function salvarCardio(c){
    const b = db();
    if (b){
      const { error } = await b.from("ritual_cardios").insert(Object.assign({ data: hojeISO() }, c));
      if (error){ console.error(error); RL.avisar("Não deu pra salvar. Confere a internet."); return false; }
      await marcarNoHoje("cardio", hojeISO());
    }
    return true;
  }
  function abrirRegistroCardio(){
    const f = { modalidade: "bike", min: 30 };
    const html = () => `<h3>Registrar cardio feito</h3>
      <div class="campo"><span>Qual</span><div class="chips">${[["bike", "Bike"], ["caminhada", "Caminhada"], ["outro", "Outro"]].map(([k, n]) => `<button type="button" class="chip ${f.modalidade === k ? "on" : ""}" data-rc-mod="${k}">${n}</button>`).join("")}</div></div>
      <div class="campo"><span>Quanto tempo</span><div class="num"><button type="button" data-rc-min="-5">−</button><b>${f.min} min</b><button type="button" data-rc-min="5">+</button></div></div>
      <label class="campo"><span>Observação (opcional)</span><input type="text" id="rcObs" maxlength="120"></label>
      <button type="button" class="btn" data-rc-salvar>Salvar</button><button type="button" class="link-sair" data-rc-fechar>Cancelar</button>`;
    RL.abrirFolha(html(), (folha) => {
      folha.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const d = b.dataset;
        const obs = folha.querySelector("#rcObs") ? folha.querySelector("#rcObs").value : "";
        if (d.rcFechar != null){ RL.fecharFolha(); return; }
        if (d.rcMod){ f.modalidade = d.rcMod; folha.innerHTML = `<div class="puxador"></div>` + html(); folha.querySelector("#rcObs").value = obs; return; }
        if (d.rcMin){ f.min = Math.max(5, Math.min(240, f.min + Number(d.rcMin))); folha.innerHTML = `<div class="puxador"></div>` + html(); folha.querySelector("#rcObs").value = obs; return; }
        if (d.rcSalvar != null){
          b.disabled = true;
          if (await salvarCardio({ modalidade: f.modalidade, modelo: null, duracao_min: f.min, observacao: obs.trim() || null })){ RL.fecharFolha(); RL.avisar("Cardio salvo ✓"); desenhar(); }
          else b.disabled = false;
        }
      });
    });
  }
  function abrirMontar(){
    let f = { aquece: 5, reps: 4, forte: 2, leve: 3, desacelera: 5 };
    try { f = Object.assign(f, JSON.parse(localStorage.getItem(CHAVE_MEU_CARDIO) || "{}")); } catch (e) {}
    const linha = (k, nome, un, min, max) => `<div class="meta"><span class="txt"><b>${nome}</b></span><span class="num"><button type="button" data-mt="${k}" data-d="-1" data-min="${min}">−</button><b>${f[k]}${un}</b><button type="button" data-mt="${k}" data-d="1" data-max="${max}">+</button></span></div>`;
    const total = () => f.aquece + f.reps * (f.forte + f.leve) + f.desacelera;
    const html = () => `<h3>Montar o meu</h3><p class="ajuda">Total: <b>${total()} min</b>. O app guarda pra próxima vez.</p>
      ${linha("aquece", "Aquecer", " min", 0, 20)}${linha("reps", "Repetições", "×", 1, 12)}${linha("forte", "Forte", " min", 1, 10)}${linha("leve", "Leve", " min", 0, 10)}${linha("desacelera", "Desacelerar", " min", 0, 20)}
      <button type="button" class="btn" data-mt-ir>Começar</button><button type="button" class="link-sair" data-mt-fechar>Cancelar</button>`;
    RL.abrirFolha(html(), (folha) => {
      folha.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const d = b.dataset;
        if (d.mtFechar != null){ RL.fecharFolha(); return; }
        if (d.mt){
          const v = f[d.mt] + Number(d.d);
          if ((d.min != null && v < Number(d.min)) || (d.max != null && v > Number(d.max))) return;
          f[d.mt] = v; folha.innerHTML = `<div class="puxador"></div>` + html(); return;
        }
        if (d.mtIr != null){
          localStorage.setItem(CHAVE_MEU_CARDIO, JSON.stringify(f));
          const etapas = [];
          if (f.aquece) etapas.push({ fase: "Aquece", seg: f.aquece * 60, cor: "leve", falar: "Aquece" });
          for (let r = 1; r <= f.reps; r++){
            etapas.push({ fase: `Forte · ${r} de ${f.reps}`, seg: f.forte * 60, falar: "Forte!" });
            if (f.leve) etapas.push({ fase: "Leve", seg: f.leve * 60, cor: "leve", falar: "Leve" });
          }
          if (f.desacelera) etapas.push({ fase: "Desacelera", seg: f.desacelera * 60, cor: "leve", falar: "Desacelera" });
          RL.fecharFolha();
          correrCardio({ nome: `Bike do meu jeito · ${total()} min`, modalidade: "bike", etapas });
        }
      });
    });
  }

  /* ================= CONSTÂNCIA ================= */
  async function desenharConstancia(nav){
    if (!t.mes){ const d = new Date(); t.mes = new Date(d.getFullYear(), d.getMonth(), 1); }
    const ini = new Date(t.mes), fim = new Date(t.mes.getFullYear(), t.mes.getMonth() + 1, 0);
    const iIni = RL.diaISO(ini), iFim = RL.diaISO(fim), h = hojeISO();
    const comTreino = new Set(), comCardio = new Set();
    const b = db();
    if (b){
      const uid = RL.estado.usuario.id;
      const [ss, cs, its] = await Promise.all([
        b.from("ritual_treino_sessoes").select("data").eq("user_id", uid).gte("data", iIni).lte("data", iFim),
        b.from("ritual_cardios").select("data").eq("user_id", uid).gte("data", iIni).lte("data", iFim),
        b.from("ritual_rotina_itens").select("id, tipo").eq("user_id", uid).in("tipo", ["treino", "cardio"])
      ]);
      (ss.data || []).forEach(x => comTreino.add(x.data));
      (cs.data || []).forEach(x => comCardio.add(x.data));
      // o que foi marcado direto no Hoje também conta
      const tipoDo = {}; (its.data || []).forEach(x => { tipoDo[x.id] = x.tipo; });
      const ids = Object.keys(tipoDo);
      if (ids.length){
        const { data: ms } = await b.from("ritual_rotina_marcas").select("item_id, data").in("item_id", ids).gte("data", iIni).lte("data", iFim);
        (ms || []).forEach(m => (tipoDo[m.item_id] === "treino" ? comTreino : comCardio).add(m.data));
      }
    }
    if (!el || t.vista !== "constancia") return;
    // esperado: dias de treino pelo programa; cardio pela sua semana do primeiro acesso
    const semana = (RL.estado.perfil && RL.estado.perfil.semana_treino) || null;
    let espT = 0, fezT = 0, espC = 0, fezC = 0;
    const celulas = [];
    for (let i = 0; i < ini.getDay(); i++) celulas.push(`<span class="d v"></span>`);
    for (let dia = 1; dia <= fim.getDate(); dia++){
      const dt = new Date(ini.getFullYear(), ini.getMonth(), dia), iso = RL.diaISO(dt);
      if (iso <= h){
        if (programado(iso).tipo === "treino"){ espT++; if (comTreino.has(iso)) fezT++; }
        const tipoDia = semana ? semana[dt.getDay()] : "cardio";
        if (tipoDia === "cardio" || tipoDia === "treino_cardio"){ espC++; if (comCardio.has(iso)) fezC++; }
      }
      celulas.push(`<button type="button" class="d ${iso === h ? "hj" : ""}" data-dia="${iso}" aria-label="Ver o dia ${dia}">${dia}<i>${comTreino.has(iso) ? "<b></b>" : ""}${comCardio.has(iso) ? '<b class="cd"></b>' : ""}</i></button>`);
    }
    const pct = (f, e) => e ? Math.min(100, Math.round(f / e * 100)) : null;
    const pT = pct(fezT, espT), pC = pct(fezC, espC);
    const barra = (nome, p, f, e) => `<div class="linha2 mt8"><b>${nome}</b><span class="num-p">${p == null ? "—" : p + "%"}</span></div><div class="barra"><i style="width:${p || 0}%"></i></div><span class="sub">${e ? `${f} de ${e} até hoje` : "nada previsto ainda neste mês"}</span>`;
    let nota = "";
    const p = t.programa;
    if (p){
      const pr = programado(h);
      nota = pr.tipo === "antes" ? `${p.nome} começa em ${dataCurta(p.inicio)}` : pr.tipo === "acabou" ? `${p.nome} terminou em ${dataCurta(p.fim)}` : `${p.nome} · semana ${pr.semana + 1} de ${pr.de} · termina em ${dataCurta(p.fim)}`;
    }
    el.innerHTML = nav + `
      <div class="cab com-pil"><div><small>${MESES[ini.getMonth()]} de ${ini.getFullYear()}</small><h2>Constância</h2></div><span class="pil-nav"><button type="button" class="pil" data-mes="-1" aria-label="Mês anterior">‹</button><button type="button" class="pil" data-mes="1" aria-label="Próximo mês">›</button></span></div>
      <div class="c">${barra("Treinos", pT, fezT, espT)}${barra("Cardios", pC, fezC, espC)}</div>
      <div class="c"><div class="cal">${["D", "S", "T", "Q", "Q", "S", "S"].map(d => `<span class="h">${d}</span>`).join("")}${celulas.join("")}</div>
        <div class="leg"><span>treino</span><span class="cd">cardio</span></div><p class="sub mt8">Toque num dia pra ver ou apagar o que foi registrado.</p></div>
      ${nota ? `<p class="nota">${esc(nota)}</p>` : ""}`;
  }

  /* ---------------- ver / apagar o que foi registrado num dia ---------------- */
  async function abrirDia(iso){
    const b = db();
    const d = lerData(iso);
    const titulo = `${DIAS[d.getDay()]}, ${dataCurta(iso)}`;
    if (!b){ RL.abrirFolha(`<h3>${titulo}</h3><p class="ajuda">Na prévia não há registros.</p><button type="button" class="link-sair" data-dia-fechar>Fechar</button>`, (f) => f.addEventListener("click", (e) => { if (e.target.closest("[data-dia-fechar]")) RL.fecharFolha(); })); return; }
    const uid = RL.estado.usuario.id;
    const [ss, cs, its] = await Promise.all([
      b.from("ritual_treino_sessoes").select("id, treino_nome, duracao_seg").eq("user_id", uid).eq("data", iso).order("created_at"),
      b.from("ritual_cardios").select("id, modalidade, modelo, duracao_min").eq("user_id", uid).eq("data", iso).order("created_at"),
      b.from("ritual_rotina_itens").select("id, nome, tipo").eq("user_id", uid).in("tipo", ["treino", "cardio"])
    ]);
    const itens = its.data || [];
    const ids = itens.map(x => x.id);
    let marcas = [];
    if (ids.length){ const r = await b.from("ritual_rotina_marcas").select("id, item_id").in("item_id", ids).eq("data", iso); marcas = r.data || []; }
    const sess = ss.data || [], cards = cs.data || [];
    const linhas = [
      ...sess.map(x => `<div class="li"><span class="txt">${esc(x.treino_nome)}<span class="s">treino · ${mmss(x.duracao_seg || 0)}</span></span><button type="button" class="x apagar" data-apagar-sessao="${x.id}" aria-label="Apagar">Apagar</button></div>`),
      ...cards.map(x => `<div class="li"><span class="txt">${esc(x.modelo || x.modalidade)}<span class="s">cardio${x.duracao_min ? " · " + x.duracao_min + " min" : ""}</span></span><button type="button" class="x apagar" data-apagar-cardio="${x.id}" aria-label="Apagar">Apagar</button></div>`),
      ...marcas.map(m => { const it = itens.find(i => i.id === m.item_id); return `<div class="li"><span class="txt">${esc(it ? it.nome : "Item")}<span class="s">marcado no Hoje</span></span><button type="button" class="x apagar" data-desmarcar="${m.id}" aria-label="Desmarcar">Desmarcar</button></div>`; })
    ];
    RL.abrirFolha(`<h3>${titulo}</h3><p class="ajuda">O que ficou registrado neste dia.</p>
      ${linhas.length ? `<div class="lista">${linhas.join("")}</div>` : `<p class="vazio">Nada registrado.</p>`}
      <button type="button" class="link-sair" data-dia-fechar>Fechar</button>`, (folha) => {
      folha.addEventListener("click", async (e) => {
        const bt = e.target.closest("button"); if (!bt) return;
        const ds = bt.dataset;
        if (ds.diaFechar != null){ RL.fecharFolha(); return; }
        let r = null;
        if (ds.apagarSessao){
          if (!confirm("Apagar este treino? Ele sai do calendário e do histórico de cargas.")) return;
          r = await b.from("ritual_treino_sessoes").delete().eq("id", ds.apagarSessao);
          // se não sobrou treino no dia, desmarca também o "Treino do dia" no Hoje
          if (!r.error && sess.length === 1) await desmarcarTipo("treino", iso);
        }
        if (ds.apagarCardio){
          if (!confirm("Apagar este cardio?")) return;
          r = await b.from("ritual_cardios").delete().eq("id", ds.apagarCardio);
          if (!r.error && cards.length === 1) await desmarcarTipo("cardio", iso);
        }
        if (ds.desmarcar){
          if (!confirm("Desmarcar este item no Hoje deste dia?")) return;
          r = await b.from("ritual_rotina_marcas").delete().eq("id", ds.desmarcar);
        }
        if (r && r.error){ RL.avisar("Não deu pra apagar. Confere a internet."); return; }
        RL.avisar("Apagado ✓");
        await carregar();
        abrirDia(iso);
        desenhar();
      });
    });
  }
  async function desmarcarTipo(tipo, iso){
    const b = db(); if (!b) return;
    const { data: itens } = await b.from("ritual_rotina_itens").select("id").eq("user_id", RL.estado.usuario.id).eq("tipo", tipo);
    const ids = (itens || []).map(x => x.id);
    if (ids.length) await b.from("ritual_rotina_marcas").delete().in("item_id", ids).eq("data", iso);
  }

  /* ---------------- trocar treino ---------------- */
  function abrirTrocar(){
    const html = `<h3>Trocar o treino de hoje</h3><p class="ajuda">Só muda o de hoje. O cronograma continua igual.</p>
      ${t.treinos.map(x => `<button type="button" class="op" data-tr="${esc(x.codigo)}"><span><b>${esc(x.nome)}</b></span></button>`).join("")}
      <button type="button" class="op" data-tr="cardio"><span><b>Dia de cardio</b><span class="s">sem treino, só cardio</span></span></button>
      <button type="button" class="link-sair" data-tr-fechar>Cancelar</button>`;
    RL.abrirFolha(html, (folha) => {
      folha.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.trFechar != null){ RL.fecharFolha(); return; }
        if (b.dataset.tr){ t.escolhido = b.dataset.tr; RL.fecharFolha(); desenhar(); }
      });
    });
  }

  /* ---------------- cliques da aba ---------------- */
  function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return;
    const d = b.dataset;
    audio(); // destrava o som no iPhone (precisa de um toque)
    if (d.vista){
      // tocar de novo em "Treino" volta pra lista / treino de hoje
      if (d.vista === "dia" && t.vista === "dia") t.escolhido = null;
      t.vista = d.vista; desenhar(); window.scrollTo(0, 0); return;
    }
    if (d.voltarLista != null){ t.escolhido = null; desenhar(); window.scrollTo(0, 0); return; }
    if (d.treinoFeito != null) return folhaTreinoFeito();
    if (d.planilha != null) return window.RL_Planilha && window.RL_Planilha.abrir();
    if (d.trocar != null) return abrirTrocar();
    if (d.escolher){ t.escolhido = d.escolher; desenhar(); return; }
    if (d.comecar) return comecar(d.comecar);
    if (d.ex){ const [bi, ei] = d.ex.split("-").map(Number); return abrirExercicio(bi, ei); }
    if (d.tabata != null) return comecarTabata(Number(d.tabata));
    if (d.pausarTreino != null) return pausarTreino();
    if (d.encerrar != null) return abrirFim();
    if (d.extra != null) return abrirExtra();
    if (d.descartar != null){
      if (!confirm("Descartar este treino? Nada dele será salvo.")) return;
      guardarSessao(null); telaAcesa(false); desenhar(); return;
    }
    if (d.modelo) return correrCardio(MODELOS.find(m => m.id === d.modelo));
    if (d.montar != null) return abrirMontar();
    if (d.registrarCardio != null) return abrirRegistroCardio();
    if (d.dia) return abrirDia(d.dia);
    if (d.mes){ t.mes = new Date(t.mes.getFullYear(), t.mes.getMonth() + Number(d.mes), 1); desenhar(); }
  }

  window.RL_Treino = {
    async render(container){
      el = container;
      el.onclick = aoClicar;
      el.innerHTML = `<div class="cab"><small>&nbsp;</small><h2>Treino</h2></div><p class="ajuda">Carregando…</p>`;
      await carregar();
      if (el === container && document.body.contains(el)) desenhar();
    },
    sair(){ pararRelogioTreino(); fecharCheia(); if (!lerSessao()) telaAcesa(false); }
  };
})();
