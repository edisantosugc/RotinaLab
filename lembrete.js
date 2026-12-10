/* =========================================================================
   RotinaLab — "Fechar o dia" e o lembrete diário no celular.
   A conta do que falta vem do banco (ritual_dia), a mesma que o lembrete usa.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  const ITENS = [["treino", "Treino", "nos dias da ficha"], ["cardio", "Cardio", ""], ["cabelo", "Cabelo", "só em dia de tratamento"], ["refeicoes", "Refeições", ""], ["agua", "Água", ""], ["skincare", "Skincare da manhã", ""], ["meus", "Meus itens da rotina", "os que você criou"]];
  let tela = null, itens = [];
  const db = () => (RL.estado.usuario ? RL.db : null), uid = () => RL.estado.usuario.id, perfil = () => RL.estado.perfil || {};
  const falhou = (e) => { console.error(e); RL.avisar("Não deu pra salvar. Confere a internet."); return false; };
  function abrirCheia(html, clique){ fechar(); tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo">${html}</div>`; tela.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.x != null) return fechar(true); clique(b, b.dataset); }); document.body.appendChild(tela); document.body.classList.add("sem-rolagem"); return tela; }
  function fechar(atualiza){ if (!tela) return; tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); if (atualiza && location.hash === "#hoje") RL.abrirAba("hoje"); }
  const topo = (p, t) => `<div class="cab com-pil"><div><small>${p}</small><h2>${t}</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>`;

  /* ---------------- fechar o dia ---------------- */
  async function carregar(){
    const b = db();
    if (!b){ if (!itens.length) itens = [{ tipo: "treino", nome: "Treino A", feito: true }, { tipo: "cardio", nome: "Cardio", feito: false }, { tipo: "cabelo", nome: "Cabelo", feito: true }, { tipo: "refeicao", nome: "Almoço", feito: true }, { tipo: "refeicao", nome: "Janta", feito: false }, { tipo: "agua", nome: "Água", detalhe: "6 de 8 copos", copos: 6, feito: false }]; return true; }
    const { data, error } = await b.rpc("ritual_dia", { p_user: uid(), p_data: RL.diaISO() }); if (error){ console.error(error); return false; }
    itens = data || []; return true;
  }
  const BOTAO = { treino: ["fiz", "Fiz"], cardio: ["fiz", "Fiz"], skincare: ["fiz", "Fiz"], meu: ["fiz", "Fiz"], cabelo: ["cuidados", "Abrir"], refeicao: ["dieta", "Abrir"] };
  function pintar(){
    const d = new Date(), faltam = itens.filter(i => !i.feito), feitos = itens.filter(i => i.feito);
    const linha = (i) => { const n = itens.indexOf(i), [a, t] = BOTAO[i.tipo] || []; return `<div class="dt-al"><span class="lb-n"><span class="ck ${i.feito ? "ok" : ""}"></span><span>${esc(i.nome)}${i.detalhe ? `<span class="sub">${esc(i.detalhe)}</span>` : ""}</span></span>${i.feito ? "" : `<span class="num">${i.tipo === "agua" ? `<button type="button" class="pil" data-agua="1">+1</button><button type="button" class="pil cd-on" data-agua="2">+2</button>` : `<button type="button" class="pil cd-on" data-${a}="${n}">${t}</button>`}</span>`}</div>`; };
    return `${topo(d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }), "Fechar o dia")}
      ${!itens.length ? `<div class="c em-breve"><b>Nada pra conferir hoje</b>Escolha o que entra aqui em Mais → Lembrete do dia.</div>` : faltam.length ? `<p class="ajuda">${faltam.length === 1 ? "Falta 1" : `Faltam ${faltam.length}`}. Marque o que fez, o resto pode ficar.</p><div class="c dt-ref">${faltam.map(linha).join("")}</div>` : `<div class="c em-breve"><b>Tudo feito hoje ✓</b>Dia fechado. Bom descanso!</div>`}
      ${feitos.length ? `<p class="secao">Já feito</p><div class="c dt-ref">${feitos.map(linha).join("")}</div>` : ""}<button type="button" class="btn" data-x>${faltam.length ? "Fechar assim mesmo" : "Pronto"}</button>`;
  }
  async function marcarItem(tipo){
    const b = db(), { data } = await b.from("ritual_rotina_itens").select("id").eq("user_id", uid()).eq("tipo", tipo).eq("ativo", true).limit(1);
    if (!data || !data[0]) return false;
    const { error } = await b.from("ritual_rotina_marcas").upsert({ item_id: data[0].id, data: RL.diaISO() }, { onConflict: "item_id,data", ignoreDuplicates: true }); return !error;
  }
  async function fiz(i){
    const b = db(), dia = RL.diaISO(); if (!b){ i.feito = true; return true; }
    let r = { error: null };
    if (i.tipo === "meu") r = await b.from("ritual_rotina_marcas").upsert({ item_id: i.id, data: dia }, { onConflict: "item_id,data", ignoreDuplicates: true });
    if (i.tipo === "treino" && !(await marcarItem("treino"))){ RL.avisar("Abre a aba Treino pra registrar este."); return false; }
    if (i.tipo === "cardio"){ r = await b.from("ritual_cardios").insert({ data: dia, modalidade: "bike" }); if (!r.error) await marcarItem("cardio"); }
    if (i.tipo === "skincare"){ const p = await b.from("ritual_skincare_passos").select("id").eq("user_id", uid()).eq("periodo", "manha"); r = p.error ? p : await b.from("ritual_skincare_marcas").upsert(p.data.map(x => ({ passo_id: x.id, data: dia })), { onConflict: "passo_id,data", ignoreDuplicates: true }); if (!r.error) await marcarItem("skincare_manha"); }
    if (r.error) return falhou(r.error);
    i.feito = true; return true;
  }
  async function abrirDia(){
    if (!(await carregar())){ RL.avisar("Não consegui abrir agora. Confere a internet."); return; }
    const t = abrirCheia(pintar(), async (b, d) => {
      const des = () => { if (tela === t) t.querySelector(".miolo").innerHTML = pintar(); };
      if (d.cuidados || d.dieta){ fechar(); return RL.abrirAba(d.cuidados ? "cuidados" : "dieta"); }
      if (d.fiz){ b.disabled = true; if (await fiz(itens[Number(d.fiz)])) des(); else b.disabled = false; return; }
      if (d.agua){
        const i = itens.find(x => x.tipo === "agua"), meta = perfil().agua_meta_copos || 8, n = i.copos + Number(d.agua), bb = db(); b.disabled = true;
        if (bb){ const { error } = await bb.from("ritual_agua").upsert({ user_id: uid(), data: RL.diaISO(), copos: n }, { onConflict: "user_id,data" }); if (error){ b.disabled = false; return falhou(error); } }
        i.copos = n; i.detalhe = `${n} de ${meta} copos`; i.feito = n >= meta; des();
      }
    });
  }

  /* ---------------- configurar o lembrete ---------------- */
  const chamar = async (acao) => { const { data, error } = await RL.db.functions.invoke("lembrete-diario", { body: { acao } }); if (error) throw error; return data; };
  const emBytes = (t) => Uint8Array.from(atob((t + "=".repeat((4 - t.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  async function inscrever(){
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)){ RL.avisar("No iPhone, abra pelo ícone da tela de início pra ligar o lembrete."); return false; }
    if (await Notification.requestPermission() !== "granted"){ RL.avisar("Libere as notificações do RotinaLab nos Ajustes do celular."); return false; }
    const reg = await navigator.serviceWorker.ready, { chave } = await chamar("chave"), atual = await reg.pushManager.getSubscription();
    const s = atual || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: emBytes(chave) }), j = s.toJSON();
    const { error } = await db().from("ritual_push").upsert({ user_id: uid(), endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
    return error ? falhou(error) : true;
  }
  async function salvar(c){ if (db()) return RL.salvarPerfil(c); RL.estado.perfil = Object.assign({}, perfil(), c); return true; }
  function abrirConfig(){
    const lista = () => perfil().lembrete_itens || ["treino", "cardio", "cabelo", "refeicoes", "agua", "skincare"];
    const tg = (k, n, sub, on) => `<button type="button" class="lb-tg" data-tg="${k}" aria-pressed="${on}"><span class="txt">${n}${sub ? `<span class="sub">${sub}</span>` : ""}</span><span class="tg ${on ? "on" : ""}"></span></button>`;
    const html = () => { const on = !!perfil().lembrete_ativo; return `${topo("mais", "Lembrete do dia")}<div class="c dt-ref">${tg("ativo", "Lembrete diário", "só chega se faltar alguma coisa", on)}<label class="lb-tg"><span class="txt">Horário</span><input type="time" id="lbHora" step="300" value="${esc(perfil().lembrete_hora || "20:00")}"></label></div>
      <p class="secao">O que conferir</p><div class="c dt-ref">${ITENS.map(([k, n, s]) => tg(k, n, s, lista().includes(k))).join("")}</div>
      ${on ? `<button type="button" class="btn cont" data-teste>Mandar um de teste</button>` : ""}<button type="button" class="btn cont mt8" data-dia>Abrir “Fechar o dia”</button><p class="nota">Vale pra cada aparelho: ligue no celular onde quer receber.</p>`; };
    const t = abrirCheia(html(), async (b, d) => {
      const des = () => { if (tela === t) t.querySelector(".miolo").innerHTML = html(); };
      if (d.dia != null) return abrirDia();
      if (d.teste != null){ b.disabled = true; try { const r = await chamar("teste"); RL.avisar(r.enviados ? "Enviado! Deve chegar em segundos." : "Nenhum aparelho ligado. Desligue e ligue o lembrete."); } catch (e) { console.error(e); RL.avisar("Não deu pra mandar agora."); } b.disabled = false; return; }
      if (!d.tg) return;
      if (d.tg === "ativo"){
        b.disabled = true;
        const ligar = !perfil().lembrete_ativo;
        try { if (!ligar || !db() || await inscrever()) if (await salvar({ lembrete_ativo: ligar })) RL.avisar(ligar ? "Lembrete ligado ✓" : "Lembrete desligado"); } catch (e) { console.error(e); RL.avisar("Não deu pra ligar agora. Tenta de novo."); }
        return des();
      }
      const l = lista(); if (await salvar({ lembrete_itens: l.includes(d.tg) ? l.filter(k => k !== d.tg) : l.concat(d.tg) })) des();
    });
    // horário novo: se já passou o de hoje, vale a partir de amanhã
    t.addEventListener("change", async (e) => { if (e.target.id === "lbHora" && e.target.value && await salvar({ lembrete_hora: e.target.value })) RL.avisar(`Lembrete às ${e.target.value} ✓`); });
  }

  window.RL_Lembrete = { inscrever, abrirDia, abrirConfig, limpar(){ itens = []; fechar(); } };
})();
