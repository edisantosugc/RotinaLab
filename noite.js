/* =========================================================================
   RotinaLab — Noite (dentro de "Mais"): rotina de dormir, respiração guiada,
   gratidão, "tirar da cabeça", bom dia e diário do sono.
   A noite leva a data do dia que está acabando; de madrugada (até 4h) ainda
   é a noite anterior. Dá pra preencher noites passadas.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const ITENS = [["luz", "Luz baixa e celular de lado", "luz forte à noite atrasa o sono"], ["skincare", "Skincare da noite", ""], ["cabeca", "Tirar da cabeça", "anotar o que tem pra amanhã"], ["gratidao", "3 gratidões", "guarda no seu diário"], ["respirar", "Respirar", "3 a 10 min, com a bolinha na tela"]];
  const NOTAS = [["😩", "péssimo"], ["😕", "mal"], ["😐", "ok"], ["🙂", "bem"], ["😴", "ótimo"]];
  // [código, nome, descrição, [[fala, segundos, bolinha cheia?]]]
  const RITMOS = [["calmo", "Desacelerar", "puxa 4, solta 6 · ritmo calmo", [["puxa", 4, 1], ["solta", 6, 0]]], ["soltar", "Soltar o dia", "puxa 4, segura 2, solta 8", [["puxa", 4, 1], ["segura", 2, 1], ["solta", 8, 0]]], ["silencio", "Só silêncio", "a bolinha acompanha, sem contagem", [["", 4, 1], ["", 6, 0]]]];
  let el = null, vez = 0, tela = null, passosPele = 0, peleFeita = false;
  const s = { noites: {} };
  const db = () => (RL.estado.usuario ? RL.db : null), uid = () => RL.estado.usuario.id, perfil = () => RL.estado.perfil || {};
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const mais = (iso, n) => { const d = lerData(iso); d.setDate(d.getDate() + n); return RL.diaISO(d); };
  const curta = (iso) => `${DIAS[lerData(iso).getDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const estaNoite = () => new Date().getHours() < 4 ? mais(RL.diaISO(), -1) : RL.diaISO();
  const min = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
  const hhmm = (m) => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  const durou = (a, b) => a && b ? ((min(b) - min(a)) + 1440) % 1440 : null;
  const txtHoras = (m) => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;
  const vazia = (data) => ({ data, feitos: [], gratidao: [], amanha: [], dormir_previsto: null, dormi: null, acordei: null, nota: null });
  const noite = (d) => s.noites[d] || vazia(d);
  const meta = () => perfil().sono_dormir || "22:00", dormirDe = (d) => noite(d).dormir_previsto || meta(), acordarDe = () => perfil().sono_acordar || "06:00";
  const avisoMin = () => ({ "30min": 30, "1h": 60 })[perfil().lembrete_desacelerar] || 0;

  async function carregar(){
    const b = db();
    if (!b){ if (!Object.keys(s.noites).length) exemplo(); return true; }
    const [ns, ps] = await Promise.all([
      b.from("ritual_noites").select("*").eq("user_id", uid()).order("data", { ascending: false }).limit(400),
      b.from("ritual_skincare_passos").select("id").eq("user_id", uid()).eq("periodo", "noite")
    ]);
    if (ns.error || ps.error){ console.error(ns.error || ps.error); return false; }
    s.noites = {}; (ns.data || []).forEach(n => { s.noites[n.data] = n; }); passosPele = (ps.data || []).length; peleFeita = false;
    if (passosPele){ const m = await b.from("ritual_skincare_marcas").select("passo_id").in("passo_id", ps.data.map(p => p.id)).eq("data", estaNoite()); peleFeita = (m.data || []).length >= passosPele; }
    return true;
  }
  function exemplo(){
    const h = RL.diaISO();
    [[-1, "22:20", "05:40", 4, ["café quentinho de manhã", "o vídeo ficou pronto"]], [-2, "23:10", "06:00", 3, ["passeio no fim da tarde"]], [-4, "22:00", "05:30", 5, ["dormi cedo!"]], [-5, "22:30", "05:30", 4, ["visita boa"]]].forEach(([n, a, c, t, g]) => { const d = mais(h, n); s.noites[d] = Object.assign(vazia(d), { dormi: a, acordei: c, nota: t, gratidao: g }); });
    passosPele = 3;
  }
  async function salvar(data, campos){
    const b = db();
    if (b){
      const { data: r, error } = await b.from("ritual_noites").upsert(Object.assign({ user_id: uid(), data }, campos), { onConflict: "user_id,data" }).select().single();
      if (error){ console.error(error); RL.avisar("Não deu pra salvar. Confere a internet."); return false; }
      s.noites[data] = r;
    } else s.noites[data] = Object.assign(noite(data), campos);
    return true;
  }
  async function salvarPerfil(c){ if (db()) return RL.salvarPerfil(c); RL.estado.perfil = Object.assign({}, perfil(), c); return true; }
  async function marcarSono(){
    const b = db(); if (!b) return;
    const { data } = await b.from("ritual_rotina_itens").select("id").eq("user_id", uid()).eq("tipo", "sono").eq("ativo", true).limit(1);
    if (data && data[0]) await b.from("ritual_rotina_marcas").upsert({ item_id: data[0].id, data: estaNoite() }, { onConflict: "item_id,data", ignoreDuplicates: true });
  }

  /* ---------------- tela principal ---------------- */
  const itensLigados = () => ITENS.filter(i => (perfil().noite_itens || ITENS.map(x => x[0])).includes(i[0]) && (i[0] !== "skincare" || passosPele));
  const feito = (k, n) => k === "skincare" ? peleFeita : k === "gratidao" ? n.gratidao.length > 0 : k === "cabeca" ? n.amanha.length > 0 : n.feitos.includes(k);
  function desenhar(){
    const raiz = el && el.querySelector(".noite"); if (!raiz) return;
    const d = estaNoite(), n = noite(d), dorme = dormirDe(d), x = new Date(), falta = ((min(dorme) - x.getHours() * 60 - x.getMinutes()) + 1440) % 1440, mudou = dorme !== meta(), ontem = noite(mais(d, -1)), boa = n.feitos.includes("boanoite");
    const sub = (k, t) => k === "skincare" ? `${passosPele} passos` : k === "gratidao" && n.gratidao.length ? `${n.gratidao.length} hoje` : k === "cabeca" && n.amanha.length ? `${n.amanha.length} pra amanhã` : t;
    raiz.innerHTML = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button><div class="cab com-pil"><div><small>${curta(d)}</small><h2>Noite</h2></div><button type="button" class="pil" data-editar>editar</button></div>
      ${!ontem.nota && !ontem.dormi ? `<button type="button" class="op" data-manha="${mais(d, -1)}"><span><b>Como você dormiu?</b><span class="s">falta registrar a última noite</span></span><span class="seta">›</span></button>` : ""}
      <button type="button" class="c nt-hrs" data-hoje><span><small>${mudou ? "hoje vou dormir" : "dormir"}</small><b>${dorme}</b></span><span><small>acordar</small><b>${acordarDe()}</b></span></button>
      <p class="sub centro">${txtHoras(durou(dorme, acordarDe()) || 0)} de sono${falta <= 240 && !boa ? ` · ${falta < 60 ? falta + " min" : txtHoras(falta)} pra dormir` : ""}.${avisoMin() ? ` Aviso às ${hhmm(min(dorme) - avisoMin())}.` : ""}<br>Vai dormir mais tarde? Toque no horário.</p>
      <div class="c dt-ref mt12">${itensLigados().map(([k, nome, t]) => `<button type="button" class="cd-passo" data-item="${k}"><span class="ck ${feito(k, n) ? "ok" : ""}"></span><span class="txt">${nome}<span class="sub">${sub(k, t)}</span></span>${k === "luz" ? "" : `<span class="seta">›</span>`}</button>`).join("")}</div>
      ${boa ? `<div class="c em-breve"><b>Boa noite 🌙</b>Agora é só descansar.</div>` : `<button type="button" class="btn" data-boa>Boa noite</button>`}
      <button type="button" class="op mt12" data-diario><span><b>Sono e diário</b><span class="s">suas noites e gratidões</span></span><span class="seta">›</span></button>
      <p class="nota">Último café até umas ${hhmm(min(dorme) - 360)}. Banho morno 1 a 2 horas antes ajuda a pegar no sono.</p>`;
  }

  /* ---------------- telas cheias ---------------- */
  function abrirCheia(html, clique){
    fechar();
    tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo">${html}</div>`;
    tela.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.x != null) return fechar(); clique(b, b.dataset); });
    document.body.appendChild(tela); document.body.classList.add("sem-rolagem"); return tela;
  }
  function fechar(){ pararRespirar(); if (tela){ tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); } }
  const topo = (p, t) => `<div class="cab com-pil"><div><small>${p}</small><h2>${t}</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>`;
  const linhas = (id, l, n, dica) => `<div class="c dt-ref">${Array.from({ length: n }, (_, i) => `<label class="nt-lin"><b>${i + 1}</b><input type="text" data-${id}="${i}" maxlength="140" value="${esc(l[i] || "")}" placeholder="${i === 0 ? dica : ""}"></label>`).join("")}</div>`;
  const colher = (id) => Array.from(tela.querySelectorAll(`[data-${id}]`)).map(i => i.value.trim()).filter(Boolean);

  function abrirEscrever(data, foco){
    const n = noite(data), g = foco === "gratidao";
    const blocoG = `<h3 class="nt-t">Gratidão</h3><p class="ajuda">Pelo que você agradece? Pode ser coisa pequena, e só uma também vale.</p>${linhas("g", n.gratidao, 3, "ex.: café quentinho de manhã")}`;
    const blocoA = `<h3 class="nt-t">Tirar da cabeça</h3><p class="ajuda">O que precisa lembrar amanhã? Quanto mais específico, melhor.</p>${linhas("a", n.amanha, Math.max(4, n.amanha.length + 1), "ex.: gravar o vídeo às 9h")}`;
    abrirCheia(`${topo(curta(data), g ? "3 gratidões" : "Pra amanhã")}${g ? blocoG + blocoA : blocoA + blocoG}<button type="button" class="btn" data-ok>Guardar</button>`, async (b, d) => {
      if (d.ok == null) return; b.disabled = true;
      if (await salvar(data, { gratidao: colher("g"), amanha: colher("a") })){ fechar(); RL.avisar("Guardado ✓"); desenhar(); } else b.disabled = false;
    });
  }
  function abrirManha(data, aoSalvar){
    const n = noite(data), f = { nota: n.nota, dormi: n.dormi || dormirDe(data), acordei: n.acordei || acordarDe() }, eOntem = data === mais(RL.diaISO(), -1), nome = perfil().como_chamar;
    const dur = () => { const m = durou(f.dormi, f.acordei); return m ? `${txtHoras(m)} de sono${m > 840 ? ". Confere os horários" : ""}` : ""; };
    const t = abrirCheia(`${topo(`noite de ${curta(data)}`, eOntem && new Date().getHours() < 12 ? `Bom dia${nome ? ", " + esc(nome) : ""}` : "Essa noite")}
      <div class="c"><b>Como você dormiu?</b><div class="nt-notas">${NOTAS.map(([e, x], i) => `<button type="button" data-nota="${i + 1}" class="${f.nota === i + 1 ? "on" : ""}">${e}<small>${x}</small></button>`).join("")}</div></div>
      <div class="duas"><label class="campo"><span>Dormi às</span><input type="time" id="ntD" value="${f.dormi}"></label><label class="campo"><span>Acordei às</span><input type="time" id="ntA" value="${f.acordei}"></label></div><p class="sub centro" id="ntDur">${dur()}</p>
      ${n.amanha.length ? `<div class="c mt12"><b>Pra ${eOntem ? "hoje" : "o dia seguinte"} você anotou</b>${n.amanha.map(a => `<p class="nt-nota">${esc(a)}</p>`).join("")}</div>` : ""}
      <button type="button" class="btn mt12" data-ok>Salvar</button>${n.gratidao.length ? "" : `<button type="button" class="link-sair" data-escrever>Escrever uma gratidão dessa noite</button>`}`, async (b, d) => {
      if (d.nota){ f.nota = Number(d.nota); t.querySelectorAll("[data-nota]").forEach(x => x.classList.toggle("on", x === b)); return; }
      if (d.escrever != null) return abrirEscrever(data, "gratidao");
      if (d.ok == null) return;
      if (!f.dormi || !f.acordei){ RL.avisar("Coloque os dois horários."); return; }
      b.disabled = true;
      if (await salvar(data, { nota: f.nota, dormi: f.dormi, acordei: f.acordei })){ fechar(); RL.avisar("Noite registrada ✓"); if (aoSalvar) aoSalvar(); else if (location.hash === "#hoje") RL.abrirAba("hoje"); else desenhar(); } else b.disabled = false;
    });
    t.addEventListener("input", (e) => { if (e.target.id === "ntD") f.dormi = e.target.value; if (e.target.id === "ntA") f.acordei = e.target.value; t.querySelector("#ntDur").textContent = dur(); });
  }
  function abrirDiario(){
    const h = RL.diaISO(), dias = Array.from({ length: 7 }, (_, i) => mais(estaNoite(), i - 7)), dur = dias.map(d => durou(noite(d).dormi, noite(d).acordei)), com = dur.filter(Boolean), media = com.length ? Math.round(com.reduce((a, b) => a + b, 0) / com.length) : 0;
    const g = Object.values(s.noites).filter(n => n.gratidao.length).sort((a, b) => a.data < b.data ? 1 : -1);
    const t = abrirCheia(`${topo("noite", "Sono e diário")}<div class="c"><div class="bl-cab"><b>Últimas 7 noites</b><span>${media ? "média " + txtHoras(media) : "sem registro ainda"}</span></div>
      <div class="nt-sem">${dias.map((d, i) => `<button type="button" data-noite="${d}" aria-label="Noite de ${curta(d)}"><small>${dur[i] ? txtHoras(dur[i]) : "+"}</small><i class="${!dur[i] ? "v" : dur[i] >= 420 ? "" : "m"}" style="height:${dur[i] ? Math.min(96, dur[i] / 6) : 4}px"></i><span>${DIAS[lerData(d).getDay()]}</span></button>`).join("")}</div><p class="sub mt8">Toque num dia pra registrar ou corrigir. Azul-escuro é de 7 horas pra cima.</p></div>
      <label class="op nt-outro"><span><b>Registrar outra noite</b><span class="s">escolha a data</span></span><span class="seta">›</span><input type="date" id="ntOutra" max="${mais(estaNoite(), -1)}"></label>
      ${g.length > 3 ? `<button type="button" class="op" data-surpresa><span><b>Reler um dia qualquer</b><span class="s">abre uma gratidão antiga, de surpresa</span></span><span class="seta">›</span></button>` : ""}
      <p class="secao">Gratidões</p>${g.length ? `<div class="c dt-ref">${g.slice(0, 60).map(n => `<button type="button" class="nt-dia" data-grat="${n.data}"><small>${curta(n.data)}</small>${n.gratidao.map(esc).join(" · ")}</button>`).join("")}</div>` : `<div class="c em-breve">As suas aparecem aqui.</div>`}`, (b, d) => {
      if (d.noite) return abrirManha(d.noite);
      if (d.grat) return abrirEscrever(d.grat, "gratidao");
      if (d.surpresa != null){
        const n = g[3 + Math.floor(Math.random() * (g.length - 3))];
        RL.abrirFolha(`<h3>${curta(n.data)}</h3>${n.gratidao.map(x => `<p class="nt-nota">${esc(x)}</p>`).join("")}<button type="button" class="link-sair" data-f>Fechar</button>`, (f) => f.addEventListener("click", (e) => { if (e.target.closest("[data-f]")){ RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela); } }));
      }
    });
    t.addEventListener("change", (e) => { if (e.target.id === "ntOutra" && e.target.value && e.target.value < h) abrirManha(e.target.value); });
  }

  /* ---------------- horários ---------------- */
  function folhaHoje(){
    const d = estaNoite();
    RL.abrirFolha(`<h3>Hoje vou dormir às</h3><p class="ajuda">Só muda esta noite${avisoMin() ? ", e o aviso acompanha" : ""}. Sua meta continua ${meta()}.</p>
      <div class="chips mb12">${[0, 30, 60, 90, 120].map(x => { const h = hhmm(min(meta()) + x); return `<button type="button" class="chip ${dormirDe(d) === h ? "on" : ""}" data-h="${h}">${h}</button>`; }).join("")}</div>
      <label class="campo"><span>Outro horário</span><input type="time" id="ntH" value="${dormirDe(d)}"></label><button type="button" class="btn" data-h="">Salvar</button><button type="button" class="link-sair" data-f>Cancelar</button>`, (f) => f.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.h != null){
        const h = b.dataset.h || f.querySelector("#ntH").value; if (!h) return; b.disabled = true;
        if (!(await salvar(d, { dormir_previsto: h === meta() ? null : h }))){ b.disabled = false; return; }
        const a = avisoMin(); RL.avisar(a ? `Combinado! Te aviso às ${hhmm(min(h) - a)}.` : "Combinado ✓"); desenhar();
      }
      RL.fecharFolha();
    }));
  }
  function folhaEditar(){
    let itens = (perfil().noite_itens || ITENS.map(x => x[0])).slice(), av = perfil().lembrete_desacelerar || "1h", dh = meta(), ah = acordarDe();
    const html = () => `<div class="puxador"></div><h3>Minha meta de sono</h3><div class="duas"><label class="campo"><span>Dormir às</span><input type="time" id="neD" value="${dh}"></label><label class="campo"><span>Acordar às</span><input type="time" id="neA" value="${ah}"></label></div>
      <div class="campo"><span>Aviso pra desacelerar</span><div class="chips">${[["1h", "1 hora antes"], ["30min", "30 min antes"], ["nenhum", "Sem aviso"]].map(([k, n]) => `<button type="button" class="chip ${av === k ? "on" : ""}" data-av="${k}">${n}</button>`).join("")}</div></div>
      <p class="secao">Minha rotina da noite</p><div class="c dt-ref">${ITENS.map(([k, n]) => `<button type="button" class="lb-tg" data-it="${k}" aria-pressed="${itens.includes(k)}"><span class="txt">${n}</span><span class="tg ${itens.includes(k) ? "on" : ""}"></span></button>`).join("")}</div>
      <button type="button" class="btn" data-ok>Salvar</button><button type="button" class="link-sair" data-f>Cancelar</button>`;
    RL.abrirFolha("", (f) => {
      f.innerHTML = html();
      f.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset; dh = f.querySelector("#neD").value || dh; ah = f.querySelector("#neA").value || ah;
        if (d.av || d.it){ if (d.av) av = d.av; else itens = itens.includes(d.it) ? itens.filter(k => k !== d.it) : itens.concat(d.it); const y = f.scrollTop; f.innerHTML = html(); f.scrollTop = y; return; }
        if (d.ok != null){
          b.disabled = true;
          // o aviso precisa deste aparelho inscrito nas notificações
          if (av !== "nenhum" && db() && window.RL_Lembrete){ try { await window.RL_Lembrete.inscrever(); } catch (x) { console.error(x); } }
          if (!(await salvarPerfil({ sono_dormir: dh, sono_acordar: ah, lembrete_desacelerar: av, noite_itens: itens }))){ b.disabled = false; return; }
          const bb = db(); if (bb) await bb.from("ritual_rotina_itens").update({ nome: `Dormir às ${dh}`, horario: dh }).eq("user_id", uid()).eq("tipo", "sono");
          RL.avisar("Salvo ✓"); desenhar();
        }
        RL.fecharFolha();
      });
    });
  }

  /* ---------------- respirar ---------------- */
  let resp = null, trava = null;
  function pararRespirar(){
    if (!resp) return; clearTimeout(resp.t); clearInterval(resp.rel); resp = null;
    try { speechSynthesis.cancel(); } catch (e) {}
    if (trava){ trava.release().catch(() => {}); trava = null; }
  }
  function abrirRespirar(){
    let r = "calmo", m = 5, voz = true;
    const html = () => `${topo("noite", "Respirar")}${RITMOS.map(([k, n, d]) => `<button type="button" class="op ${r === k ? "on" : ""}" data-r="${k}"><span><b>${n}</b><span class="s">${d}</span></span></button>`).join("")}
      <p class="secao">Quanto tempo</p><div class="chips">${[3, 5, 10].map(x => `<button type="button" class="chip ${m === x ? "on" : ""}" data-m="${x}">${x} min</button>`).join("")}</div>
      ${r === "silencio" ? "" : `<p class="secao">Guia</p><div class="chips"><button type="button" class="chip ${voz ? "on" : ""}" data-v="1">Voz</button><button type="button" class="chip ${voz ? "" : "on"}" data-v="0">Só a tela</button></div>`}
      <button type="button" class="btn mt12" data-vai>Começar</button><p class="nota">Se ficar tonta ou desconfortável, volte a respirar normal.</p>`;
    const t = abrirCheia(html(), (b, d) => {
      if (d.vai != null) return respirar(RITMOS.find(x => x[0] === r), m, voz && r !== "silencio");
      if (d.r) r = d.r; if (d.m) m = Number(d.m); if (d.v) voz = d.v === "1"; t.querySelector(".miolo").innerHTML = html();
    });
  }
  function respirar(ritmo, minutos, voz){
    const t = abrirCheia(`<div class="nt-resp"><p id="ntFalta">&nbsp;</p><div class="nt-area"><div class="nt-bola" id="ntBola"></div><b id="ntFase"></b></div><p id="ntConta">&nbsp;</p><button type="button" data-x>Terminar</button></div>`, () => {});
    t.classList.add("nt-escura");
    const bola = t.querySelector("#ntBola"), fase = t.querySelector("#ntFase"), conta = t.querySelector("#ntConta"), falta = t.querySelector("#ntFalta"), eu = resp = { t: 0, rel: 0 }, fases = ritmo[3], fim = Date.now() + 1500 + minutos * 6e4;
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(w => { if (resp === eu) trava = w; else w.release(); }).catch(() => {});
    const falar = (x) => { if (!voz || !x) return; try { const u = new SpeechSynthesisUtterance(x); u.lang = "pt-BR"; u.rate = .75; u.volume = .7; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} };
    let i = 0, ini = 0, atual = null;
    const passo = () => {
      if (resp !== eu) return;
      if (i % fases.length === 0 && Date.now() >= fim) return acabou();
      atual = fases[i++ % fases.length]; ini = Date.now();
      fase.textContent = atual[0]; falar(atual[0]); bola.style.transitionDuration = atual[1] + "s"; bola.classList.toggle("cheia", !!atual[2]);
      eu.t = setTimeout(passo, atual[1] * 1000);
    };
    const acabou = async () => { fechar(); const d = estaNoite(), n = noite(d); RL.avisar("Respirou fundo ✓"); if (!n.feitos.includes("respirar")) await salvar(d, { feitos: n.feitos.concat("respirar") }); desenhar(); };
    eu.rel = setInterval(() => {
      const x = Math.max(0, Math.ceil((fim - Date.now()) / 1000)); falta.textContent = x ? `faltam ${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}` : "última respiração";
      if (atual && atual[0]) conta.textContent = Math.min(atual[1], Math.floor((Date.now() - ini) / 1000) + 1);
    }, 200);
    fase.textContent = ritmo[0] === "silencio" ? "" : "prepara"; eu.t = setTimeout(passo, 1500);
  }

  /* ---------------- toques ---------------- */
  async function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return; const d = b.dataset, hoje = estaNoite(), n = noite(hoje);
    if (d.mais != null) return RL.abrirAba("mais");
    if (d.editar != null) return folhaEditar();
    if (d.hoje != null) return folhaHoje();
    if (d.manha) return abrirManha(d.manha);
    if (d.diario != null) return abrirDiario();
    if (d.item === "luz"){ b.disabled = true; await salvar(hoje, { feitos: n.feitos.includes("luz") ? n.feitos.filter(k => k !== "luz") : n.feitos.concat("luz") }); return desenhar(); }
    if (d.item === "skincare") return window.RL_Cuidados && window.RL_Cuidados.abrirPele("noite");
    if (d.item === "cabeca" || d.item === "gratidao") return abrirEscrever(hoje, d.item);
    if (d.item === "respirar") return abrirRespirar();
    if (d.boa != null){ b.disabled = true; if (await salvar(hoje, { feitos: n.feitos.concat("boanoite") })){ marcarSono(); RL.avisar(`Boa noite${perfil().como_chamar ? ", " + perfil().como_chamar : ""} 🌙`); } desenhar(); }
  }
  window.RL_Noite = {
    async render(container){
      el = container; const minha = ++vez; el.onclick = aoClicar; el.innerHTML = `<div class="noite"><p class="ajuda">Carregando…</p></div>`; window.scrollTo(0, 0);
      const raiz = el.querySelector(".noite"), ok = await carregar(); if (minha !== vez || !raiz.isConnected) return;
      if (!ok){ raiz.innerHTML = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button><div class="c em-breve"><b>Não consegui abrir agora</b>Confere a internet e tenta de novo.</div>`; return; }
      desenhar();
    },
    // de manhã, o Hoje pergunta da última noite (se ainda não respondeu)
    async faltaOntem(){ const h = new Date().getHours(); if (h >= 12 || h < 4 || !(await carregar())) return null; const d = mais(RL.diaISO(), -1), n = noite(d); return n.nota || n.dormi ? null : d; },
    abrirManha,
    // Constância: abre a noite de qualquer data (carrega antes, se precisar)
    async anotar(data, aoSalvar){ if (!(await carregar())){ RL.avisar("Não consegui abrir agora."); return; } abrirManha(data, aoSalvar); },
    limpar(){ vez++; fechar(); s.noites = {}; }
  };
})();
