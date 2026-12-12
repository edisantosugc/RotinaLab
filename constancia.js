/* =========================================================================
   RotinaLab — Constância: um calendário só pra tudo (treino, cardio, água,
   dieta, cabelo, skincare, rotina e sono). Toca no dia: vê e anota o que fez,
   mesmo dias que já passaram. No fim do mês: confere os buracos e fecha o mês
   (fechado = trava; dá pra reabrir).
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"], DC = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const FILTROS = [["tudo", "Tudo"], ["treino", "Treino"], ["cardio", "Cardio"], ["agua", "Água"], ["dieta", "Dieta"], ["cabelo", "Cabelo"], ["skincare", "Skincare"], ["rotina", "Rotina"], ["sono", "Sono"]];
  const NOMES = { treino: "Treino", cardio: "Cardio", agua: "Água", dieta: "Dieta", cabelo: "Cabelo", skin_manha: "Skincare da manhã", skin_noite: "Skincare da noite", rotina: "Rotina", sono: "Sono" };
  const CABELO = [["hidratacao", "Hidratação"], ["nutricao", "Nutrição"], ["umectacao", "Umectação"], ["leve", "Leve"], ["reconstrucao", "Reconstrução"], ["comum", "Lavagem comum"], ["nao_lavei", "Não lavei"]];

  let el = null, vez = 0, tela = null, diaAberto = null, form = null;
  const st = { mes: null, filtro: "tudo", d: null };
  const db = () => (RL.estado.usuario ? RL.db : null), uid = () => RL.estado.usuario.id, perfil = () => RL.estado.perfil || {};
  const hoje = () => RL.diaISO();
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const difDias = (a, b) => Math.round((lerData(b) - lerData(a)) / 864e5);
  const mesISO = (d) => RL.diaISO(new Date(d.getFullYear(), d.getMonth(), 1));
  const fimMes = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const curta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const mil = (n) => Math.round(n).toLocaleString("pt-BR");
  const falhou = (e) => { console.error(e); RL.avisar("Não deu pra salvar. Confere a internet."); return false; };
  const porData = (l) => { const m = {}; (l || []).forEach(x => { (m[x.data] = m[x.data] || []).push(x); }); return m; };

  /* ---------------- carregar o mês ---------------- */
  async function carregar(){
    const ini = st.mes, a = RL.diaISO(ini), z = RL.diaISO(fimMes(ini)), b = db();
    if (!b){ st.d = exemplo(a, z); return true; }
    const q = (t, c) => b.from(t).select(c).eq("user_id", uid()), r = (x) => x.gte("data", a).lte("data", z);
    const res = await Promise.all([
      q("ritual_programas", "id, inicio, fim, cronograma").lte("inicio", z).gte("fim", a),
      r(q("ritual_treino_sessoes", "id, data, treino_nome, duracao_seg")),
      r(q("ritual_cardios", "id, data, modalidade, modelo, duracao_min")),
      q("ritual_rotina_itens", "id, nome, tipo, dias, ativo, ordem, periodo"),
      r(q("ritual_rotina_marcas", "id, item_id, data")),
      r(q("ritual_agua", "data, ml, copos, extras")),
      q("ritual_dieta_refeicoes", "id, nome, fase, opcional, ordem"),
      r(q("ritual_dieta_registros", "id, data, refeicao_id, tipo, kcal")),
      r(q("ritual_cabelo_registros", "id, data, tipo")),
      q("ritual_skincare_passos", "id, periodo, nome"),
      r(q("ritual_skincare_marcas", "passo_id, data")),
      r(q("ritual_noites", "data, nota, dormi")),
      q("ritual_meses", "id, mes, resumo, created_at")
    ]);
    const erro = res.find(x => x.error); if (erro){ console.error(erro.error); st.erro = /ritual_meses|ml|extras/.test(erro.error.message || "") ? "sql" : "rede"; return false; }
    const [pg, ss, cs, it, mk, ag, rf, rg, cb, ps, sk, nt, ms] = res.map(x => x.data || []);
    let kcal = null; try { if (window.RL_Dieta) kcal = await window.RL_Dieta.metaKcal(); } catch (e) { console.error(e); }
    st.d = { pg, ss: porData(ss), cs: porData(cs), it, mk: porData(mk), ag: porData(ag), rf, rg: porData(rg), cb: porData(cb), ps, sk: porData(sk), nt: porData(nt), ms, kcal };
    st.erro = null; return true;
  }
  // prévia local (sem login): um mês de mentirinha, nada é salvo
  function exemplo(a, z){
    const d = { pg: [], ss: {}, cs: {}, it: [{ id: "i1", nome: "Creatina + vitaminas", tipo: "livre", dias: [0, 1, 2, 3, 4, 5, 6], ativo: true, ordem: 1 }, { id: "i2", nome: "Cardio", tipo: "cardio", dias: [0, 1, 2, 3, 4, 5, 6], ativo: true }], mk: {}, ag: {}, rf: [{ id: "r1", nome: "Café da manhã", fase: "secar", ordem: 1 }, { id: "r2", nome: "Almoço", fase: "secar", ordem: 2 }, { id: "r3", nome: "Lanche", fase: "secar", ordem: 3 }, { id: "r4", nome: "Janta", fase: "secar", ordem: 4 }], rg: {}, cb: {}, ps: [{ id: "p1", periodo: "manha", nome: "Protetor" }, { id: "p2", periodo: "noite", nome: "CeraVe" }], sk: {}, nt: {}, ms: [], kcal: 1600 };
    for (let i = 1; i <= 31; i++){
      const iso = `${a.slice(0, 8)}${String(i).padStart(2, "0")}`; if (iso > z || iso >= hoje()) break;
      if (i % 3) d.cs[iso] = [{ id: "c" + i, data: iso, modalidade: "bike", duracao_min: 30 }];
      d.ag[iso] = [{ data: iso, ml: i % 4 ? 3000 : 1780 }];
      d.rg[iso] = (i % 5 ? d.rf : d.rf.slice(0, 3)).map(r => ({ id: "g" + i + r.id, data: iso, refeicao_id: r.id, tipo: "plano", kcal: 380 }));
      d.sk[iso] = [{ passo_id: "p1", data: iso }].concat(i % 2 ? [{ passo_id: "p2", data: iso }] : []);
      if (i % 2) d.mk[iso] = [{ id: "m" + i, item_id: "i1", data: iso }];
      if (i % 3 !== 1) d.nt[iso] = [{ data: iso, nota: 4, dormi: "22:30" }];
    }
    RL.estado.perfil = Object.assign({ semana_treino: ["cardio", "cardio", "treino_cardio", "treino", "treino_cardio", "treino", "cardio"], cabelo_inicio: a, cabelo_intervalo: 2, fase_dieta: "secar" }, RL.estado.perfil || {});
    return d;
  }

  /* ---------------- o que era esperado e o que foi feito num dia ---------------- */
  const inicioApp = () => { const c = perfil().created_at; return c ? RL.diaISO(new Date(c)) : null; };
  const fechado = (iso) => (st.d.ms || []).find(m => m.mes === iso.slice(0, 8) + "01") || null;
  const marcou = (iso, tipo) => { const ids = st.d.it.filter(i => i.tipo === tipo).map(i => i.id); return (st.d.mk[iso] || []).some(m => ids.includes(m.item_id)); };
  function treinoDe(iso){
    const p = st.d.pg.find(x => x.inicio <= iso && iso <= x.fim); if (!p) return null;
    const sem = (p.cronograma && p.cronograma.semanas) || [], w = sem[Math.floor(difDias(p.inicio, iso) / 7)];
    return (w && w[String(lerData(iso).getDay())]) || null;
  }
  // cada linha: { area, nome, esp (era esperado), feito, det }
  function avaliar(iso){
    const d = st.d, p = perfil(), dow = lerData(iso).getDay(), l = [];
    // treino: só nos dias da ficha (mas um treino a mais também aparece)
    const cod = treinoDe(iso), tr = d.ss[iso] || [];
    if (cod || tr.length || marcou(iso, "treino")) l.push({ area: "treino", nome: "Treino", esp: !!cod, feito: tr.length > 0 || marcou(iso, "treino"), det: tr.length ? tr.map(x => x.treino_nome).join(", ") : cod ? "dia de treino na ficha" : "" });
    const sem = (p.semana_treino || [])[dow], cd = d.cs[iso] || [], espC = sem === "cardio" || sem === "treino_cardio";
    if (espC || cd.length || marcou(iso, "cardio")) l.push({ area: "cardio", nome: "Cardio", esp: espC, feito: cd.length > 0 || marcou(iso, "cardio"), det: cd.map(x => `${x.modelo || x.modalidade}${x.duracao_min ? " · " + x.duracao_min + " min" : ""}`).join(", ") });
    const ml = window.RL_Agua.mlDe((d.ag[iso] || [])[0]), mA = window.RL_Agua.meta();
    l.push({ area: "agua", nome: "Água", esp: true, feito: ml >= mA, det: `${mil(ml)} de ${mil(mA)} ml`, ml, extras: ((d.ag[iso] || [])[0] || {}).extras || [] });
    // dieta: todas as refeições do plano + dentro das calorias (com a margem de 10% que o app já usa)
    const refs = d.rf.filter(r => r.fase === (p.fase_dieta || "secar") && !r.opcional), rg = d.rg[iso] || [];
    if (refs.length){
      const feitas = refs.filter(r => rg.some(g => g.refeicao_id === r.id && g.tipo !== "pulei")).length, kcal = rg.reduce((s, g) => s + Number(g.kcal || 0), 0), dentro = !d.kcal || kcal <= d.kcal * 1.1;
      l.push({ area: "dieta", nome: "Dieta", esp: true, feito: feitas === refs.length && dentro, det: `${feitas} de ${refs.length} refeições${kcal ? ` · ${mil(kcal)} kcal` : ""}${!dentro ? " · passou da meta" : ""}`, faltam: refs.length - feitas });
    }
    // cabelo: dia principal do cronograma
    const ci = p.cabelo_inicio, iv = Math.max(1, Number(p.cabelo_intervalo) || 2), cb = (d.cb[iso] || [])[0];
    const espCab = !!ci && ((difDias(ci, iso) % iv) + iv) % iv === 0 && iso >= ci;
    if (espCab || cb) l.push({ area: "cabelo", nome: "Cabelo", esp: espCab, feito: !!cb && cb.tipo !== "nao_lavei", det: cb ? (CABELO.find(c => c[0] === cb.tipo) || [, cb.tipo])[1] : "dia de tratamento", reg: cb || null });
    [["manha", "skin_manha", "skincare_manha"], ["noite", "skin_noite", "skincare_noite"]].forEach(([per, area, tipo]) => {
      const ps = d.ps.filter(x => x.periodo === per); if (!ps.length) return;
      const mk = (d.sk[iso] || []).map(x => x.passo_id), n = ps.filter(x => mk.includes(x.id)).length;
      l.push({ area, nome: NOMES[area], esp: true, feito: n === ps.length || marcou(iso, tipo), det: n && n < ps.length ? `${n} de ${ps.length} passos` : "", ids: ps.map(x => x.id), tipo });
    });
    // itens dela da rotina (os que ela mesma criou)
    d.it.filter(i => i.tipo === "livre" && (i.ativo || (d.mk[iso] || []).some(m => m.item_id === i.id)) && ((i.dias || []).includes(dow) || (d.mk[iso] || []).some(m => m.item_id === i.id))).sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
      .forEach(i => { const m = (d.mk[iso] || []).find(x => x.item_id === i.id); l.push({ area: "rotina", nome: i.nome, esp: (i.dias || []).includes(dow) && i.ativo, feito: !!m, item: i.id, marca: m ? m.id : null }); });
    // sono: a noite que começa nesse dia (a de hoje ainda não aconteceu)
    const nt = (d.nt[iso] || [])[0], dormiu = !!(nt && (nt.nota || nt.dormi));
    if (iso < hoje() || dormiu) l.push({ area: "sono", nome: "Sono", esp: iso < hoje(), feito: dormiu, det: dormiu ? `${nt.dormi ? "dormiu " + nt.dormi : ""}${nt.nota ? " · nota " + nt.nota : ""}` : "" });
    return l;
  }
  const doFiltro = (l) => st.filtro === "tudo" ? l : l.filter(x => st.filtro === "skincare" ? x.area.startsWith("skin") : x.area === st.filtro);
  const conta = (iso) => { const l = doFiltro(avaliar(iso)).filter(x => x.esp); return { esp: l.length, feito: l.filter(x => x.feito).length }; };
  const contaDia = (iso) => { const i = inicioApp(); return iso <= hoje() && (!i || iso >= i); };

  /* ---------------- calendário ---------------- */
  function desenhar(){
    const raiz = el && el.querySelector(".cs"); if (!raiz) return;
    const ini = st.mes, fim = fimMes(ini), h = hoje(), m = fechado(RL.diaISO(ini));
    const topo = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button><div class="cab com-pil"><div><small>${MESES[ini.getMonth()]} de ${ini.getFullYear()}</small><h2>Constância</h2></div><span class="pil-nav"><button type="button" class="pil" data-mes="-1" aria-label="Mês anterior">‹</button><button type="button" class="pil" data-mes="1" aria-label="Próximo mês" ${mesISO(ini) >= mesISO(new Date()) ? "disabled" : ""}>›</button></span></div>`;
    if (!st.d){ raiz.innerHTML = topo + (st.erro === "sql" ? `<div class="c em-breve"><b>Falta um passo no banco</b>Rode o arquivo etapa12-constancia.sql no Supabase.</div>` : `<div class="c em-breve"><b>Não consegui abrir agora</b>Confere a internet e tenta de novo.</div>`); return; }
    const cel = [], tot = {};
    for (let i = 0; i < ini.getDay(); i++) cel.push(`<span class="d v"></span>`);
    for (let n = 1; n <= fim.getDate(); n++){
      const iso = RL.diaISO(new Date(ini.getFullYear(), ini.getMonth(), n));
      if (!contaDia(iso)){ cel.push(`<span class="d ${iso > h ? "fut" : ""}">${n}<span class="cs-anel sem"></span></span>`); continue; }
      avaliar(iso).filter(x => x.esp).forEach(x => { const k = x.area === "rotina" ? "rotina" : x.area; const t = tot[k] = tot[k] || { esp: 0, feito: 0 }; t.esp++; if (x.feito) t.feito++; });
      const c = conta(iso), p = c.esp ? Math.round(c.feito / c.esp * 100) : null;
      cel.push(`<button type="button" class="d ${iso === h ? "hj" : ""} ${iso === diaAberto ? "sel" : ""}" data-dia="${iso}" aria-label="${n}: ${c.esp ? `${c.feito} de ${c.esp} feitos` : "nada previsto"}">${n}<span class="cs-anel ${p == null ? "sem" : ""}" style="--p:${p || 0}"></span></button>`);
    }
    const linhas = [["treino"], ["cardio"], ["agua"], ["dieta"], ["cabelo"], ["skin_manha"], ["skin_noite"], ["rotina", "Itens da rotina"], ["sono"]]
      .filter(([k]) => tot[k] && (st.filtro === "tudo" || (st.filtro === "skincare" ? k.startsWith("skin") : k === st.filtro)))
      .map(([k, n]) => { const t = tot[k], p = Math.round(t.feito / t.esp * 100); return `<div class="cs-area"><span class="txt">${n || NOMES[k]}<span class="sub">${t.feito} de ${t.esp}${k === "rotina" ? " marcações" : " dias"}</span></span><div class="barra"><i style="width:${p}%"></i></div></div>`; }).join("");
    const podeFechar = !m && RL.diaISO(fim) <= h;
    const semTreino = !tot.treino && st.d.pg.length === 0 && (st.filtro === "tudo" || st.filtro === "treino");
    raiz.innerHTML = topo + `
      ${m ? `<div class="cs-fechado"><span><b>${cap(MESES[ini.getMonth()])} fechado ✓</b><br>em ${curta(RL.diaISO(new Date(m.created_at)))} · só pra ver</span><button type="button" class="pil" data-reabrir>Reabrir</button></div>` : ""}
      <div class="cs-filtros">${FILTROS.map(([k, n]) => `<button type="button" class="chip ${st.filtro === k ? "on" : ""}" data-filtro="${k}">${n}</button>`).join("")}</div>
      <div class="c"><div class="cal">${["D", "S", "T", "Q", "Q", "S", "S"].map(x => `<span class="h">${x}</span>`).join("")}${cel.join("")}</div>
        <div class="cs-leg"><span><i class="cs-anel" style="--p:100"></i>tudo feito</span><span><i class="cs-anel" style="--p:50"></i>parte</span><span><i class="cs-anel" style="--p:0"></i>nada anotado</span></div></div>
      ${linhas ? `<div class="c">${linhas}</div>` : ""}
      ${semTreino ? `<p class="nota">O treino entra aqui quando a ficha começar.</p>` : ""}
      ${podeFechar ? `<button type="button" class="btn" data-fechar-mes>Fechar ${MESES[ini.getMonth()]}</button>` : m ? "" : `<p class="nota">No último dia do mês aparece o botão pra fechar ${MESES[ini.getMonth()]}.</p>`}
      <p class="nota">Toque em qualquer dia pra ver ou anotar o que fez.</p>`;
  }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  async function recarregar(){ const minha = ++vez; const ok = await carregar(); if (minha !== vez) return false; if (!ok) st.d = null; desenhar(); if (diaAberto) pintarDia(); if (tela) pintarFechar(); return ok; }

  /* ---------------- o dia aberto (folha) ---------------- */
  function htmlDia(iso){
    const l = avaliar(iso), m = fechado(iso), d = lerData(iso), dif = difDias(iso, hoje()), A = window.RL_Agua;
    const quando = dif === 0 ? "hoje" : dif === 1 ? "ontem" : DIAS[d.getDay()];
    const tit = `${cap(DIAS[d.getDay()])}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
    const ck = (x) => `<span class="ck ${x.feito ? "ok" : ""}"></span>`;
    const sub = (x) => `<span class="sub ${x.esp && !x.feito ? "cs-esp" : ""}">${esc(x.det || (x.feito ? "feito" : x.esp ? "não anotado" : ""))}</span>`;
    const so = (x) => `<div class="cs-l">${ck(x)}<span class="txt">${esc(x.nome)}${sub(x)}</span></div>`;
    const grupo = (t, h) => h ? `<p class="cs-sec">${t}</p><div class="c">${h}</div>` : "";
    const ach = (a) => l.filter(x => x.area === a);
    let corpo = "";
    if (m){
      corpo = `<div class="cs-fechado"><span>Mês fechado: só pra ver. Pra mudar, reabra o mês no calendário.</span></div>` + `<div class="c">${l.map(so).join("")}</div>`;
    } else {
      const tr = ach("treino")[0], cd = ach("cardio")[0], ag = ach("agua")[0], di = ach("dieta")[0], cb = ach("cabelo")[0], so2 = ach("sono")[0];
      const ss = st.d.ss[iso] || [], cs = st.d.cs[iso] || [];
      // treino e cardio
      let tc = "";
      tc += `<div class="cs-l">${ck(tr || { feito: false })}<span class="txt">Treino${ss.length ? "" : tr ? sub(tr) : `<span class="sub">sem treino na ficha</span>`}</span>${ss.length ? "" : `<button type="button" class="pil" data-fiz-treino>+ Anotar</button>`}</div>`;
      tc += ss.map(x => `<div class="cs-l"><span class="txt"><span class="sub">${esc(x.treino_nome)}${x.duracao_seg ? " · " + Math.round(x.duracao_seg / 60) + " min" : ""}</span></span><button type="button" class="pil" data-apagar-treino="${x.id}">Apagar</button></div>`).join("");
      tc += `<div class="cs-l">${ck(cd || { feito: false })}<span class="txt">Cardio${cs.length ? "" : cd ? sub(cd) : `<span class="sub">não era dia de cardio</span>`}</span>${form === "cardio" ? "" : `<button type="button" class="pil" data-abre-form="cardio">+ Anotar</button>`}</div>`;
      if (form === "cardio") tc += `<div class="cs-form"><div class="chips">${[["bike", "Bike"], ["caminhada", "Caminhada"], ["outro", "Outro"]].map(([k, n]) => `<button type="button" class="chip ${st.fc.mod === k ? "on" : ""}" data-fc-mod="${k}">${n}</button>`).join("")}</div><div class="num"><button type="button" data-fc-min="-5" aria-label="Menos">−</button><b>${st.fc.min} min</b><button type="button" data-fc-min="5" aria-label="Mais">+</button><button type="button" class="pil" data-salvar-cardio style="margin-left:auto;background:var(--tinta);color:#fff">Salvar</button></div></div>`;
      tc += cs.map(x => `<div class="cs-l"><span class="txt"><span class="sub">${esc(x.modelo || x.modalidade)}${x.duracao_min ? " · " + x.duracao_min + " min" : ""}</span></span><button type="button" class="pil" data-apagar-cardio="${x.id}">Apagar</button></div>`).join("");
      corpo += grupo("Treino e cardio", tc);
      // água
      corpo += grupo("Água", `<div class="cs-l">${ck(ag)}<span class="txt">${A.mil(ag.ml)} de ${A.mil(A.meta())} ml<span class="sub">${A.falta(ag.ml, ag.extras)}</span></span>${ag.ml ? `<button type="button" class="pil" data-agua-zerar>Zerar</button>` : ""}</div>${A.botoes("agua-dia", ag.extras)}`);
      // dieta
      if (di) corpo += grupo("Dieta", `<div class="cs-l">${ck(di)}<span class="txt">${esc(di.det)}${st.d.kcal ? `<span class="sub">meta ${mil(st.d.kcal)} kcal</span>` : ""}</span><button type="button" class="pil" data-ir-dieta>Abrir</button></div>${di.faltam ? `<button type="button" class="btn cont mt8" data-todas>Todas as refeições feitas (como no plano)</button>` : ""}`);
      // cuidados
      let cu = "";
      if (cb){ cu += `<div class="cs-l">${ck(cb)}<span class="txt">Cabelo${sub(cb)}</span>${cb.reg ? `<button type="button" class="pil" data-desfazer-cabelo="${cb.reg.id}">Desfazer</button>` : form === "cabelo" ? "" : `<button type="button" class="pil" data-abre-form="cabelo">+ Anotar</button>`}</div>`; }
      else cu += `<div class="cs-l"><span class="ck"></span><span class="txt">Cabelo<span class="sub">dia livre</span></span>${form === "cabelo" ? "" : `<button type="button" class="pil" data-abre-form="cabelo">+ Anotar</button>`}</div>`;
      if (form === "cabelo") cu += `<div class="cs-form"><div class="chips">${CABELO.map(([k, n]) => `<button type="button" class="chip" data-cabelo="${k}">${n}</button>`).join("")}</div></div>`;
      cu += l.filter(x => x.area.startsWith("skin")).map(x => `<button type="button" class="cs-l" data-skin="${x.area}">${ck(x)}<span class="txt">${esc(x.nome)}${x.det ? sub(x) : ""}</span></button>`).join("");
      corpo += grupo("Cuidados", cu);
      // rotina
      corpo += grupo("Rotina", ach("rotina").map(x => `<button type="button" class="cs-l" data-item="${x.item}">${ck(x)}<span class="txt">${esc(x.nome)}</span></button>`).join(""));
      // sono
      if (so2) corpo += grupo("Sono", `<div class="cs-l">${ck(so2)}<span class="txt">Noite de ${curta(iso)}${sub(so2)}</span><button type="button" class="pil" data-sono>${so2.feito ? "Ver" : "+ Anotar"}</button></div>`);
    }
    return `<div class="cab com-pil"><div><small>${quando}</small><h3 style="margin:0">${tit}</h3></div><button type="button" class="pil" data-dia-fechar aria-label="Fechar">✕</button></div>${corpo}
      ${m ? "" : `<p class="nota">Dá pra anotar dia passado até fechar o mês.</p>`}`;
  }
  function pintarDia(){ const f = document.querySelector("#folhaVeu .folha"); if (f && diaAberto) f.innerHTML = `<div class="puxador"></div>` + htmlDia(diaAberto); }
  function abrirDia(iso){
    diaAberto = iso; form = null; st.fc = { mod: "bike", min: 30 };
    RL.abrirFolha(htmlDia(iso), (f) => f.addEventListener("click", cliqueDia));
    desenhar();
    // se a folha fechar tocando fora, tira o destaque do dia
    const v = document.getElementById("folhaVeu"); if (v) new MutationObserver((_, o) => { if (!document.body.contains(v)){ o.disconnect(); if (diaAberto === iso){ diaAberto = null; desenhar(); } } }).observe(document.body, { childList: true });
  }
  function fecharDia(){ diaAberto = null; form = null; RL.fecharFolha(); desenhar(); }

  /* ---------------- anotar num dia (qualquer dia até hoje) ---------------- */
  async function itemDo(tipo){ const i = st.d.it.find(x => x.tipo === tipo && x.ativo); return i ? i.id : null; }
  async function marcarTipo(tipo, iso, liga){
    const b = db(), id = await itemDo(tipo); if (!b || !id) return;
    if (liga) await b.from("ritual_rotina_marcas").upsert({ item_id: id, data: iso }, { onConflict: "item_id,data", ignoreDuplicates: true });
    else await b.from("ritual_rotina_marcas").delete().eq("item_id", id).eq("data", iso);
  }
  async function cliqueDia(e){
    const bt = e.target.closest("button"); if (!bt) return;
    const d = bt.dataset, iso = diaAberto, b = db();
    if (d.diaFechar != null) return fecharDia();
    if (d.abreForm){ form = form === d.abreForm ? null : d.abreForm; return pintarDia(); }
    if (d.fcMod){ st.fc.mod = d.fcMod; return pintarDia(); }
    if (d.fcMin){ st.fc.min = Math.max(5, Math.min(240, st.fc.min + Number(d.fcMin))); return pintarDia(); }
    if (d.irDieta != null){ fecharDia(); fecharTela(); RL.abrirAba("dieta"); if (window.RL_Dieta) window.RL_Dieta.irPara(iso); return; }
    if (d.sono != null){ fecharDia(); if (window.RL_Noite) window.RL_Noite.anotar(iso, () => recarregar()); return; }
    if (!b){ RL.avisar("Na prévia nada é salvo."); return; }
    bt.disabled = true;
    let r = { error: null };
    if (d.fizTreino != null){
      const cod = treinoDe(iso);
      r = await b.from("ritual_treino_sessoes").insert({ data: iso, treino_nome: cod ? `Treino ${cod}` : "Treino", duracao_seg: 0, detalhes: [] });
      if (!r.error) await marcarTipo("treino", iso, true);
    }
    if (d.apagarTreino){
      if (!confirm("Apagar este treino? Ele sai do calendário e do histórico de cargas.")){ bt.disabled = false; return; }
      r = await b.from("ritual_treino_sessoes").delete().eq("id", d.apagarTreino);
      if (!r.error && (st.d.ss[iso] || []).length === 1) await marcarTipo("treino", iso, false);
    }
    if (d.salvarCardio != null){
      r = await b.from("ritual_cardios").insert({ data: iso, modalidade: st.fc.mod, duracao_min: st.fc.min });
      if (!r.error){ form = null; await marcarTipo("cardio", iso, true); }
    }
    if (d.apagarCardio){
      if (!confirm("Apagar este cardio?")){ bt.disabled = false; return; }
      r = await b.from("ritual_cardios").delete().eq("id", d.apagarCardio);
      if (!r.error && (st.d.cs[iso] || []).length === 1) await marcarTipo("cardio", iso, false);
    }
    if (d.aguaDia === "novo"){
      const lin = (st.d.ag[iso] || [])[0] || {}, l = await window.RL_Agua.novoDoDia(lin.extras || [], iso);
      // a folha do dia fechou pra perguntar: abre de novo
      if (l && !(await window.RL_Agua.gravar(iso, window.RL_Agua.mlDe(lin), l))) return;
      await recarregar(); return abrirDia(iso);
    }
    if (d.aguaDia || d.aguaZerar != null){
      const lin = (st.d.ag[iso] || [])[0] || {}, atual = window.RL_Agua.mlDe(lin), mais = d.aguaZerar != null ? -atual : window.RL_Agua.quanto(d.aguaDia, lin.extras);
      if (!mais){ bt.disabled = false; return; }
      if (!(await window.RL_Agua.gravar(iso, atual + mais))){ bt.disabled = false; return; }
    }
    if (d.todas != null){ const ok = window.RL_Dieta && await window.RL_Dieta.todasFeitas(iso); if (!ok){ bt.disabled = false; return; } }
    if (d.cabelo){ const ok = window.RL_Cuidados && await window.RL_Cuidados.registrarEm(iso, d.cabelo); if (!ok){ bt.disabled = false; return; } form = null; }
    if (d.desfazerCabelo){ const ok = window.RL_Cuidados && await window.RL_Cuidados.desfazerEm(iso, d.desfazerCabelo); if (!ok){ bt.disabled = false; return; } }
    if (d.skin){
      const x = avaliar(iso).find(k => k.area === d.skin), liga = !x.feito;
      r = liga ? await b.from("ritual_skincare_marcas").upsert(x.ids.map(passo_id => ({ passo_id, data: iso })), { onConflict: "passo_id,data", ignoreDuplicates: true }) : await b.from("ritual_skincare_marcas").delete().in("passo_id", x.ids).eq("data", iso);
      if (!r.error) await marcarTipo(x.tipo, iso, liga);
    }
    if (d.item){
      const m = (st.d.mk[iso] || []).find(k => k.item_id === d.item);
      r = m ? await b.from("ritual_rotina_marcas").delete().eq("id", m.id) : await b.from("ritual_rotina_marcas").insert({ item_id: d.item, data: iso });
    }
    if (r.error){ bt.disabled = false; return falhou(r.error); }
    await recarregar();
  }

  /* ---------------- fechar o mês ---------------- */
  function abrirTela(){ fecharTela(); tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo"></div>`; tela.addEventListener("click", cliqueFechar); document.body.appendChild(tela); document.body.classList.add("sem-rolagem"); pintarFechar(); }
  function fecharTela(){ if (!tela) return; tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); }
  function placar(){
    const ini = st.mes, fim = fimMes(ini), t = {};
    for (let n = 1; n <= fim.getDate(); n++){
      const iso = RL.diaISO(new Date(ini.getFullYear(), ini.getMonth(), n)); if (!contaDia(iso)) continue;
      avaliar(iso).filter(x => x.esp).forEach(x => { const k = x.area === "rotina" ? "rotina" : x.area; const v = t[k] = t[k] || { esp: 0, feito: 0 }; v.esp++; if (x.feito) v.feito++; });
    }
    return t;
  }
  function pintarFechar(){
    if (!tela || !st.d) return;
    const ini = st.mes, fim = fimMes(ini), nome = cap(MESES[ini.getMonth()]), m = fechado(RL.diaISO(ini)), buracos = [];
    for (let n = 1; n <= fim.getDate(); n++){
      const iso = RL.diaISO(new Date(ini.getFullYear(), ini.getMonth(), n)); if (!contaDia(iso)) continue;
      const f = avaliar(iso).filter(x => x.esp && !x.feito); if (f.length) buracos.push([iso, f]);
    }
    const res = m ? m.resumo : placar(), ord = ["treino", "cardio", "agua", "dieta", "cabelo", "skin_manha", "skin_noite", "rotina", "sono"];
    const tabela = `<div class="c">${ord.filter(k => res[k]).map(k => { const v = res[k], p = Math.round(v.feito / v.esp * 100); return `<div class="cs-area"><span class="txt">${k === "rotina" ? "Itens da rotina" : NOMES[k]}<span class="sub">${v.feito} de ${v.esp}${k === "rotina" ? " marcações" : " dias"} · ${p}%</span></span><div class="barra"><i style="width:${p}%"></i></div></div>`; }).join("")}</div>`;
    const top = (p, t) => `<div class="cab com-pil"><div><small>${p}</small><h2>${t}</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>`;
    tela.querySelector(".miolo").innerHTML = m ? `${top("mês fechado", `${nome} fechado ✓`)}${tabela}<button type="button" class="btn" data-x>Pronto</button>`
      : `${top("antes de fechar", nome)}
      ${buracos.length ? `<div class="cs-aviso">Confere esses dias: pode ter sido esquecimento. Toque pra abrir e anotar.</div>
      <div class="c">${buracos.map(([iso, f]) => `<button type="button" class="cs-l" data-dia="${iso}"><span class="txt">${cap(DC[lerData(iso).getDay()])}, ${Number(iso.slice(8))}<span class="sub cs-esp">${f.length > 4 ? `${f.slice(0, 3).map(x => esc(x.nome.toLowerCase())).join(" · ")} e mais ${f.length - 3}` : f.map(x => "sem " + esc(x.nome.toLowerCase())).join(" · ")}</span></span><span class="pil">Abrir</span></button>`).join("")}</div>` : `<div class="c em-breve"><b>Nenhum buraco no mês ✓</b>Tudo que era esperado foi anotado.</div>`}
      <p class="cs-sec">Como ficou</p>${tabela}
      <button type="button" class="btn" data-confirmar>Conferi, pode fechar</button><button type="button" class="link-sair" data-x>Agora não</button>`;
  }
  async function cliqueFechar(e){
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.x != null) return fecharTela();
    if (d.dia) return abrirDia(d.dia);
    if (d.confirmar != null){
      const bb = db(), linha = { mes: RL.diaISO(st.mes), resumo: placar() };
      if (!bb){ st.d.ms.push(Object.assign({ id: "m", created_at: new Date().toISOString() }, linha)); pintarFechar(); desenhar(); return; }
      b.disabled = true;
      const r = await bb.from("ritual_meses").upsert(linha, { onConflict: "user_id,mes" }); if (r.error){ b.disabled = false; return falhou(r.error); }
      RL.avisar(`${cap(MESES[st.mes.getMonth()])} fechado ✓`); await recarregar();
    }
  }
  async function reabrir(){
    const m = fechado(RL.diaISO(st.mes)); if (!m || !confirm(`Reabrir ${MESES[st.mes.getMonth()]}? Os dias voltam a aceitar anotações.`)) return;
    const b = db(); if (b){ const r = await b.from("ritual_meses").delete().eq("id", m.id); if (r.error) return falhou(r.error); } else st.d.ms = st.d.ms.filter(x => x !== m);
    RL.avisar("Mês reaberto"); b ? recarregar() : desenhar();
  }

  /* ---------------- cliques da tela ---------------- */
  async function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return; const d = b.dataset;
    if (d.mais != null) return RL.abrirAba("mais");
    if (d.dia) return abrirDia(d.dia);
    if (d.filtro){ st.filtro = d.filtro; return desenhar(); }
    if (d.mes){ const n = new Date(st.mes.getFullYear(), st.mes.getMonth() + Number(d.mes), 1); if (mesISO(n) > mesISO(new Date())) return; st.mes = n; st.d = null; el.querySelector(".cs").innerHTML = `<p class="ajuda">Carregando…</p>`; return recarregar(); }
    if (d.fecharMes != null) return abrirTela();
    if (d.reabrir != null) return reabrir();
  }

  window.RL_Constancia = {
    async render(container, filtro){
      el = container; el.onclick = aoClicar; st.mes = st.mes || new Date(new Date().getFullYear(), new Date().getMonth(), 1); if (filtro) st.filtro = filtro;
      el.innerHTML = `<div class="cs"><div class="cab"><small>&nbsp;</small><h2>Constância</h2></div><p class="ajuda">Carregando…</p></div>`; window.scrollTo(0, 0);
      await recarregar();
    },
    // abre direto num dia (ex.: "ver ou apagar" do treino de hoje)
    async abrirNoDia(container, iso){ st.mes = new Date(lerData(iso).getFullYear(), lerData(iso).getMonth(), 1); await this.render(container); if (st.d) abrirDia(iso); },
    limpar(){ vez++; st.d = null; st.mes = null; st.filtro = "tudo"; diaAberto = null; fecharTela(); }
  };
})();
