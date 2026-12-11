/* =========================================================================
   RotinaLab — Figurinhas pro Story (dentro de "Mais"): galeria de prontas por
   assunto, editor (frase, estilo, formato, símbolo, enfeite, cor) e "Minhas".
   Sai em PNG com fundo transparente: Copiar (pra colar no Story) ou Salvar.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, M = window.RL_FigMotor, esc = RL.esc;
  const LETRAS = "https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Alex+Brush&family=Amatic+SC:wght@700&family=Anton&family=Caveat+Brush&family=Caveat:wght@700&family=Dancing+Script:wght@700&family=Instrument+Sans:wght@500..700&family=Nothing+You+Could+Do&family=Pacifico&family=Playfair+Display:ital,wght@1,700&family=Quicksand:wght@400..700&family=Sacramento&family=Shrikhand&family=Special+Elite&family=Titan+One&display=swap";
  const EMOJIS = ["✨", "💪", "💧", "☕", "🥱", "😂", "🥹", "🦋", "🌸", "☀️", "🌙", "🔥", "💙", "🍿", "🧘‍♀️", "🚴‍♀️"];
  const PADRAO = { estilo: "Deco + cursiva", dest: [], simb: "", cor: "#FFFFFF", cor2: "#FFFFFF", contorno: false, modelo: "cima", extra: "", enf: [], emoji: "✨", linhas: "", letra: 1, esp: 0, lugar: {}, tam: {}, des: {} };

  let el = null, vez = 0, tema = "Bom dia", minhas = [];
  let tela = null, o = null, guia = "Frase", fundo = "foto", idMinha = null, extras = [], mexer = null, janela = null, arquivo = null, desenho = 0, aoFechar = null;
  const db = () => (RL.estado.usuario ? RL.db : null);
  const copia = (c) => Object.assign({}, PADRAO, c, { dest: (c.dest || []).slice(), enf: (c.enf || []).slice(), lugar: Object.assign({}, c.lugar), tam: Object.assign({}, c.tam), des: Object.assign({}, c.des) });
  const pronta = (p) => { const [frase, dest] = M.ler(p.frase); const { est, ...resto } = p; return copia(Object.assign({}, resto, { frase, dest, estilo: est })); };
  // o estilo é guardado pelo nome, pra não quebrar se a lista mudar de ordem
  const paraMotor = (c) => Object.assign({}, c, { estilo: Math.max(0, M.estilo(c.estilo)), simb: M.SIMB[c.simb] ? c.simb : "" });
  const desenhar = (c) => M.figurinha(paraMotor(c));

  /* ---------------- letras (baixadas só quando abre as figurinhas) ---------------- */
  let letras = null;
  function carregarLetras(){
    if (!letras) letras = new Promise((ok, erro) => {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = LETRAS;
      l.onload = ok; l.onerror = () => { l.remove(); erro(new Error("letras")); };
      document.head.appendChild(l);
    }).then(() => Promise.all(M.COMBOS.flatMap(c => [c[1], c[2]]).map(f => document.fonts.load(`${f[0]} 40px "${f[1]}"`, "tá pago"))))
      .catch((e) => { letras = null; console.error(e); RL.avisar("Sem internet: as letras podem aparecer diferentes."); });
    return letras;
  }
  // desenha uma de cada vez, pra tela não travar
  async function emFila(lista, desenhaUm, vale){
    for (const x of lista){ await new Promise(r => setTimeout(r, 0)); if (!vale()) return; desenhaUm(x); }
  }

  /* ---------------- galeria ---------------- */
  async function carregarMinhas(){
    const b = db(); if (!b) return;
    const { data, error } = await b.from("ritual_figurinhas").select("id, config").eq("user_id", RL.estado.usuario.id).order("created_at", { ascending: false });
    if (error){ console.error(error); return; }
    minhas = data || [];
  }
  function galeria(){
    const raiz = el && el.querySelector(".fg"); if (!raiz) return;
    const minha = ++vez, rolagem = raiz.querySelector(".fg-temas") ? raiz.querySelector(".fg-temas").scrollLeft : 0;
    const temas = (minhas.length ? ["Minhas"] : []).concat(Object.keys(M.PRONTAS));
    if (!temas.includes(tema)) tema = temas[0];
    const lista = tema === "Minhas" ? minhas.map(m => copia(m.config)) : M.PRONTAS[tema].map(pronta);
    raiz.innerHTML = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button><div class="cab"><small>pro Story</small><h2>Figurinhas</h2></div>
      <div class="fg-temas">${temas.map(t => `<button type="button" data-tema="${esc(t)}" class="${t === tema ? "on" : ""}">${esc(t)}</button>`).join("")}</div>
      <div class="fg-gal"><button type="button" class="criar" data-criar>+ Criar do zero</button>${lista.map((c, i) => `<button type="button" class="fg-foto" data-abre="${i}" aria-label="${esc(c.frase)}"></button>`).join("")}</div>`;
    raiz.querySelector(".fg-temas").scrollLeft = rolagem;
    emFila(Array.from(raiz.querySelectorAll("[data-abre]")), (b) => b.append(M.suave(desenhar(lista[b.dataset.abre]), 140, 112)), () => minha === vez && raiz.isConnected);
  }
  function cliqueGaleria(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.mais != null) return RL.abrirAba("mais");
    if (d.tema){ tema = d.tema; return galeria(); }
    if (d.criar != null) return abrirEditor(Object.assign({}, PADRAO, { frase: "sua frase aqui", dest: [1] }), { focar: true });
    if (d.abre != null){ const i = Number(d.abre); return tema === "Minhas" ? abrirEditor(minhas[i].config, { id: minhas[i].id }) : abrirEditor(pronta(M.PRONTAS[tema][i])); }
  }

  /* ---------------- editor ---------------- */
  function abrirEditor(config, op){
    op = op || {};
    fecharEditor(true);
    o = copia(config); idMinha = op.id || null; guia = "Frase"; aoFechar = op.aoFechar || null;
    extras = [[RL.diaISO().split("-").reverse().join("/"), "Data de hoje"]].concat(op.extras || []);
    tela = document.createElement("div"); tela.className = "fg-tela";
    tela.innerHTML = `<div class="fg-miolo"><div class="cab com-pil"><h2>Figurinha</h2><button type="button" class="pil" data-fechar aria-label="Fechar">✕</button></div>
      <div class="fg-cena"><div class="fg-barra" role="slider" tabindex="0" aria-label="Tamanho da letra" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100"><i></i><b></b></div><div class="fg-fig"></div><span class="fg-fundos">${[["foto", "#4a4039", "escuro"], ["claro", "#e8dfd4", "claro"], ["vazio", "#bbb", "transparente"]].map(([k, c, n]) => `<button type="button" data-fundo="${k}" style="background:${c}" aria-label="Ver em fundo ${n}"></button>`).join("")}</span></div>
      <div class="fg-guias"></div><div class="fg-painel"></div>
      <div class="duas"><button type="button" class="btn cont" data-copiar>Copiar</button><button type="button" class="btn" data-salvar>Salvar</button></div>
      <button type="button" class="link-sair fg-guardar" data-guardar></button></div>`;
    tela.addEventListener("click", cliqueEditor);
    tela.querySelector(".fg-fig").addEventListener("pointerdown", arrastar);
    const barra = tela.querySelector(".fg-barra"); barra.addEventListener("pointerdown", puxarBarra);
    barra.addEventListener("keydown", (e) => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05 }[e.key]; if (d){ e.preventDefault(); mudarLetra(letraAgora() + d); ver(); } });
    tela.addEventListener("input", (e) => { if (e.target.id === "fgEmoji"){ const v = e.target.value.trim(); if (v){ o.emoji = v; tela.querySelectorAll("[data-emoji]").forEach(b => b.classList.remove("on")); ver(); } return; } const k = e.target.dataset.outra; if (k){ o[k] = e.target.value; ver(); } });
    document.body.appendChild(tela); document.body.classList.add("sem-rolagem");
    pintar(); ver();
    carregarLetras().then(() => { if (tela){ pintar(); ver(); } });
    if (op.focar) tela.querySelector("#fgFrase").focus();
  }
  function fecharEditor(trocando){
    if (!tela) return;
    tela.remove(); tela = null; arquivo = null; desenho++;
    document.body.classList.remove("sem-rolagem");
    if (trocando) return;
    if (aoFechar) aoFechar();
    if (el && el.querySelector(".fg")) galeria();
  }
  // mostra e já deixa o arquivo pronto (o iPhone exige compartilhar logo depois do toque)
  function ver(){
    if (!tela) return;
    const minha = ++desenho, cena = tela.querySelector(".fg-cena"), grande = desenhar(o);
    janela = grande.janela || null;
    tela.querySelector(".fg-fig").classList.toggle("mexe", guia === "Enfeite" && !!alvoMexer());
    cena.className = "fg-cena fg-" + fundo; pintarBarra();
    tela.querySelectorAll("[data-fundo]").forEach(b => b.classList.toggle("on", b.dataset.fundo === fundo));
    tela.querySelector(".fg-guardar").textContent = idMinha ? "Guardar mudanças" : "Guardar em Minhas";
    arquivo = new Promise((ok, erro) => grande.toBlob(b => {
      if (minha === desenho && tela) tela.querySelector(".fg-fig").replaceChildren(naCena(grande));
      if (b) ok(b); else erro(new Error("png"));
    }, "image/png"));
    arquivo.catch(() => {});
  }
  /* ---------------- barrinha do tamanho da letra (igual à do Instagram) ---------------- */
  const letraAgora = () => o.linhas === "reta" ? 0 : o.linhas ? 1 : o.letra;
  function mudarLetra(v){ o.linhas = ""; o.letra = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100; pintarBarra(); }
  function pintarBarra(){
    const b = tela.querySelector(".fg-barra"), v = letraAgora(); b.hidden = o.modelo === "roda";
    b.querySelector("b").style.bottom = `calc(12px + (100% - 24px) * ${v})`; b.setAttribute("aria-valuenow", Math.round(v * 100));
  }
  // com a barrinha mexida, a prévia guarda a proporção: dá pra ver a letra diminuir
  function naCena(c){
    const cena = tela.querySelector(".fg-cena"), L = cena.clientWidth - 92, v = letraAgora();
    return M.suave(c, v > 0 && v < 1 ? L * Math.min(1, c.width / 960) : L, cena.clientHeight - 24);
  }
  function puxarBarra(ev){
    ev.preventDefault();
    const r = ev.currentTarget.querySelector("i").getBoundingClientRect(), fig = tela.querySelector(".fg-fig"); let pedido = 0;
    const pinta = () => { pedido = 0; if (tela) fig.replaceChildren(naCena(desenhar(o))); };
    const move = (e) => { const antes = letraAgora(); mudarLetra((r.bottom - e.clientY) / r.height); if (letraAgora() !== antes && !pedido) pedido = requestAnimationFrame(pinta); };
    const fim = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", fim); window.removeEventListener("pointercancel", fim); if (pedido) cancelAnimationFrame(pedido); if (!tela) return; if (guia === "Formato") pintar(); ver(); };
    desenho++; move(ev);
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", fim); window.addEventListener("pointercancel", fim);
  }
  /* ---------------- enfeites: lugar, tamanho e arrastar ---------------- */
  const NOMES = { coracao: "Coração", brilho: "Brilho", carinha: "Carinha", flor: "Florzinha", raios: "Raios", emoji: "Emoji" };
  const semEnfeite = () => o.modelo === "roda";
  const enfSoltos = () => semEnfeite() ? [] : o.enf.filter(k => NOMES[k]);
  // balão (ou tarja) com a mesma cor da frase: só avisa, não muda nada sozinho
  const mesmaCor = () => { if (String(o.cor).toUpperCase() !== String(o.cor2).toUpperCase()) return ""; if (["chave", "balao"].includes(o.modelo)) return "balão"; return M.COMBOS[Math.max(0, M.estilo(o.estilo))][4] === "tarja" && o.dest.length ? "tarja" : ""; };
  function alvoMexer(){ const l = enfSoltos(); if (!l.includes(mexer)) mexer = l[l.length - 1] || null; return mexer; }
  function arrastar(ev){
    const k = alvoMexer(); if (guia !== "Enfeite" || !k || !janela) return;
    ev.preventDefault();
    const fig = ev.currentTarget, cena = tela.querySelector(".fg-cena"), L = cena.clientWidth - 92, A = cena.clientHeight - 24;
    // janela maior e parada durante o arrasto, pra figurinha não pular debaixo do dedo
    const f = [janela[0] - janela[2] * .25, janela[1] - janela[3] * .25, Math.round(janela[2] * 1.5), Math.round(janela[3] * 1.5)], escala = 1 / Math.min(L / f[2], A / f[3], 1);
    const ini = (o.des[k] || [0, 0]).slice(), x0 = ev.clientX, y0 = ev.clientY; let pedido = 0, mexeu = false;
    const pintaJa = () => { pedido = 0; if (tela) fig.replaceChildren(M.suave(M.figurinha(paraMotor(o), f), L, A)); };
    const move = (e) => { mexeu = true; o.des[k] = [ini[0] + (e.clientX - x0) * escala, ini[1] + (e.clientY - y0) * escala]; if (!pedido) pedido = requestAnimationFrame(pintaJa); };
    const fim = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", fim); window.removeEventListener("pointercancel", fim); if (pedido) cancelAnimationFrame(pedido); if (mexeu && tela) ver(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", fim); window.addEventListener("pointercancel", fim);
  }
  function pintar(){
    const p = tela.querySelector(".fg-painel");
    tela.querySelector(".fg-guias").innerHTML = ["Frase", "Estilo", "Formato", "Símbolo", "Enfeite", "Cor"].map(g => `<button type="button" data-guia="${g}" class="${g === guia ? "on" : ""}">${g}</button>`).join("");
    const opc = (at, l, v) => `<div class="fg-chs">${l.map(([k, n]) => `<button type="button" data-${at}="${esc(k)}" class="${(Array.isArray(v) ? v.includes(k) : k === v) ? "on" : ""}">${esc(n)}</button>`).join("")}</div>`;
    const regua = (at, txt) => `<div class="num fg-regua"><button type="button" data-${at}="-1" aria-label="Menos">−</button><b>${txt}</b><button type="button" data-${at}="1" aria-label="Mais">+</button></div>`;
    const bolas = (at, v) => `<div class="fg-chs">${M.CORES.map(([n, c]) => `<button type="button" class="fg-bola ${c === v ? "on" : ""}" data-${at}="${c}" style="background:${c}" aria-label="${n}"></button>`).join("")}<label class="fg-outra" aria-label="Outra cor"><input type="color" data-outra="${at}" value="${esc(v)}"></label></div>`;
    if (guia === "Frase") p.innerHTML = `<div class="fg-nova"><input type="text" id="fgFrase" maxlength="90" placeholder="Escreva a sua frase" autocomplete="off"><button type="button" data-usar>Usar</button></div>
      <h4>Toque nas palavras que quer destacar</h4><div class="fg-pals">${o.frase.split(" ").map((w, i) => `<button type="button" data-pal="${i}" class="${o.dest.includes(i) ? "on" : ""}">${esc(w)}</button>`).join("")}</div>
      ${idMinha ? `<button type="button" class="link-sair perigo" data-apagar>Apagar das minhas figurinhas</button>` : ""}`;
    if (guia === "Estilo"){
      p.innerHTML = `<div class="fg-est">${M.COMBOS.map(c => `<button type="button" data-estilo="${esc(c[0])}" class="${c[0] === o.estilo ? "on" : ""}"><span></span>${esc(c[0])}</button>`).join("")}</div>`;
      const botoes = Array.from(p.querySelectorAll("[data-estilo]")), cor2 = M.lum(o.cor2) > 170 ? "#1C1C1C" : o.cor2;
      emFila(botoes, (b) => b.firstChild.append(M.suave(desenhar(Object.assign({}, o, { estilo: b.dataset.estilo, simb: "", modelo: "cima", extra: "", enf: [], contorno: false, cor: "#1C1C1C", cor2 })), 140, 54)), () => tela && botoes[0].isConnected);
    }
    if (guia === "Formato") p.innerHTML = opc("modelo", [["cima", "Normal"], ["lado", "Símbolo do lado"], ["caixa", "Caixinha"], ["balao", "Balão de conversa"], ["roda", "Em roda"], ["chave", "Botão ligado"], ["carregando", "Carregando"]], o.modelo) + (o.modelo === "lado" && !o.simb ? `<p class="sub mt8">Escolha um símbolo pra ele aparecer do lado.</p>` : "") + (o.modelo === "roda" ? "" : `<h4>Linhas da frase</h4>` + opc("linhas", [["", "Automático"], ["reta", "Tudo numa linha"], ["uma", "Uma palavra por linha"]], o.linhas) + (o.linhas === "reta" ? "" : `<h4>Espaço entre as linhas</h4>${regua("esp", Math.round(o.esp * 100) + "%")}`)) + `<h4>Linha pequena</h4>` + opc("extra", [["", "Nada"]].concat(extras), o.extra);
    if (guia === "Símbolo"){
      p.innerHTML = `<button type="button" class="fg-sem ${o.simb ? "" : "on"}" data-sem>Sem símbolo, só escrita</button><div class="fg-simbs">${Object.keys(M.SIMB).map(k => `<button type="button" data-simb="${k}" class="${k === o.simb ? "on" : ""}">${esc(M.SIMB[k][0])}</button>`).join("")}</div>`;
      p.querySelectorAll("[data-simb]").forEach(b => { const c = document.createElement("canvas"); c.width = c.height = 144; M.simbolo(c.getContext("2d"), b.dataset.simb, 12, 12, 120, "#1C1C1C"); b.prepend(M.suave(c, 38, 38)); });
    }
    if (guia === "Enfeite") p.innerHTML = `<h4>Pode escolher mais de um</h4>` + opc("enf", [["coracao", "Coração"], ["brilho", "Brilho"], ["carinha", "Carinha"], ["flor", "Florzinha"], ["raios", "Raios"], ["sublinha", "Sublinhado"], ["circula", "Circulado"], ["emoji", "Emoji"]], o.enf) + (o.enf.includes("emoji") ? `<h4>Qual emoji</h4><div class="fg-emojis"><input type="text" id="fgEmoji" maxlength="16" placeholder="Outro" aria-label="Outro emoji" autocomplete="off" value="${EMOJIS.includes(o.emoji) ? "" : esc(o.emoji)}">${opc("emoji", EMOJIS.map(e => [e, e]), o.emoji)}</div>` : "") + (alvoMexer() ? (enfSoltos().length > 1 ? `<h4>Qual você quer mexer</h4>` + opc("mexer", enfSoltos().map(k => [k, NOMES[k]]), mexer) : "") + `<h4>Onde fica</h4>` + opc("lugar", [["", "Automático"], ["cima", "Em cima"], ["baixo", "Embaixo"], ["antes", "Antes da frase"], ["depois", "Depois da última palavra"]], o.des[mexer] ? null : o.lugar[mexer] || "") + `<p class="sub mt8">Ou arraste com o dedo ali na prévia.</p><h4>Tamanho</h4>${regua("tamanho", Math.round((o.tam[mexer] || 1) * 100) + "%")}` : "") + (semEnfeite() ? `<p class="sub mt8">Neste formato os enfeites não aparecem.</p>` : "");
    if (guia === "Cor") p.innerHTML = `<h4>Frase</h4>${bolas("cor", o.cor)}<h4>Destaque, enfeite e balão</h4>${bolas("cor2", o.cor2)}${mesmaCor() ? `<p class="sub mt8">O texto e o ${mesmaCor()} estão com a mesma cor.</p>` : ""}<h4>Contorno de adesivo</h4>${opc("ct", [["0", "Sem"], ["1", "Com"]], o.contorno ? "1" : "0")}`;
  }

  async function guardar(botao){
    const b = db(), config = JSON.parse(JSON.stringify(o));
    botao.disabled = true;
    if (b){
      const r = idMinha ? await b.from("ritual_figurinhas").update({ config }).eq("id", idMinha).select("id, config").single() : await b.from("ritual_figurinhas").insert({ config }).select("id, config").single();
      botao.disabled = false;
      if (r.error){ console.error(r.error); RL.avisar("Não deu pra guardar agora. Confere a internet."); return; }
      if (idMinha) minhas = minhas.map(m => m.id === idMinha ? r.data : m); else minhas.unshift(r.data);
      idMinha = r.data.id;
    } else {
      botao.disabled = false;
      if (idMinha) minhas = minhas.map(m => m.id === idMinha ? { id: idMinha, config } : m); else { idMinha = "n" + Date.now(); minhas.unshift({ id: idMinha, config }); }
    }
    RL.avisar("Guardada em Minhas ✓");
    if (tela){ pintar(); ver(); }
  }
  async function apagar(){
    if (!confirm("Apagar das suas figurinhas?")) return;
    const b = db();
    if (b){ const { error } = await b.from("ritual_figurinhas").delete().eq("id", idMinha); if (error){ RL.avisar("Não deu pra apagar. Confere a internet."); return; } }
    minhas = minhas.filter(m => m.id !== idMinha); RL.avisar("Apagada ✓"); fecharEditor();
  }
  async function copiar(botao){
    try {
      // a promessa vai direto: o iPhone só aceita copiar se começar no próprio toque
      await navigator.clipboard.write([new ClipboardItem({ "image/png": arquivo })]);
      botao.textContent = "Copiada ✓"; RL.avisar("Agora é só colar no Story.");
    } catch (e) { console.error(e); botao.textContent = "Copiar"; RL.avisar("Não deu pra copiar aqui. Usa o Salvar."); }
    setTimeout(() => { botao.textContent = "Copiar"; }, 1800);
  }
  async function salvar(){
    try { await RL.entregar([new File([await arquivo], "figurinha.png", { type: "image/png" })]); }
    catch (e) { console.error(e); RL.avisar("Não deu pra salvar. Tenta de novo."); }
  }

  function cliqueEditor(e){
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if (d.fechar != null) return fecharEditor();
    if (d.copiar != null) return copiar(b);
    if (d.salvar != null) return salvar();
    if (d.guardar != null) return guardar(b);
    if (d.apagar != null) return apagar();
    if (d.guia){ guia = d.guia; pintar(); tela.querySelector(".fg-fig").classList.toggle("mexe", guia === "Enfeite" && !!alvoMexer()); tela.querySelector(".fg-painel").scrollTop = 0; return; }
    if (d.fundo){ fundo = d.fundo; return ver(); }
    if (d.usar != null){
      const v = tela.querySelector("#fgFrase").value.trim().replace(/\*/g, "").replace(/\s+/g, " "); if (!v){ RL.avisar("Escreve a frase primeiro."); return; }
      o.frase = v; o.dest = [v.split(" ").length - 1];
    } else if (d.pal != null){ const i = Number(d.pal); o.dest = o.dest.includes(i) ? o.dest.filter(k => k !== i) : o.dest.concat(i); }
    else if (d.sem != null) o.simb = "";
    else if (d.simb) o.simb = d.simb;
    else if (d.estilo) o.estilo = d.estilo;
    else if (d.cor) o.cor = d.cor;
    else if (d.cor2) o.cor2 = d.cor2;
    else if (d.ct) o.contorno = d.ct === "1";
    else if (d.emoji) o.emoji = d.emoji;
    else if (d.enf){ if (o.enf.includes(d.enf)){ o.enf = o.enf.filter(k => k !== d.enf); delete o.des[d.enf]; } else { o.enf = o.enf.concat(d.enf); if (NOMES[d.enf]) mexer = d.enf; } }
    else if (d.mexer) mexer = d.mexer;
    else if (d.lugar != null){ o.lugar[mexer] = d.lugar; delete o.des[mexer]; }
    else if (d.tamanho) o.tam[mexer] = Math.max(.5, Math.min(3, Math.round(((o.tam[mexer] || 1) + Number(d.tamanho) * .25) * 100) / 100));
    else if (d.linhas != null){ o.linhas = d.linhas; o.letra = 1; }
    else if (d.esp) o.esp = Math.max(-.2, Math.min(1.5, Math.round((o.esp + Number(d.esp) * .1) * 10) / 10));
    else if (d.modelo) o.modelo = d.modelo;
    else if (d.extra != null) o.extra = d.extra;
    else return;
    const p = tela.querySelector(".fg-painel"), r = p.scrollTop;
    if (guia === "Estilo") p.querySelectorAll("[data-estilo]").forEach(x => x.classList.toggle("on", x.dataset.estilo === o.estilo)); else pintar();
    p.scrollTop = r; ver();
  }

  window.RL_Figurinhas = {
    async render(container){
      el = container; el.onclick = cliqueGaleria;
      el.innerHTML = `<div class="fg"><p class="ajuda">Carregando…</p></div>`;
      const raiz = el.querySelector(".fg"); window.scrollTo(0, 0);
      await Promise.all([carregarLetras(), carregarMinhas()]);
      if (raiz.isConnected) galeria();
    },
    // figurinha já montada pro treino ou cardio que acabou
    abrirPronta(tipo, nome, minutos){
      const n = (nome || "").toLowerCase();
      const simb = tipo === "cardio" ? (/caminhada/.test(n) ? "corrida" : "bike") : /perna|gl[uú]teo|inferior/.test(n) ? "inferior" : /superior|bra[cç]o/.test(n) ? "superior" : /hiit/.test(n) ? "hiit" : "peso";
      const tempo = minutos ? `${minutos} min` : "";
      abrirEditor(Object.assign({}, PADRAO, { estilo: "Gordinha", simb, extra: tempo }, tipo === "cardio" ? { frase: "cardio pago", dest: [0] } : { frase: "tá pago", dest: [0, 1] }), { extras: tempo ? [[tempo, "Tempo"]] : [] });
    },
    abrirPlano(texto){ abrirEditor(Object.assign({}, PADRAO, { estilo: "Gordinha", simb: "meta", frase: "mais um pra conta", dest: [2, 3], extra: texto }), { extras: texto ? [[texto, "Treino do ano"]] : [] }); },
    limpar(){ minhas = []; fecharEditor(true); }
  };
})();
