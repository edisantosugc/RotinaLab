/* =========================================================================
   RotinaLab — primeiro acesso: uma pergunta por tela, tudo pode ser pulado
   e revisado depois (Mais → Revisar o primeiro acesso). Cada tela salva ao
   tocar em "Continuar". Produtos e passos do skincare salvam na hora.
   Nada pessoal fica no código: o que aparece como sugestão vem do banco.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL;
  const esc = RL.esc;
  const TOTAL = 11;
  const ANO_PLANO = 2027;
  const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];            // 0 = domingo
  const CICLO_DIA = ["treino_cardio", "treino", "cardio", "descanso"];
  const NOME_DIA = { treino_cardio: "treino<br>cardio", treino: "treino", cardio: "cardio", descanso: "folga" };
  const FUNCOES_CABELO = ["Hidratação", "Nutrição", "Reconstrução", "Umectação", "Limpeza", "Finalização"];

  let el = null, aoTerminar = null, passo = 0;
  let r = {}, produtos = [], passosSkin = [], tinhaSugestaoCabelo = false, tinhaSugestaoSkin = false;
  const db = () => (RL.estado.usuario ? RL.db : null);   // prévia local: sem banco

  /* ---------------- carregar o que já existe ---------------- */
  async function carregar(){
    const p = RL.estado.perfil || {};
    r = {
      nome_completo: p.nome_completo || "", como_chamar: p.como_chamar || "",
      idade: p.idade || "", sexo: p.sexo || "Feminino", altura_m: p.altura_m || "", peso: "",
      objetivo: p.objetivo || "", onde_treina: p.onde_treina || [], nivel_atividade: p.nivel_atividade || "",
      semana_treino: Array.isArray(p.semana_treino) && p.semana_treino.length === 7 ? p.semana_treino.slice() : ["cardio", "treino_cardio", "treino_cardio", "treino_cardio", "treino_cardio", "treino_cardio", "cardio"],
      tem_treino: p.tem_treino == null ? "" : String(p.tem_treino), tem_dieta: p.tem_dieta == null ? "" : String(p.tem_dieta), fase_dieta: p.fase_dieta || "",
      cabelo: Object.assign({ tipo: "", fio: "", percebe: [], quimica: "", lavagem: [], nao_gosta: [] }, p.cabelo || {}),
      sono_dormir: p.sono_dormir || "23:00", sono_acordar: p.sono_acordar || "06:00", lembrete_desacelerar: p.lembrete_desacelerar || "1h",
      plano: { meta_treinos: null, meta_cardios: null, opcionais: { capilar: true, skincare: false, sono: true, peso_alvo: false, peso_alvo_kg: "" } }
    };
    tinhaSugestaoCabelo = !!(p.cabelo && Object.keys(p.cabelo).length) && !p.onboarding_concluido;
    const b = db();
    if (b){
      const uid = RL.estado.usuario.id;
      const [pesos, prods, pss, plano] = await Promise.all([
        b.from("ritual_pesos").select("*").eq("user_id", uid).order("data", { ascending: false }).limit(1),
        b.from("ritual_produtos").select("*").eq("user_id", uid).eq("area", "cabelo").order("ordem"),
        b.from("ritual_skincare_passos").select("*").eq("user_id", uid).order("ordem"),
        b.from("ritual_plano").select("*").eq("user_id", uid).eq("ano", ANO_PLANO).maybeSingle()
      ]);
      if (pesos.data && pesos.data[0]) r.peso = String(pesos.data[0].peso_kg).replace(".", ",");
      produtos = prods.data || [];
      passosSkin = pss.data || [];
      if (plano.data){
        r.plano.meta_treinos = plano.data.meta_treinos; r.plano.meta_cardios = plano.data.meta_cardios;
        r.plano.opcionais = Object.assign(r.plano.opcionais, plano.data.metas_opcionais || {});
      }
    }
    tinhaSugestaoSkin = passosSkin.length > 0 && !(RL.estado.perfil && RL.estado.perfil.onboarding_concluido);
  }

  /* ---------------- pedaços de tela ---------------- */
  const pegar = (caminho) => caminho.split(".").reduce((o, k) => (o == null ? o : o[k]), r);
  function definir(caminho, valor){
    const ks = caminho.split("."); let o = r;
    ks.slice(0, -1).forEach(k => { if (o[k] == null) o[k] = {}; o = o[k]; });
    o[ks[ks.length - 1]] = valor;
  }
  const chipsUm = (caminho, lista) => `<div class="chips">${lista.map(([v, n]) => `<button type="button" class="chip ${pegar(caminho) === v ? "on" : ""}" data-um="${caminho}" data-v="${esc(v)}">${n}</button>`).join("")}</div>`;
  const chipsVarios = (caminho, lista) => `<div class="chips">${lista.map(n => `<button type="button" class="chip ${(pegar(caminho) || []).includes(n) ? "on" : ""}" data-varios="${caminho}" data-v="${esc(n)}">${n}</button>`).join("")}</div>`;
  const opcao = (caminho, v, titulo, sub) => `<button type="button" class="op ${pegar(caminho) === v ? "on" : ""}" data-um="${caminho}" data-v="${esc(String(v))}"><span class="rd"></span><span><b>${titulo}</b>${sub ? `<span class="s">${sub}</span>` : ""}</span></button>`;
  const campo = (rotulo, caminho, tipo, extra) => `<label class="campo"><span>${rotulo}</span><span class="inp-com-un"><input type="${tipo || "text"}" data-campo="${caminho}" value="${esc(pegar(caminho) == null ? "" : pegar(caminho))}" ${extra || ""}>${extra && /data-un="([^"]+)"/.test(extra) ? `<small>${extra.match(/data-un="([^"]+)"/)[1]}</small>` : ""}</span></label>`;
  const sug = (txt) => `<p class="sug">${txt}</p>`;
  const sugestaoAno = (tipo) => Math.round(r.semana_treino.filter(d => d.includes(tipo)).length * 48 / 10) * 10;

  function tela(){
    switch (passo){
      case 0: return `<div class="pa-bv"><span class="logo-anel parado"></span><h2>Vamos montar o seu ${esc(RL.APP.nome || "RotinaLab")}</h2><p>Umas perguntas rápidas, uma por tela. Pode pular qualquer uma e completar depois.</p></div>`;
      case 1: return `<h2>Como você quer ser chamada?</h2><p class="ajuda">Aparece no "Bom dia" e no relatório em PDF.</p>
        ${campo("Nome completo (pro relatório)", "nome_completo", "text", 'autocomplete="name"')}
        ${campo("Como quer ser chamada", "como_chamar", "text", 'placeholder="ex.: Edi"')}`;
      case 2: return `<h2>Seu corpo hoje</h2><p class="ajuda">Esses números são o seu ponto de partida. Nada de avaliação antiga entra como atual.</p>
        <div class="duas">${campo("Idade", "idade", "number", 'inputmode="numeric" min="10" max="99" data-un="anos"')}${campo("Altura", "altura_m", "text", 'inputmode="decimal" placeholder="1,64" data-un="m"')}</div>
        <div class="duas">${campo("Peso de hoje", "peso", "text", 'inputmode="decimal" placeholder="58,2" data-un="kg"')}
          <label class="campo"><span>Sexo</span><select data-campo="sexo">${["Feminino", "Masculino"].map(s => `<option ${r.sexo === s ? "selected" : ""}>${s}</option>`).join("")}</select></label></div>
        <p class="ajuda">Medidas completas (circunferências e dobras) você cadastra em Mais → Corpo quando fizer a próxima avaliação.</p>`;
      case 3: return `<h2>Qual é o objetivo agora?</h2>
        ${opcao("objetivo", "secar", "Secar", "perder gordura mantendo a massa magra")}${opcao("objetivo", "manter", "Manter", "")}${opcao("objetivo", "ganhar", "Ganhar massa", "")}
        <p class="sec">Onde você treina</p>${chipsVarios("onde_treina", ["Casa", "Academia", "Ar livre"])}
        <p class="sec">Nível de atividade</p>${chipsUm("nivel_atividade", [["leve", "Leve"], ["moderado", "Moderado"], ["alto", "Alto"]])}`;
      case 4: return `<h2>Sua semana de treino</h2><p class="ajuda">Toque no dia pra trocar: treino + cardio → só treino → só cardio → folga.</p>
        <div class="dias">${r.semana_treino.map((d, i) => `<button type="button" class="dia" data-dia="${i}"><b>${DIAS[i]}</b>${NOME_DIA[d]}</button>`).join("")}</div>
        <p class="sec">Você já tem treino montado?</p>
        ${opcao("tem_treino", "true", "Sim, já tenho", "você me manda e eu cadastro igualzinho")}${opcao("tem_treino", "false", "Ainda não", "fica em branco por enquanto")}`;
      case 5: return `<h2>E a dieta?</h2><p class="ajuda">Se você já tem, o app só organiza e acompanha. Não muda nada do que você segue.</p>
        ${opcao("tem_dieta", "true", "Já tenho um padrão", "você me manda e eu cadastro; a meta é calculada pelo seu cadastro")}${opcao("tem_dieta", "false", "Ainda não tenho", "fica em branco por enquanto")}
        <p class="sec">Fase de agora</p>${chipsUm("fase_dieta", [["secar", "Secar"], ["estabilizar", "Estabilizar"], ["ganhar", "Ganhar massa"]])}`;
      case 6: return `<h2>Seu cabelo</h2>${tinhaSugestaoCabelo ? sug("Preenchi com o que você me contou. Confere e ajusta.") : ""}
        <p class="sec">Tipo e fio</p>${chipsUm("cabelo.tipo", [["Liso", "Liso"], ["Ondulado", "Ondulado"], ["Cacheado", "Cacheado"], ["Crespo", "Crespo"]])}
        <div style="height:8px"></div>${chipsUm("cabelo.fio", [["Fino", "Fino"], ["Médio", "Médio"], ["Grosso", "Grosso"]])}
        <p class="sec">O que você percebe</p>${chipsVarios("cabelo.percebe", ["Frizz", "Volume", "Pontas secas", "Pontas espigadas", "Arma fácil", "Quebra", "Oleoso rápido", "Pesado/sem brilho"])}
        <p class="sec">Química</p>${chipsUm("cabelo.quimica", [["Nenhuma", "Nenhuma"], ["Resto de progressiva", "Resto de progressiva"], ["Coloração", "Coloração"], ["Descoloração", "Descoloração"]])}
        <p class="sec">Lavagem e secagem</p>${chipsVarios("cabelo.lavagem", ["Todo dia", "Dia sim, dia não", "2 a 3 vezes por semana", "Secagem natural", "Secador", "Chapinha"])}`;
      case 7: return `<h2>Seus produtos de cabelo</h2>${tinhaSugestaoCabelo && produtos.length ? sug("Da sua lista. Cada um com a função dele no cronograma.") : ""}
        <div class="lista">${produtos.length ? produtos.map(p => `<div class="li"><span class="txt">${esc(p.nome)}<span class="s">${esc([p.funcao, p.observacao].filter(Boolean).join(" · "))}</span></span><button type="button" class="x" data-rm-prod="${p.id}" aria-label="Remover">✕</button></div>`).join("") : `<p class="vazio">Nenhum produto ainda.</p>`}</div>
        <div class="add-linha"><input type="text" id="paProdNome" placeholder="Nome do produto"><select id="paProdFuncao">${FUNCOES_CABELO.map(f => `<option>${f}</option>`).join("")}</select></div>
        <button type="button" class="btn cont" data-add-prod>+ adicionar produto</button>
        <p class="sec">Não gosto de</p>${chipsVarios("cabelo.nao_gosta", ["Efeito duro de gel", "Máscara que pesa", "Cheiro forte", "Óleo na raiz"])}`;
      case 8: {
        const lista = (per) => {
          const ps = passosSkin.filter(p => p.periodo === per).sort((a, b) => a.ordem - b.ordem);
          return `<div class="lista">${ps.length ? ps.map((p, i) => `<div class="li"><span class="n">${i + 1}</span><span class="txt">${esc(p.nome)}${p.detalhe ? `<span class="s">${esc(p.detalhe)}</span>` : ""}</span>
            <button type="button" class="x" data-mover="${p.id}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button type="button" class="x" data-mover="${p.id}" data-d="1" ${i === ps.length - 1 ? "disabled" : ""} aria-label="Descer">↓</button><button type="button" class="x" data-rm-passo="${p.id}" aria-label="Remover">✕</button></div>`).join("") : `<p class="vazio">Nenhum passo ainda.</p>`}</div>
            <div class="add-linha"><input type="text" id="paPasso_${per}" placeholder="Novo passo (ex.: protetor solar)"><button type="button" class="btn cont mini" data-add-passo="${per}">+</button></div>`;
        };
        return `<h2>Skincare</h2>${tinhaSugestaoSkin ? sug("Sua rotina, na ordem. Use ↑ ↓ pra reordenar.") : ""}<p class="sec">Manhã</p>${lista("manha")}<p class="sec">Noite</p>${lista("noite")}`;
      }
      case 9: return `<h2>Seu sono</h2><p class="ajuda">O app usa pra montar a rotina da noite e o lembrete pra desacelerar.</p>
        <div class="duas">${campo("Quero dormir às", "sono_dormir", "time")}${campo("Quero acordar às", "sono_acordar", "time")}</div>
        <p class="sec">Lembrete pra desacelerar</p>${chipsUm("lembrete_desacelerar", [["30min", "30 min antes"], ["1h", "1 h antes"], ["nenhum", "Sem lembrete"]])}`;
      case 10: {
        const st = sugestaoAno("treino"), sc = sugestaoAno("cardio");
        if (r.plano.meta_treinos == null) r.plano.meta_treinos = st;
        if (r.plano.meta_cardios == null) r.plano.meta_cardios = sc;
        const meta = (nome, caminho, s) => `<div class="meta"><span class="txt"><b>${nome}</b><span class="s">sugestão: ${s}</span></span><span class="num"><button type="button" data-passo-num="${caminho}" data-d="-10" aria-label="Menos">−</button><b>${pegar(caminho)}</b><button type="button" data-passo-num="${caminho}" data-d="10" aria-label="Mais">+</button></span></div>`;
        const tg = (nome, caminho) => `<button type="button" class="meta" data-tg="${caminho}"><span class="txt"><b>${nome}</b></span><span class="tg ${pegar(caminho) ? "on" : ""}"></span></button>`;
        return `<h2>Seu Plano ${ANO_PLANO}</h2><p class="ajuda">Sugestão pela sua semana. Você decide o número e muda quando quiser.</p>
          ${meta("Treinos no ano", "plano.meta_treinos", st)}${meta("Cardios no ano", "plano.meta_cardios", sc)}
          <p class="sec">Metas opcionais</p>
          ${tg("Dias de cronograma capilar", "plano.opcionais.capilar")}${tg("Dias de skincare completo", "plano.opcionais.skincare")}${tg("Dias dormindo no horário", "plano.opcionais.sono")}${tg("Peso alvo", "plano.opcionais.peso_alvo")}
          ${r.plano.opcionais.peso_alvo ? campo("Peso alvo", "plano.opcionais.peso_alvo_kg", "text", 'inputmode="decimal" placeholder="56" data-un="kg"') : ""}`;
      }
      case 11: {
        const nT = r.semana_treino.filter(d => d.includes("treino")).length, nC = r.semana_treino.filter(d => d.includes("cardio")).length;
        const semana = `${nT} ${nT === 1 ? "treino" : "treinos"} e ${nC} ${nC === 1 ? "cardio" : "cardios"} por semana`;
        const linha = (t, s) => `<div class="li"><span class="txt"><b>${t}</b><span class="s">${s || "—"}</span></span></div>`;
        const ns = (per) => passosSkin.filter(p => p.periodo === per).length;
        return `<h2>Tudo pronto</h2><p class="ajuda">Pode mudar qualquer coisa depois em Mais → Revisar o primeiro acesso.</p>
          <div class="lista">
            ${linha("Objetivo", [{ secar: "secar", manter: "manter", ganhar: "ganhar massa" }[r.objetivo], (r.onde_treina || []).join(", ").toLowerCase()].filter(Boolean).join(" · "))}
            ${linha("Semana", semana)}
            ${linha("Cabelo", [r.cabelo.tipo, r.cabelo.fio, produtos.length ? produtos.length + " produtos" : ""].filter(Boolean).join(" · ").toLowerCase())}
            ${linha("Skincare", `manhã: ${ns("manha")} passos · noite: ${ns("noite") || "falta montar"}${ns("noite") ? " passos" : ""}`)}
            ${linha("Sono", `${r.sono_dormir} – ${r.sono_acordar}`)}
            ${linha("Plano " + ANO_PLANO, `${r.plano.meta_treinos} treinos · ${r.plano.meta_cardios} cardios`)}
          </div>
          <p class="ajuda" style="margin-top:12px">Treino e dieta: você me manda e eu cadastro. O Atalho do iPhone (passos e sono) fica pra etapa das integrações.</p>`;
      }
    }
    return "";
  }

  function render(){
    const topo = passo === 0 ? "" : `<div class="pa-topo"><button type="button" class="pa-voltar" data-nav="voltar" aria-label="Voltar">‹</button><span class="pa-prog"><i style="width:${Math.round(passo / TOTAL * 100)}%"></i></span>${passo < TOTAL ? `<button type="button" class="pa-pular" data-nav="pular">Pular</button>` : "<span></span>"}</div>`;
    const rotulo = passo > 0 && passo < TOTAL ? `<p class="passo">${passo} de ${TOTAL - 1}</p>` : "";
    const botao = passo === 0 ? "Começar" : passo === 10 ? "Salvar plano" : passo === TOTAL ? "Abrir o Hoje" : "Continuar";
    el.innerHTML = `${topo}<div class="pa-corpo">${rotulo}${tela()}</div>
      <div class="pa-rodape"><button type="button" class="btn" data-nav="continuar">${botao}</button>${passo === 0 ? `<button type="button" class="pa-depois" data-nav="depois">Fazer depois</button>` : ""}</div>`;
    el.scrollTop = 0; window.scrollTo(0, 0);
  }

  /* ---------------- salvar cada tela ---------------- */
  const num = (v) => { const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? null : n; };
  async function salvarTela(){
    const p = passo;
    if (!db()) return true; // prévia local
    if (p === 1) return RL.salvarPerfil({ nome_completo: r.nome_completo.trim() || null, como_chamar: r.como_chamar.trim() || null });
    if (p === 2){
      const ok = await RL.salvarPerfil({ idade: parseInt(r.idade, 10) || null, altura_m: num(r.altura_m), sexo: r.sexo });
      const peso = num(r.peso);
      if (ok && peso){
        const b = db(), hoje = RL.diaISO(), uid = RL.estado.usuario.id;
        const { data } = await b.from("ritual_pesos").select("id").eq("user_id", uid).eq("data", hoje).limit(1);
        if (data && data[0]) await b.from("ritual_pesos").update({ peso_kg: peso }).eq("id", data[0].id);
        else await b.from("ritual_pesos").insert({ data: hoje, peso_kg: peso });
      }
      return ok;
    }
    if (p === 3) return RL.salvarPerfil({ objetivo: r.objetivo || null, onde_treina: r.onde_treina, nivel_atividade: r.nivel_atividade || null });
    if (p === 4) return RL.salvarPerfil({ semana_treino: r.semana_treino, tem_treino: r.tem_treino === "" ? null : r.tem_treino === "true" });
    if (p === 5) return RL.salvarPerfil({ tem_dieta: r.tem_dieta === "" ? null : r.tem_dieta === "true", fase_dieta: r.fase_dieta || null });
    if (p === 6 || p === 7) return RL.salvarPerfil({ cabelo: r.cabelo });
    if (p === 9) return RL.salvarPerfil({ sono_dormir: r.sono_dormir || null, sono_acordar: r.sono_acordar || null, lembrete_desacelerar: r.lembrete_desacelerar });
    if (p === 10){
      const op = Object.assign({}, r.plano.opcionais, { peso_alvo_kg: num(r.plano.opcionais.peso_alvo_kg) });
      const { error } = await db().from("ritual_plano").upsert({ user_id: RL.estado.usuario.id, ano: ANO_PLANO, meta_treinos: r.plano.meta_treinos, meta_cardios: r.plano.meta_cardios, metas_opcionais: op }, { onConflict: "user_id,ano" });
      if (error){ console.error(error); RL.avisar("Não deu pra salvar o plano agora."); return false; }
      return true;
    }
    return true;
  }

  // Rotina padrão (só na primeira vez, quando ainda não existe nenhum item)
  async function criarRotinaPadrao(){
    const b = db(); if (!b) return;
    const uid = RL.estado.usuario.id;
    const { count } = await b.from("ritual_rotina_itens").select("id", { count: "exact", head: true }).eq("user_id", uid);
    if (count) return;
    const diasCom = (t) => r.semana_treino.map((d, i) => d.includes(t) ? i : -1).filter(i => i >= 0);
    const itens = [
      { nome: "Treino do dia", periodo: "manha", tipo: "treino", dias: diasCom("treino"), ordem: 1 },
      { nome: "Cardio", periodo: "manha", tipo: "cardio", dias: diasCom("cardio"), ordem: 2 },
      { nome: "Banho + cuidado do cabelo", periodo: "manha", tipo: "banho", ordem: 3 },
      { nome: "Skincare da manhã", periodo: "manha", tipo: "skincare_manha", ordem: 4 },
      { nome: "Refeições", periodo: "dia", tipo: "refeicoes", ordem: 1 },
      { nome: "Skincare da noite", periodo: "noite", tipo: "skincare_noite", ordem: 1 },
      { nome: `Dormir às ${r.sono_dormir || "23:00"}`, periodo: "noite", tipo: "sono", horario: r.sono_dormir || null, ordem: 2 }
    ].filter(it => !it.dias || it.dias.length);
    const { error } = await b.from("ritual_rotina_itens").insert(itens);
    if (error) console.error(error);
  }

  /* ---------------- produtos e passos (salvam na hora) ---------------- */
  async function addProduto(){
    const nome = document.getElementById("paProdNome").value.trim();
    if (!nome) return;
    const funcao = document.getElementById("paProdFuncao").value;
    const novo = { area: "cabelo", nome, funcao, ordem: produtos.length + 1 };
    if (db()){
      const { data, error } = await db().from("ritual_produtos").insert(novo).select().single();
      if (error){ RL.avisar("Não deu pra salvar o produto."); return; }
      produtos.push(data);
    } else produtos.push(Object.assign({ id: "p" + Date.now() }, novo));
    render();
  }
  async function rmProduto(id){
    if (!confirm("Remover esse produto?")) return;
    if (db()) await db().from("ritual_produtos").delete().eq("id", id);
    produtos = produtos.filter(p => p.id !== id);
    render();
  }
  async function addPasso(per){
    const campoNovo = document.getElementById("paPasso_" + per);
    const nome = campoNovo.value.trim();
    if (!nome) return;
    const ordem = passosSkin.filter(p => p.periodo === per).length + 1;
    const novo = { periodo: per, nome, ordem };
    if (db()){
      const { data, error } = await db().from("ritual_skincare_passos").insert(novo).select().single();
      if (error){ RL.avisar("Não deu pra salvar o passo."); return; }
      passosSkin.push(data);
    } else passosSkin.push(Object.assign({ id: "s" + Date.now() }, novo));
    render();
  }
  async function rmPasso(id){
    if (!confirm("Remover esse passo?")) return;
    if (db()) await db().from("ritual_skincare_passos").delete().eq("id", id);
    passosSkin = passosSkin.filter(p => p.id !== id);
    render();
  }
  async function moverPasso(id, d){
    const alvo = passosSkin.find(p => p.id === id);
    const ps = passosSkin.filter(p => p.periodo === alvo.periodo).sort((a, b) => a.ordem - b.ordem);
    const i = ps.indexOf(alvo), j = i + d;
    if (j < 0 || j >= ps.length) return;
    [ps[i], ps[j]] = [ps[j], ps[i]];
    ps.forEach((p, k) => { p.ordem = k + 1; });
    render();
    if (db()) await Promise.all(ps.map(p => db().from("ritual_skincare_passos").update({ ordem: p.ordem }).eq("id", p.id)));
  }

  /* ---------------- toques ---------------- */
  async function aoClicar(e){
    const b = e.target.closest("button");
    if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.nav === "depois"){ sessionStorage.setItem("rl-primeiro-acesso-depois", "1"); aoTerminar(); return; }
    if (d.nav === "voltar"){ if (passo > 0){ passo--; render(); } return; }
    if (d.nav === "pular"){ passo = Math.min(TOTAL, passo + 1); render(); return; }
    if (d.nav === "continuar"){
      if (passo === TOTAL){
        b.disabled = true; b.textContent = "Preparando...";
        if (db()){ await RL.salvarPerfil({ onboarding_concluido: true }); await criarRotinaPadrao(); }
        sessionStorage.removeItem("rl-primeiro-acesso-depois");
        aoTerminar(); return;
      }
      b.disabled = true;
      const ok = await salvarTela();
      b.disabled = false;
      if (ok !== false){ passo++; render(); }
      return;
    }
    if (d.um){ definir(d.um, pegar(d.um) === d.v ? "" : d.v); render(); return; }
    if (d.varios){
      const atual = (pegar(d.varios) || []).slice();
      const i = atual.indexOf(d.v);
      if (i >= 0) atual.splice(i, 1); else atual.push(d.v);
      definir(d.varios, atual); render(); return;
    }
    if (d.dia != null){
      const i = Number(d.dia);
      r.semana_treino[i] = CICLO_DIA[(CICLO_DIA.indexOf(r.semana_treino[i]) + 1) % CICLO_DIA.length];
      r.plano.meta_treinos = null; r.plano.meta_cardios = null; // recalcula a sugestão do plano
      render(); return;
    }
    if (d.passoNum){ definir(d.passoNum, Math.max(0, (Number(pegar(d.passoNum)) || 0) + Number(d.d))); render(); return; }
    if (d.tg){ definir(d.tg, !pegar(d.tg)); render(); return; }
    if (d.addProd != null){ addProduto(); return; }
    if (d.rmProd){ rmProduto(d.rmProd); return; }
    if (d.addPasso){ addPasso(d.addPasso); return; }
    if (d.rmPasso){ rmPasso(d.rmPasso); return; }
    if (d.mover){ moverPasso(d.mover, Number(d.d)); return; }
  }
  function aoDigitar(e){
    const c = e.target.dataset && e.target.dataset.campo;
    if (c) definir(c, e.target.value);
  }

  window.RL_PrimeiroAcesso = {
    async abrir(container, fim){
      el = container; aoTerminar = fim; passo = 0;
      el.innerHTML = `<div class="pa-corpo"><p class="ajuda">Carregando…</p></div>`;
      el.onclick = aoClicar;
      el.oninput = aoDigitar;
      el.onchange = aoDigitar;
      await carregar();
      render();
    }
  };
})();
