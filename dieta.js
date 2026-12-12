/* =========================================================================
   RotinaLab — aba Dieta: refeições do dia pela fase, "Comi esta", "Comi outra
   coisa" (busca na TACO), "Enjoei disso" por regra, meta calculada pelo
   cadastro e lista de compras da semana. O plano fica no banco, nunca aqui.
   Sem IA: as contas são todas por regra.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc, T = window.RL_ALIMENTOS;
  const FASES = [["secar", "Secar"], ["estabilizar", "Estabilizar"], ["ganhar", "Ganhar"]];
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  // peso cru aproximado, pra lista de compras (cozinhar muda o peso)
  const CRU = { t3: 1 / 2.5, t1: 1 / 2.5, t561: 1 / 2.2, t567: 1 / 2.2, t410: 1.35, t408: 1.35, t377: 1.4 };
  const CHAVE_TROCAS = "rl-dieta-trocas", CHAVE_PRATOS = "rl-dieta-pratos";

  let el = null, vez = 0, tela = null;
  const s = { dia: null, refs: [], regs: [], meus: [], peso: null, compras: [], acabando: [], vista: "dia", abertas: {}, escolhas: {} };
  const db = () => (RL.estado.usuario ? RL.db : null);
  const uid = () => RL.estado.usuario.id;
  const perfil = () => RL.estado.perfil || {};
  const fase = () => FASES.some(([k]) => k === perfil().fase_dieta) ? perfil().fase_dieta : "secar";
  const mil = (n) => Math.round(n).toLocaleString("pt-BR");
  const num = (v) => { const t = String(v == null ? "" : v).trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
  const lerData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(a, m - 1, d); };
  const semAcento = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const falhou = (e) => { console.error(e); RL.avisar("Não deu pra salvar. Confere a internet."); };

  /* ---------------- alimentos ---------------- */
  const tabela = {}; T.lista.forEach(([id, nome, kcal, prot, carb, gord]) => { tabela[id] = { id, nome, kcal, prot, carb, gord }; });
  // "marca da vez": se ela escolheu uma marca pra esse alimento, valem os números do rótulo dela
  const marcaDe = (id) => s.meus.find(a => a.base === id && a.atual) || null;
  const alimento = (id) => marcaDe(id) || tabela[id] || s.meus.find(a => a.id === id) || null;
  const nomeItem = (i) => { const m = marcaDe(i.a); return esc(i.n) + (m && m.marca ? ` <em>${esc(m.marca)}</em>` : ""); };
  const ZERO = { kcal: 0, prot: 0, carb: 0, gord: 0 };
  const somar = (a, b) => ({ kcal: a.kcal + b.kcal, prot: a.prot + b.prot, carb: a.carb + b.carb, gord: a.gord + b.gord });
  function valorItem(i){
    if (i.livre) return ZERO;
    if (i.so != null) return { kcal: i.so, prot: 0, carb: 0, gord: 0 };
    const a = alimento(i.a); if (!a) return ZERO; const f = (i.g || 0) / 100;
    return { kcal: a.kcal * f, prot: a.prot * f, carb: a.carb * f, gord: a.gord * f };
  }
  const total = (itens) => itens.reduce((t, i) => somar(t, valorItem(i)), ZERO);
  const textoQtd = (i) => i.livre ? "à vontade" : i.so != null ? `${mil(i.so)} kcal` : i.q || `${String(i.g).replace(".", ",")} g`;

  /* ---------------- escolhas do dia (opção, "ou" e trocas só de hoje) ---------------- */
  function lerTrocas(){ try { const t = JSON.parse(localStorage.getItem(CHAVE_TROCAS) || "{}"); return t.dia === s.dia ? t : { dia: s.dia }; } catch (e) { return { dia: s.dia }; } }
  function guardarTroca(chave, item){ if (s.dia !== RL.diaISO()) return; const t = lerTrocas(); t[chave] = item; localStorage.setItem(CHAVE_TROCAS, JSON.stringify(t)); }
  const escolha = (k) => s.escolhas[k] || 0;
  const opcaoDe = (r) => { const os = r.opcoes || []; return os[Math.min(escolha(r.id), os.length - 1)] || { nome: "", itens: [] }; };
  // itens "de verdade" da refeição, já com o "ou" escolhido e as trocas do dia
  // prato montado por partes (carbo, feijão, proteína...): a escolha do dia fica no aparelho
  function pratoDe(r){
    const o = opcaoDe(r), b = window.RL_Prato && window.RL_Prato.base(o); if (!b) return null;
    const k = `${s.dia}|${r.id}`; s.pratos = s.pratos || lerPratos();
    if (!s.pratos[k]) s.pratos[k] = window.RL_Prato.inicial(b);
    return { b, p: s.pratos[k] };
  }
  function lerPratos(){ try { return JSON.parse(localStorage.getItem(CHAVE_PRATOS) || "{}"); } catch (e) { return {}; } }
  function guardarPratos(){ Object.keys(s.pratos).forEach(k => { if (k.slice(0, 10) !== s.dia) delete s.pratos[k]; }); localStorage.setItem(CHAVE_PRATOS, JSON.stringify(s.pratos)); }
  function itensDe(r){
    const pr = pratoDe(r); if (pr) return window.RL_Prato.itens(pr.p).map((item, k) => ({ item, k, e: 0, base: "", chave: "", ou: null, trocado: false }));
    const o = opcaoDe(r), n = (r.opcoes || []).indexOf(o), tr = lerTrocas();
    return o.itens.map((i, k) => { const base = `${r.id}|${n}|${k}`, e = i.ou ? Math.min(escolha(base), i.ou.length - 1) : 0, chave = `${base}|${e}`; return { item: tr[chave] || (i.ou ? i.ou[e] : i), k, e, base, chave, ou: i.ou || null, trocado: !!tr[chave] }; });
  }
  const completo = () => { const l = refsDaFase().filter(r => !r.opcional); return l.length > 0 && l.every(r => regDe(r)); };
  const regDe = (r) => s.regs.find(x => x.refeicao_id === r.id) || null;

  /* ---------------- carregar ---------------- */
  async function carregar(){
    const b = db();
    if (!b){ if (!s.refs.length) exemplo(); return true; }
    const [rf, al, av, ps] = await Promise.all([
      b.from("ritual_dieta_refeicoes").select("*").eq("user_id", uid()).order("ordem"),
      b.from("ritual_alimentos").select("*").eq("user_id", uid()).order("nome"),
      b.from("ritual_avaliacoes").select("data, peso_kg").eq("user_id", uid()).eq("antiga", false).not("peso_kg", "is", null).not("data", "is", null).order("data", { ascending: false }).limit(1),
      b.from("ritual_pesos").select("data, peso_kg").eq("user_id", uid()).order("data", { ascending: false }).limit(1)
    ]);
    const erro = rf.error || al.error; if (erro){ console.error(erro); return false; }
    s.refs = rf.data || [];
    s.meus = (al.data || []).map(a => Object.assign(a, { kcal: Number(a.kcal), prot: Number(a.prot), carb: Number(a.carb), gord: Number(a.gord) }));
    s.peso = [...(av.data || []), ...(ps.data || [])].sort((x, y) => x.data < y.data ? 1 : -1)[0] || null;
    return carregarDia();
  }
  async function carregarDia(){
    const b = db(); if (!b){ if (s.dia !== RL.diaISO()) s.regs = []; return true; }
    const dia = s.dia, { data, error } = await b.from("ritual_dieta_registros").select("*").eq("user_id", uid()).eq("data", dia).order("created_at");
    if (error){ console.error(error); return false; }
    if (dia === s.dia) s.regs = (data || []).map(r => Object.assign(r, { kcal: Number(r.kcal), prot: Number(r.prot), carb: Number(r.carb), gord: Number(r.gord) }));
    return true;
  }
  function exemplo(){ // prévia local: plano genérico
    const p = (id, nome, horario, ordem, itens) => ({ id, fase: "secar", nome, horario, ordem, opcoes: [{ nome: "Prato", itens }] });
    s.refs = [
      p("a", "Café da manhã", "07:00", 1, [{ n: "Ovos cozidos", a: "t488", g: 100, q: "2 ovos" }, { ou: [{ n: "Pão francês", a: "t53", g: 50 }, { n: "Cuscuz de milho", a: "t533", g: 130 }] }]),
      p("b", "Almoço", "12:00", 2, [{ n: "Arroz branco", a: "t3", g: 100 }, { n: "Feijão", a: "t561", g: 80 }, { ou: [{ n: "Frango grelhado", a: "t410", g: 120 }, { n: "Patinho", a: "t377", g: 100 }] }, { n: "Salada e legumes", livre: true }]),
      p("c", "Janta", "20:00", 3, [{ n: "Macarrão cozido", a: "x2", g: 120 }, { n: "Patinho", a: "t377", g: 100 }])
    ];
    s.refs.push(Object.assign(p("d", "Docinho do dia", null, 4, [{ n: "Doce de leite", a: "t501", g: 30 }]), { opcional: true }));
    s.refs[0].opcoes.push({ nome: "Substituição", itens: [{ n: "Iogurte natural", a: "t448", g: 170 }, { n: "Aveia", a: "t7", g: 30 }] });
    s.peso = { data: RL.diaISO(), peso_kg: 65 };
    RL.estado.perfil = Object.assign({ altura_m: 1.65, idade: 30, sexo: "Feminino", fase_dieta: "secar", semana_treino: ["cardio", "treino_cardio", "treino_cardio", "treino", "treino_cardio", "treino", "descanso"] }, RL.estado.perfil || {});
  }

  /* ---------------- meta: Mifflin-St Jeor × movimento da semana × fase ---------------- */
  function conta(f){
    const p = perfil(), kg = s.peso && Number(s.peso.peso_kg), cm = Number(p.altura_m) * 100, idade = Number(p.idade);
    if (!kg || !cm || !idade) return { falta: [!kg && "peso", !cm && "altura", !idade && "idade"].filter(Boolean) };
    const tmb = 10 * kg + 6.25 * cm - 5 * idade + (p.sexo === "Masculino" ? 5 : -161);
    const dias = (p.semana_treino || []).filter(d => d && d !== "descanso").length;
    const fator = dias >= 6 ? 1.55 : dias >= 4 ? 1.46 : dias >= 1 ? 1.375 : 1.2, gasto = tmb * fator, imc = kg / Math.pow(cm / 100, 2);
    // com IMC abaixo do saudável o app não calcula corte
    const ajuste = f === "secar" ? (imc < 18.5 ? 0 : -.15) : f === "ganhar" ? .1 : 0;
    return { tmb, gasto, dias, imc, ajuste, kcal: Math.round(Math.max(tmb, gasto * (1 + ajuste)) / 10) * 10, prot: Math.round(kg * (f === "secar" ? 1.8 : 1.6)) };
  }
  function meta(){ const c = conta(fase()), p = perfil(); return { kcal: p.dieta_meta_kcal || c.kcal || null, prot: p.dieta_meta_prot || c.prot || null, conta: c }; }

  /* ================= TELA DO DIA ================= */
  const refsDaFase = (f) => s.refs.filter(r => r.fase === (f || fase())).sort((a, b) => a.ordem - b.ordem);
  // passar até 10% da meta é normal: o app não trata como erro nem manda compensar
  function recado(kcal, alvo){
    const r = Math.round(alvo - kcal);
    if (r > 0) return `Ainda cabem <b>${mil(r)} kcal</b> hoje`;
    if (-r <= alvo * .1) return r === 0 ? "Você chegou na meta de hoje" : `Passou ${mil(-r)} kcal. <b>Tudo bem, está na margem.</b>`;
    return `Passou ${mil(-r)} kcal. Acontece: amanhã é só seguir o plano normal.`;
  }
  function blocoTotais(){
    const t = s.regs.reduce(somar, ZERO), m = meta();
    const q = (v, alvo, un) => `<div class="c"><div class="num-g">${mil(v)}</div><span class="sub">${alvo ? `de ${mil(alvo)} ${un}` : un}</span>${alvo ? `<div class="barra"><i style="width:${Math.min(100, v / alvo * 100)}%"></i></div>` : ""}</div>`;
    return `<div class="duas dt-tot">${q(t.kcal, m.kcal, "kcal")}${q(t.prot, m.prot, "g de proteína")}</div>
      ${m.kcal ? `<p class="dt-resta">${recado(t.kcal, m.kcal)}</p>` : ""}<p class="sub dt-mic">carboidrato ${mil(t.carb)} g · gordura ${mil(t.gord)} g · valores estimados</p>
      ${m.kcal ? "" : `<button type="button" class="op" data-ir-meta><span><b>Falta ${esc(m.conta.falta.join(" e "))} pra calcular a meta</b><span class="s">toque pra ver</span></span><span class="seta">›</span></button>`}`;
  }
  const resumoReg = (g) => g.tipo === "livre" ? "refeição livre" : g.tipo === "pulei" ? "pulei esta" : `${g.tipo === "outra" ? "comi outra coisa" : "comi esta"} · ${mil(g.kcal)} kcal`;
  const listaItens = (itens) => itens.map(i => `<div class="dt-al"><span>${esc(i.n)}</span><span>${esc(textoQtd(i))}</span></div>`).join("");
  function cartao(r, agora){
    const g = regDe(r), aberta = agora || s.abertas[r.id];
    if (g) return `<div class="c dt-ref"><button type="button" class="dt-cab" data-abre="${r.id}"><span class="ck ok"></span><span class="txt"><b>${esc(r.nome)}</b><span class="sub">${r.opcional ? "" : esc(r.horario || "") + " · "}${resumoReg(g)}</span></span><span class="dt-seta">${s.abertas[r.id] ? "▴" : "▾"}</span></button>
      ${s.abertas[r.id] ? `${listaItens(g.itens || [])}<button type="button" class="link-sair" data-desfazer="${g.id}">Desfazer registro</button>` : ""}</div>`;
    const its = itensDe(r), t = total(its.map(x => x.item)), os = r.opcoes || [];
    const topo = `<span class="txt"><b>${esc(r.nome)}</b><span class="sub">${esc(r.opcional ? "opcional" : r.horario || "")} · ${mil(t.kcal)} kcal${r.opcional ? " · quando quiser" : ` · ${mil(t.prot)} g de proteína`}</span></span>`;
    if (!aberta) return `<div class="c dt-ref"><button type="button" class="dt-cab" data-abre="${r.id}"><span class="ck"></span>${topo}<span class="dt-seta">▾</span></button></div>`;
    return `<div class="c dt-ref aberta">${agora ? `<div class="dt-cab">${topo}</div>` : `<button type="button" class="dt-cab" data-abre="${r.id}"><span class="ck"></span>${topo}<span class="dt-seta">▴</span></button>`}
      ${os.length > 1 ? `<div class="chips dt-ops">${os.map((o, i) => `<button type="button" class="chip ${opcaoDe(r) === o ? "on" : ""}" data-escolha="${r.id}" data-v="${i}">${esc(o.nome || `Opção ${i + 1}`)}</button>`).join("")}</div>` : ""}
      ${pratoDe(r) ? window.RL_Prato.linhas(r.id, pratoDe(r).p) : its.map(x => x.ou && x.ou.length > 1 ? `<div class="dt-ou">${x.ou.map((o, i) => { const m = i === x.e ? x.item : o; return `<button type="button" class="chip ${i === x.e ? "on" : ""}" data-escolha="${esc(x.base)}" data-v="${i}">${esc(m.n)} · ${esc(textoQtd(m))}</button>`; }).join("")}</div>` : `<div class="dt-al"><span>${nomeItem(x.item)}${x.trocado ? ' <em>troca de hoje</em>' : ""}</span><span>${esc(textoQtd(x.item))}</span></div>`).join("")}
      <button type="button" class="btn mt12" data-comi="${r.id}">Comi esta</button><button type="button" class="btn cont mt8" data-outras="${r.id}">Outras opções</button></div>`;
  }
  function telaDia(){
    const d = lerData(s.dia), hoje = s.dia === RL.diaISO(), refs = refsDaFase(), prox = hoje ? refs.find(r => !r.opcional && !regDe(r)) : null;
    const soltos = s.regs.filter(g => !refs.some(r => r.id === g.refeicao_id));
    const nomeFase = (FASES.find(([k]) => k === fase()) || [])[1];
    return `<div class="cab com-pil"><div><small>${hoje ? "hoje" : DIAS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1} · fase: ${nomeFase.toLowerCase()}</small><h2>Dieta</h2></div><span class="pil-nav"><button type="button" class="pil" data-dia="-1" aria-label="Dia anterior">‹</button><button type="button" class="pil" data-dia="1" aria-label="Próximo dia" ${hoje ? "disabled" : ""}>›</button></span></div>
      ${blocoTotais()}
      ${refs.length ? refs.map(r => cartao(r, r === prox)).join("") : `<div class="c em-breve"><b>Nenhum plano nesta fase</b>Me manda a dieta no chat que eu coloco aqui.</div>`}
      ${soltos.map(g => `<div class="c dt-ref"><button type="button" class="dt-cab" data-abre="${g.id}"><span class="ck ok"></span><span class="txt"><b>${esc(g.nome)}</b><span class="sub">a mais · ${mil(g.kcal)} kcal</span></span><span class="dt-seta">${s.abertas[g.id] ? "▴" : "▾"}</span></button>${s.abertas[g.id] ? `${listaItens(g.itens || [])}<button type="button" class="link-sair" data-desfazer="${g.id}">Desfazer registro</button>` : ""}</div>`).join("")}
      ${refs.filter(r => !r.opcional && !regDe(r)).length > 1 ? `<button type="button" class="btn cont mb8" data-todas>Todas as refeições feitas (como no plano)</button>` : ""}
      <button type="button" class="btn cont" data-extra>+ Comi algo a mais</button>
      <div class="dt-links"><button type="button" class="op" data-ir-meta><span><b>Plano e meta</b><span class="s">fases e a conta das calorias</span></span><span class="seta">›</span></button>
      <button type="button" class="op" data-ir-compras><span><b>Compras</b><span class="s">do mês e da semana, pelo seu plano</span></span><span class="seta">›</span></button></div>
      <p class="nota">Valores estimados pela tabela TACO. O ideal é confirmar com nutricionista.</p>`;
  }

  /* ---------------- registrar ---------------- */
  async function registrar(tipo, ref, itens, nome){
    const t = tipo === "livre" || tipo === "pulei" ? ZERO : total(itens), um = (v) => Math.round(v * 10) / 10;
    const linha = { data: s.dia, refeicao_id: ref ? ref.id : null, nome: nome || (ref ? ref.nome : "A mais"), tipo, itens, kcal: um(t.kcal), prot: um(t.prot), carb: um(t.carb), gord: um(t.gord) };
    const b = db();
    if (b){
      const r = ref ? await b.from("ritual_dieta_registros").upsert(Object.assign({ user_id: uid() }, linha), { onConflict: "user_id,data,refeicao_id" }).select().single() : await b.from("ritual_dieta_registros").insert(linha).select().single();
      if (r.error){ falhou(r.error); return false; }
      linha.id = r.data.id;
    } else linha.id = "r" + Date.now();
    s.regs = s.regs.filter(g => !ref || g.refeicao_id !== ref.id).concat(linha);
    if (ref) delete s.abertas[ref.id];
    RL.avisar("Registrado ✓"); desenhar(); marcarHoje();
    return true;
  }
  async function desfazer(id){
    const b = db();
    if (b){ const { error } = await b.from("ritual_dieta_registros").delete().eq("id", id); if (error) return falhou(error); }
    s.regs = s.regs.filter(g => g.id !== id); delete s.abertas[id]; desenhar(); marcarHoje();
  }
  // todas as refeições do dia registradas = marca "Refeições" no Hoje (e desmarca se desfizer)
  async function marcarHoje(){
    const b = db(), dia = s.dia, refs = refsDaFase().filter(r => !r.opcional); if (!b || !refs.length) return;
    const tudo = refs.every(r => regDe(r));
    const { data } = await b.from("ritual_rotina_itens").select("id").eq("user_id", uid()).eq("tipo", "refeicoes").eq("ativo", true).limit(1);
    if (!data || !data[0]) return;
    if (tudo) await b.from("ritual_rotina_marcas").upsert({ item_id: data[0].id, data: dia }, { onConflict: "item_id,data", ignoreDuplicates: true });
    else if (s.desmarca) await b.from("ritual_rotina_marcas").delete().eq("item_id", data[0].id).eq("data", dia);
    s.desmarca = tudo;
  }

  function folhaOutras(r){
    const op = (k, t, sub) => `<button type="button" class="op" data-o="${k}"><span><b>${t}</b><span class="s">${sub}</span></span></button>`;
    RL.abrirFolha(`<h3>${esc(r.nome)}</h3>${op("outra", "Comi outra coisa", "busca os alimentos e o app soma")}${pratoDe(r) ? "" : op("enjoei", "Enjoei disso", "troca por parecido, com as mesmas calorias")}${op("livre", "Refeição livre", "registra sem contar calorias")}${op("pulei", "Pulei esta", "fica sem calorias no dia")}${op("plano", "Mudar no plano", "quantidades e alimentos, daqui pra frente")}${r.opcoes.length > 1 ? op("apaga", `Apagar “${esc(opcaoDe(r).nome)}”`, "tira essa opção da refeição") : ""}<button type="button" class="link-sair" data-o="fechar">Cancelar</button>`, (f) => f.addEventListener("click", (e) => {
      const b = e.target.closest("[data-o]"); if (!b) return; const o = b.dataset.o; RL.fecharFolha();
      if (o === "outra") abrirMontar({ modo: "outra", ref: r, titulo: "Comi outra coisa", itens: [] });
      if (o === "enjoei") folhaEnjoei(r);
      if (o === "livre" || o === "pulei") registrar(o, r, []);
      if (o === "plano") abrirPlano(r);
      if (o === "apaga" && confirm(`Apagar a opção "${opcaoDe(r).nome}"? O que você já registrou continua.`)) salvarOpcoes(r, r.opcoes.filter(x => x !== opcaoDe(r))).then(ok => { if (ok){ delete s.escolhas[r.id]; RL.avisar("Opção apagada ✓"); desenhar(); } });
    }));
  }

  /* ---------------- enjoei disso ---------------- */
  function trocasDe(item){
    const a = alimento(item.a), grupo = Object.keys(T.grupos).find(g => T.grupos[g].includes(item.a)); if (!a || !grupo) return [];
    const kcal = a.kcal * item.g / 100, prot = a.prot * item.g / 100;
    return T.grupos[grupo].filter(id => id !== item.a).map(id => { const b = alimento(id), g = Math.round(kcal / b.kcal * 100); return { n: b.nome, a: id, g, kcal: b.kcal * g / 100, prot: b.prot * g / 100 }; })
      .filter(x => x.g >= 5 && x.g <= 400).sort((x, y) => grupo === "proteina" ? Math.abs(x.prot - prot) - Math.abs(y.prot - prot) : 0);
  }
  function folhaEnjoei(r){
    const its = itensDe(r).filter(x => !x.item.livre && trocasDe(x.item).length);
    if (!its.length){ RL.avisar("Nada pra trocar aqui. Usa o Mudar no plano."); return; }
    let x = its.length === 1 ? its[0] : null, op = null, fixo = false;
    const html = () => {
      if (!x) return `<h3>Enjoou de quê?</h3>${its.map((i, k) => `<button type="button" class="op" data-q="${k}"><span><b>${esc(i.item.n)}</b><span class="s">${esc(textoQtd(i.item))}</span></span><span class="seta">›</span></button>`).join("")}<button type="button" class="link-sair" data-f>Cancelar</button>`;
      const v = valorItem(x.item);
      return `<h3>No lugar de ${esc(x.item.n)}</h3><p class="ajuda">${esc(textoQtd(x.item))}: ${mil(v.kcal)} kcal e ${mil(v.prot)} g de proteína.</p>
        <div class="dt-trocas">${trocasDe(x.item).map((t, k) => `<button type="button" class="op ${op === k ? "on" : ""}" data-t="${k}"><span><b>${esc(t.n)} · ${t.g} g</b><span class="s">${mil(t.kcal)} kcal · ${mil(t.prot)} g de proteína</span></span></button>`).join("")}</div>
        <div class="seg seg2"><button type="button" class="${fixo ? "" : "on"}" data-fx="0">Só ${s.dia === RL.diaISO() ? "hoje" : "neste dia"}</button><button type="button" class="${fixo ? "on" : ""}" data-fx="1">Virar opção fixa</button></div>
        <button type="button" class="btn mt12" data-ok ${op == null ? "disabled" : ""}>Trocar</button><button type="button" class="link-sair" data-f>Cancelar</button>`;
    };
    RL.abrirFolha("", (f) => {
      const des = () => { const l = f.querySelector(".dt-trocas"), y = l ? l.scrollTop : 0; f.innerHTML = `<div class="puxador"></div>` + html(); const n = f.querySelector(".dt-trocas"); if (n) n.scrollTop = y; };
      des();
      f.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.f != null) return RL.fecharFolha();
        if (d.q){ x = its[Number(d.q)]; return des(); }
        if (d.t){ op = Number(d.t); return des(); }
        if (d.fx){ fixo = d.fx === "1"; return des(); }
        if (d.ok != null && op != null){
          const t = trocasDe(x.item)[op], novo = { n: t.n, a: t.a, g: t.g };
          if (!fixo){
            if (s.dia === RL.diaISO()){ guardarTroca(x.chave, novo); RL.fecharFolha(); RL.avisar("Trocado só hoje ✓"); desenhar(); }
            else { const itens = itensDe(r).map(i => i.k === x.k ? novo : i.item); RL.fecharFolha(); registrar("plano", r, itens); }
            return;
          }
          b.disabled = true;
          const opcoes = JSON.parse(JSON.stringify(r.opcoes)), alvo = opcoes[r.opcoes.indexOf(opcaoDe(r))], i = alvo.itens[x.k];
          const lista = i.ou || [i]; if (!lista.some(y => y.a === novo.a)) lista.push(novo);
          alvo.itens[x.k] = { ou: lista };
          if (await salvarOpcoes(r, opcoes)){ s.escolhas[x.base] = lista.findIndex(y => y.a === novo.a); RL.fecharFolha(); RL.avisar("Agora é opção do plano ✓"); desenhar(); } else b.disabled = false;
        }
      });
    });
  }
  async function salvarOpcoes(r, opcoes){
    const b = db();
    if (b){ const { error } = await b.from("ritual_dieta_refeicoes").update({ opcoes }).eq("id", r.id); if (error){ falhou(error); return false; } }
    r.opcoes = opcoes; return true;
  }

  /* ================= TELA CHEIA: montar refeição / mudar plano / meta / compras ================= */
  function abrirCheia(html, clique){
    fecharCheia();
    tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo">${html}</div>`;
    tela.addEventListener("click", clique); document.body.appendChild(tela); document.body.classList.add("sem-rolagem");
    return tela;
  }
  function fecharCheia(){ if (tela){ tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); } }
  const topo = (pequeno, titulo) => `<div class="cab com-pil"><div><small>${esc(pequeno)}</small><h2>${esc(titulo)}</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>`;

  // m = { modo: "outra" | "extra" | "plano", ref, titulo, itens }
  function abrirMontar(m){
    let busca = "";
    const passo = (i) => i.g < 10 ? 1 : i.g < 50 ? 5 : 10;
    // como a gente chama em casa -> o que existe na tabela
    const APELIDOS = { t371: "carne de panela cozida ensopada cozido musculo", t351: "carne de panela cozida bife", t377: "bife carne grelhada file", t410: "file de frango bife grelhado", t408: "frango desfiado cozido ensopado", t413: "coxa sobrecoxa assada", t542: "espaguete macarronada", x2: "espaguete massa macarrao", t129: "aipim macaxeira", t91: "pure de batata", t86: "mandioquinha", t463: "mussarela queijo fatiado", t53: "paozinho pao de sal", x1: "tapioca beiju", t488: "ovo mexido", t490: "ovo estrelado" };
    const FRACAS = new Set(["de", "com", "da", "do", "na", "no", "e", "a", "o", "ao", "sem", "em", "um", "uma"]);
    const palavras = () => semAcento(busca).split(/[\s,]+/).filter(p => p && !FRACAS.has(p));
    let exata = true;
    const achados = () => {
      const ps = palavras(); exata = true; if (!ps.length) return [];
      const l = s.meus.concat(T.lista.map(a => tabela[a[0]])).map(a => { const n = semAcento(a.nome + " " + (a.marca || "")), x = n + " " + (APELIDOS[a.id] || ""); return { a, n, k: ps.filter(p => x.includes(p)).length }; }).filter(x => x.k);
      let m = l.filter(x => x.k === ps.length);
      // prato com vários ingredientes: mostra o que bate com cada palavra
      if (!m.length){ exata = false; m = ps.flatMap(p => l.filter(x => (x.n + " " + (APELIDOS[x.a.id] || "")).includes(p)).sort((x, y) => y.k - x.k || (x.n.startsWith(p) ? 0 : 1) - (y.n.startsWith(p) ? 0 : 1) || x.n.length - y.n.length).slice(0, 5)); m = [...new Set(m)].sort((x, y) => y.k - x.k); }
      else m.sort((x, y) => (x.n.startsWith(ps[0]) ? 0 : 1) - (y.n.startsWith(ps[0]) ? 0 : 1) || x.n.length - y.n.length);
      return m.slice(0, 25).map(x => x.a);
    };
    const miolo = abrirCheia("", clique).querySelector(".miolo");
    miolo.innerHTML = `${topo(m.ref ? m.ref.nome : "fora das refeições", m.titulo)}
      <input type="search" class="dt-busca" id="dtBusca" placeholder="Buscar alimento…" autocomplete="off"><div id="dtAch"></div><div id="dtItens"></div>`;
    const ach = miolo.querySelector("#dtAch"), lst = miolo.querySelector("#dtItens");
    const linha = (i, k) => `<div class="dt-al dt-ed"><span>${esc(i.n)}${i.ouDe != null ? " <em>opção</em>" : ""}<span class="sub">${i.livre ? "não entra na conta" : mil(valorItem(i).kcal) + " kcal"}</span></span><span class="num">${i.livre || i.so != null ? "" : `<button type="button" data-g="${k}" data-d="-1" aria-label="Menos">−</button><input type="text" inputmode="decimal" data-gr="${k}" value="${String(i.g).replace(".", ",")}" aria-label="Gramas de ${esc(i.n)}"><small>g</small><button type="button" data-g="${k}" data-d="1" aria-label="Mais">+</button>`}<button type="button" class="dt-tira" data-tira="${k}" aria-label="Tirar ${esc(i.n)}">✕</button></span></div>`;
    const somaTxt = () => { const t = total(m.itens); return `${mil(t.kcal)} kcal · ${mil(t.prot)} g de proteína`; };
    const pintarAch = () => { const l = achados(), q = busca.trim(); ach.innerHTML = q ? `<div class="c dt-ach">${exata ? "" : `<p class="sub dt-dica">Não tem esse prato pronto. ${l.length ? "Adicione os ingredientes, um por um:" : ""}</p>`}${l.map(a => `<button type="button" data-add="${a.id}"><span>${esc(a.nome)}${a.marca ? " · " + esc(a.marca) : ""}</span><span class="sub">${mil(a.kcal)} kcal em 100 g</span></button>`).join("") }<button type="button" class="dt-so" data-so="${esc(q)}"><span>Adicionar “${esc(q)}” só com as calorias</span><span class="sub">quando você já sabe o total ou quer estimar</span></button></div>` : ""; };
    const pintarItens = () => {
      lst.innerHTML = `${m.itens.length ? `<div class="c dt-ref">${m.itens.map(linha).join("")}</div>` : `<p class="ajuda">Busque e toque nos alimentos. Depois ajuste os gramas.</p>`}
        ${m.modo === "plano" ? "" : `<div class="c linha2"><b>Total</b><span id="dtSoma">${somaTxt()}</span></div>`}
        <button type="button" class="btn" data-ok ${m.itens.length ? "" : "disabled"}>${m.modo === "plano" ? "Salvar no plano" : "Registrar"}</button>
        ${m.modo === "outra" ? `<button type="button" class="btn cont mt8" data-opcao ${m.itens.length ? "" : "disabled"}>Registrar e guardar como opção</button>` : ""}
        <div class="${m.modo === "plano" ? "" : "duas"} mt8">${m.modo === "plano" ? "" : `<button type="button" class="btn cont" data-so>Só as calorias</button>`}<button type="button" class="btn cont" data-rotulo>Cadastrar pelo rótulo</button></div>`;
    };
    const juntar = (a) => { m.itens.push({ n: a.nome, a: a.id, g: 100 }); busca = ""; miolo.querySelector("#dtBusca").value = ""; pintarAch(); pintarItens(); };
    miolo.addEventListener("input", (e) => {
      if (e.target.id === "dtBusca"){ busca = e.target.value; pintarAch(); }
      if (e.target.dataset.gr){ const i = m.itens[e.target.dataset.gr], v = num(e.target.value); if (v != null && v <= 3000){ i.g = v; delete i.q; e.target.closest(".dt-al").querySelector(".sub").textContent = mil(valorItem(i).kcal) + " kcal"; const t = miolo.querySelector("#dtSoma"); if (t) t.textContent = somaTxt(); } }
    });
    async function clique(e){
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.x != null) return fecharCheia();
      if (d.add) return juntar(alimento(d.add));
      if (d.g){ const i = m.itens[d.g]; i.g = Math.max(1, Math.min(3000, Math.round((i.g + Number(d.d) * passo(i)) * 10) / 10)); delete i.q; return pintarItens(); }
      if (d.tira){ m.itens.splice(Number(d.tira), 1); return pintarItens(); }
      if (d.rotulo != null) return folhaRotulo(juntar);
      if (d.so != null) return folhaSo((i) => { m.itens.push(i); busca = ""; miolo.querySelector("#dtBusca").value = ""; pintarAch(); pintarItens(); }, d.so);
      if (d.ok != null || d.opcao != null){
        if (m.itens.some(i => !i.livre && i.so == null && !(i.g > 0))){ RL.avisar("Confere os gramas."); return; }
        b.disabled = true;
        if (m.modo === "plano"){ if (await m.salvar(m.itens)){ fecharCheia(); RL.avisar("Plano atualizado ✓"); desenhar(); } else b.disabled = false; return; }
        if (d.opcao != null){
          const plano = m.itens.filter(i => i.so == null); if (!plano.length){ RL.avisar("Só calorias não vira opção. Use Registrar."); b.disabled = false; return; }
          if (!(await salvarOpcoes(m.ref, m.ref.opcoes.concat({ nome: `Opção ${m.ref.opcoes.length + 1}`, itens: JSON.parse(JSON.stringify(plano)) })))){ b.disabled = false; return; }
        }
        const nome = m.ref ? null : m.itens.length === 1 ? m.itens[0].n : "Comi a mais";
        if (await registrar(m.modo === "extra" ? "extra" : "outra", m.ref, m.itens, nome)) fecharCheia(); else b.disabled = false;
      }
    }
    pintarItens();
  }
  // edita a opção que está na tela; cada alternativa do "ou" aparece numa linha
  function abrirPlano(r){
    const o = opcaoDe(r), pos = r.opcoes.indexOf(o), itens = [];
    o.itens.forEach((i, k) => { if (i.ou) i.ou.forEach(x => itens.push(Object.assign({}, x, { ouDe: k }))); else itens.push(Object.assign({}, i)); });
    abrirMontar({ modo: "plano", ref: r, titulo: r.opcoes.length > 1 ? `Mudar: ${o.nome}` : "Mudar no plano", itens, salvar: (lista) => {
      const novos = [], grupo = {};
      lista.forEach(({ ouDe, ...i }) => { if (ouDe == null){ novos.push(i); return; } if (!grupo[ouDe]){ grupo[ouDe] = { ou: [] }; novos.push(grupo[ouDe]); } grupo[ouDe].ou.push(i); });
      const opcoes = JSON.parse(JSON.stringify(r.opcoes)); opcoes[pos].itens = novos.map(i => i.ou && i.ou.length === 1 ? i.ou[0] : i);
      Object.keys(s.escolhas).filter(k => k.startsWith(r.id + "|")).forEach(k => delete s.escolhas[k]);
      const tr = lerTrocas(); Object.keys(tr).filter(k => k.startsWith(r.id + "|")).forEach(k => delete tr[k]); if (s.dia === RL.diaISO()) localStorage.setItem(CHAVE_TROCAS, JSON.stringify(tr));
      return salvarOpcoes(r, opcoes);
    } });
  }
  function folhaSo(pronto, nome){
    RL.abrirFolha(`<h3>Só as calorias</h3><p class="ajuda">Pra quando você já sabe o total, pelo rótulo ou por estimativa.</p><label class="campo"><span>O que foi</span><input type="text" id="soN" maxlength="60" value="${esc(nome || "")}" placeholder="ex.: chocolate"></label><label class="campo"><span>Calorias (kcal)</span><input type="text" inputmode="numeric" id="soK" maxlength="5"></label><button type="button" class="btn" data-k="ok">Adicionar</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`, (f) => f.addEventListener("click", (e) => {
      const b = e.target.closest("[data-k]"); if (!b) return;
      if (b.dataset.k === "ok"){ const k = num(f.querySelector("#soK").value), n = f.querySelector("#soN").value.trim(); if (!k || k > 5000){ RL.avisar("Confere as calorias."); return; } pronto({ n: n || "Comi a mais", so: k }); }
      RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela);
    }));
  }
  function folhaRotulo(pronto){
    const c = (id, n, dica) => `<label class="campo"><span>${n}</span><input type="text" inputmode="decimal" id="${id}" maxlength="6" placeholder="${dica}"></label>`;
    RL.abrirFolha(`<h3>Cadastrar pelo rótulo</h3><p class="ajuda">Copie os números da porção. Fica salvo pra próxima vez.</p><label class="campo"><span>Nome</span><input type="text" id="roN" maxlength="60" placeholder="ex.: Iogurte da marca X"></label><div class="duas">${c("roP", "Porção (g)", "30")}${c("roK", "Calorias", "120")}${c("roPr", "Proteína (g)", "0")}${c("roC", "Carboidrato (g)", "0")}${c("roG", "Gordura (g)", "0")}</div><button type="button" class="btn" data-k="ok">Salvar alimento</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`, (f) => f.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-k]"); if (!b) return;
      if (b.dataset.k === "ok"){
        const v = (id) => num(f.querySelector("#" + id).value || "0"), nome = f.querySelector("#roN").value.trim(), p = v("roP"), vs = [v("roK"), v("roPr"), v("roC"), v("roG")];
        if (!nome || !p || vs.some(x => x == null)){ RL.avisar("Confere o nome, a porção e os números."); return; }
        const [kcal, prot, carb, gord] = vs.map(x => Math.round(x / p * 1000) / 10);
        if (!kcal || kcal > 910 || prot > 100 || carb > 100 || gord > 100){ RL.avisar("Esses números não batem com a porção. Confere."); return; }
        b.disabled = true; let a = { nome, kcal, prot, carb, gord }; const bb = db();
        if (bb){ const r = await bb.from("ritual_alimentos").insert(a).select().single(); if (r.error){ falhou(r.error); b.disabled = false; return; } a = Object.assign({}, r.data, { kcal, prot, carb, gord }); } else a.id = "m" + Date.now();
        s.meus.push(a); pronto(a);
      }
      RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela);
    }));
  }

  /* ---------------- plano e meta ---------------- */
  const planoSoma = (opc) => refsDaFase().filter(r => !!r.opcional === !!opc).reduce((t, r) => somar(t, total((r.opcoes[0] || { itens: [] }).itens.map(i => i.ou ? i.ou[0] : i))), ZERO);
  // objetivo de peso: tempo estimado e aviso se sair da faixa saudável (IMC 18,5 a 24,9)
  function blocoPeso(c){
    const alvo = Number(perfil().peso_meta), k = (n) => String(Math.round(n * 10) / 10).replace(".", ","), botao = (t) => `<button type="button" class="btn cont mt12" data-peso>${t}</button>`;
    if (!alvo) return `<div class="c"><b>Objetivo de peso</b><span class="sub">Coloque aonde quer chegar e o app estima o tempo.</span>${botao("Colocar objetivo")}</div>`;
    const cm = Number(perfil().altura_m), atual = s.peso && Number(s.peso.peso_kg), imc = cm ? alvo / (cm * cm) : null, minimo = cm ? Math.ceil(18.5 * cm * cm * 10) / 10 : null;
    let txt = "";
    if (imc && imc < 18.5) txt = `<p class="dt-aviso mt12"><b>Abaixo da faixa saudável.</b> Pra sua altura, ela começa em ${k(minimo)} kg. O app não calcula esse objetivo. Vale conversar com uma nutricionista.</p>`;
    else {
      if (c.kcal && atual){
        const falta = atual - alvo, porSemana = (c.gasto - (perfil().dieta_meta_kcal || c.kcal)) * 7 / 7700;
        if (Math.abs(falta) < .3) txt = `<span class="sub">Você já está no seu objetivo. A fase Estabilizar ajuda a manter.</span>`;
        else if (falta * porSemana <= 0 || Math.abs(porSemana) < .05) txt = `<span class="sub">Com a meta de agora o peso não anda nessa direção. Troque a fase se quiser.</span>`;
        else { const sem = falta / porSemana; txt = `<span class="sub">Faltam ${k(Math.abs(falta))} kg. No ritmo da meta, uns ${sem < 9 ? Math.ceil(sem) + " semanas" : Math.round(sem / 4.345) + " meses"} (cerca de ${k(Math.abs(porSemana))} kg por semana). É estimativa.</span>`; if (porSemana > atual * .01) txt += `<p class="dt-aviso mt12">Esse ritmo é rápido demais: passa de 1% do peso por semana e aumenta a chance de perder músculo.</p>`; }
      } else txt = `<span class="sub">Com o peso, a altura e a idade preenchidos, o app estima o tempo.</span>`;
      if (imc && imc < 19.5) txt += `<p class="dt-aviso mt12">Esse objetivo fica bem no limite de baixo da faixa saudável, que começa em ${k(minimo)} kg. Vale ir por etapas e ver medidas e fotos no caminho.</p>`;
    }
    return `<div class="c"><div class="linha2"><b>Objetivo de peso</b><span>${atual ? k(atual) + " → " : ""}${k(alvo)} kg</span></div>${txt}${botao("Mudar objetivo")}</div>`;
  }
  function folhaPeso(des){
    RL.abrirFolha(`<h3>Objetivo de peso</h3><label class="campo"><span>Quero chegar em (kg)</span><input type="text" inputmode="decimal" id="pmV" maxlength="5" value="${perfil().peso_meta ? String(Number(perfil().peso_meta)).replace(".", ",") : ""}"></label><button type="button" class="btn" data-k="ok">Salvar</button>${perfil().peso_meta ? `<button type="button" class="link-sair" data-k="tirar">Tirar objetivo</button>` : ""}<button type="button" class="link-sair" data-k="nao">Cancelar</button>`, (f) => f.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-k]"); if (!b) return;
      if (b.dataset.k !== "nao"){
        const v = b.dataset.k === "tirar" ? null : num(f.querySelector("#pmV").value);
        if (b.dataset.k === "ok" && (!v || v < 30 || v > 250)){ RL.avisar("Confere o peso."); return; }
        if (!(await salvarPerfil({ peso_meta: v }))) return;
        des();
      }
      RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela);
    }));
  }
  function abrirMeta(){
    const pintar = () => {
      const m = meta(), c = m.conta, p = perfil(), manual = !!(p.dieta_meta_kcal || p.dieta_meta_prot), soma = planoSoma(), doce = planoSoma(true), dif = m.kcal ? soma.kcal - m.kcal : 0;
      const l = (a, b) => `<div class="dt-al"><span>${a}</span><span>${b}</span></div>`;
      return `${topo("dieta", "Plano e meta")}<div class="seg">${FASES.map(([k, n]) => `<button type="button" class="${k === fase() ? "on" : ""}" data-fase="${k}">${n}</button>`).join("")}</div>
        ${m.kcal ? `<div class="c mt12"><div class="bl-cab"><b>${manual ? "Meta que você escolheu" : "Meta calculada"}</b></div><div class="num-g mt8">${mil(m.kcal)} kcal</div><span class="sub">${m.prot ? mil(m.prot) + " g de proteína por dia" : ""}</span>
          ${c.falta ? "" : `${l("Seu corpo parado gasta", mil(c.tmb) + " kcal")}${l(`Com ${c.dias} ${c.dias === 1 ? "dia" : "dias"} de movimento na semana`, mil(c.gasto) + " kcal")}${manual ? "" : l("Ajuste da fase", c.ajuste ? (c.ajuste > 0 ? "+" : "−") + Math.abs(c.ajuste * 100) + "%" : "nenhum")}${l("Peso usado", `${String(Number(s.peso.peso_kg)).replace(".", ",")} kg em ${s.peso.data.slice(8, 10)}/${s.peso.data.slice(5, 7)}`)}`}</div>` : ""}
        ${c.falta ? `<div class="c em-breve mt12"><b>Falta ${esc(c.falta.join(" e "))}</b>${c.falta.includes("peso") ? "Registre em Mais → Corpo → Registrar só o peso." : "Preencha em Mais → Revisar o primeiro acesso."} ${m.kcal ? "" : "Até lá, o app soma o que você come, mas sem meta."}</div>` : ""}
        ${c.imc && fase() === "secar" && c.imc < 18.5 ? `<p class="dt-aviso">Seu peso está abaixo da faixa saudável pra sua altura. Por isso o app não calcula corte de calorias. Vale conversar com uma nutricionista.</p>` : c.imc && fase() === "secar" && c.imc < 20.5 ? `<p class="dt-aviso">Seu peso já está na parte baixa da faixa saudável. Cortar mais pode tirar músculo e energia do treino. A fase Estabilizar é uma opção.</p>` : ""}
        ${c.tmb && m.kcal < c.tmb - 5 ? `<p class="dt-aviso"><b>Meta baixa demais.</b> Ela está abaixo do que o seu corpo gasta parado (${mil(c.tmb)} kcal). Dá pra perder músculo e faltar energia no treino.</p>` : ""}
        ${soma.kcal ? `<div class="c"><div class="linha2"><b>Seu plano soma</b><span>${mil(soma.kcal)} kcal · ${mil(soma.prot)} g</span></div>${m.kcal ? `<span class="sub">${Math.abs(dif) < 50 ? "Bem perto da meta." : `${mil(Math.abs(dif))} kcal ${dif < 0 ? "abaixo" : "acima"} da meta.`}</span>` : ""}${doce.kcal ? `<span class="sub">O docinho opcional soma mais ${mil(doce.kcal)} kcal.</span>` : ""}${c.tmb && soma.kcal < c.tmb ? `<span class="sub">Atenção: o plano está abaixo do que o seu corpo gasta parado.</span>` : ""}</div>` : ""}
        ${blocoPeso(c)}
        <button type="button" class="btn cont" data-editar>Escolher a meta</button>${manual ? `<button type="button" class="link-sair" data-auto>Voltar pra meta calculada</button>` : ""}<p class="nota">Metas estimadas. O ideal é confirmar com nutricionista.</p>`;
    };
    const t = abrirCheia(pintar(), async (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset, des = () => { if (tela === t) t.querySelector(".miolo").innerHTML = pintar(); desenhar(); };
      if (d.x != null) return fecharCheia();
      if (d.fase && d.fase !== fase()){ if (await salvarPerfil({ fase_dieta: d.fase })) des(); return; }
      if (d.auto != null){ if (await salvarPerfil({ dieta_meta_kcal: null, dieta_meta_prot: null })) des(); return; }
      if (d.peso != null) return folhaPeso(des);
      if (d.editar != null){
        const m = meta();
        RL.abrirFolha(`<h3>Escolher a meta</h3><div class="duas"><label class="campo"><span>Calorias por dia</span><input type="text" inputmode="numeric" id="meK" maxlength="4" value="${m.kcal || ""}"></label><label class="campo"><span>Proteína (g)</span><input type="text" inputmode="numeric" id="meP" maxlength="3" value="${m.prot || ""}"></label></div><button type="button" class="btn" data-k="ok">Salvar</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`, (f) => f.addEventListener("click", async (ev) => {
          const k = ev.target.closest("[data-k]"); if (!k) return;
          if (k.dataset.k === "ok"){
            const kc = num(f.querySelector("#meK").value), pr = num(f.querySelector("#meP").value), tmb = meta().conta.tmb;
            if (!kc || kc < 800 || kc > 6000 || (pr && pr > 400)){ RL.avisar("Confere os números."); return; }
            if (tmb && kc < tmb && !confirm(`Essa meta está abaixo do que o seu corpo gasta parado (${mil(tmb)} kcal). Você pode perder músculo e ficar sem energia no treino. Salvar mesmo assim?`)) return;
            if (!(await salvarPerfil({ dieta_meta_kcal: Math.round(kc), dieta_meta_prot: pr ? Math.round(pr) : null }))) return;
            des();
          }
          RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela);
        }));
      }
    });
  }
  async function salvarPerfil(c){ if (db()) return RL.salvarPerfil(c); RL.estado.perfil = Object.assign({}, perfil(), c); return true; }

  /* ---------------- compras da semana ---------------- */
  // quantos dias da semana cada opção entra nas compras (sem escolher, a primeira vale os 7)
  const diasDe = (r, n) => r.opcoes.some(o => o.dias != null) ? Number(r.opcoes[n].dias) || 0 : n === 0 ? 7 : 0;
  function folhaDias(des){
    const refs = refsDaFase().filter(r => (r.opcoes || []).length > 1), v = {}; refs.forEach(r => { v[r.id] = r.opcoes.map((_, n) => diasDe(r, n)); });
    const soma = (r) => v[r.id].reduce((a, b) => a + b, 0);
    const html = () => `<div class="puxador"></div><h3>Quantos dias de cada</h3><p class="ajuda">Só pra calcular as compras. No dia, você come a opção que quiser.</p>
      ${refs.map(r => `<p class="secao">${esc(r.nome)} · ${soma(r)} de 7 dias</p><div class="c dt-ref">${r.opcoes.map((o, n) => `<div class="dt-al"><span>${esc(o.nome || `Opção ${n + 1}`)}</span><span class="num"><button type="button" data-r="${r.id}" data-n="${n}" data-d="-1" aria-label="Menos">−</button><b>${v[r.id][n]}</b><button type="button" data-r="${r.id}" data-n="${n}" data-d="1" aria-label="Mais">+</button></span></div>`).join("")}</div>`).join("")}
      <button type="button" class="btn" data-k="ok">Salvar</button><button type="button" class="link-sair" data-k="nao">Cancelar</button>`;
    RL.abrirFolha("", (f) => {
      f.innerHTML = html();
      f.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.r){ const r = refs.find(x => x.id === d.r), n = Number(d.n), novo = v[d.r][n] + Number(d.d); if (novo < 0) return; if (Number(d.d) > 0 && soma(r) >= 7){ RL.avisar("Já deu 7 dias. Tira de outra opção."); return; } v[d.r][n] = novo; const y = f.scrollTop; f.innerHTML = html(); f.scrollTop = y; return; }
        if (d.k === "ok"){ b.disabled = true; for (const r of refs){ if (r.opcoes.every((_, n) => diasDe(r, n) === v[r.id][n])) continue; if (!(await salvarOpcoes(r, r.opcoes.map((o, n) => Object.assign({}, o, { dias: v[r.id][n] }))))){ b.disabled = false; return; } } des(); }
        RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela);
      });
    });
  }
  // cozidos, carnes, ovos e frutas ficam sem marca: o rótulo é do produto cru e a comparação sairia errada
  const temRotulo = (x) => !x.livre && !CRU[x.k] && x.k !== "t488" && !T.grupos.fruta.includes(x.k) && !/cozid|grelhad|assad|, cru/i.test(x.t);
  // compra do mês ou da semana: carne, fruta, verdura e pão francês começam na semana; ela muda item a item
  let lista = "mes";
  const SEMANAL = new Set([...T.grupos.proteina.filter(k => k !== "t488"), ...T.grupos.fruta, "t53", "t157"]);
  function quandoDe(k){ const x = s.compras.find(c => c.chave === "quando:" + k); return x ? x.nome : k.startsWith("meu:") ? "mes" : k.startsWith("livre:") ? (/or[eé]gano|sal\b|tempero/i.test(k) ? "mes" : "semana") : SEMANAL.has(k) ? "semana" : "mes"; }
  function itensCompra(){
    const q = {};
    refsDaFase().forEach(r => (r.opcoes || []).forEach((o, n) => { const dias = diasDe(r, n); if (dias) o.itens.forEach(i => { const x = i.ou ? i.ou[0] : i, k = x.livre ? "livre:" + x.n : x.a === "t408" ? "t410" : x.a; if (!q[k]) q[k] = { k, n: x.livre || !CRU[k] ? x.n : tabela[k].nome, t: (tabela[k] || { nome: "" }).nome, g: 0, livre: x.livre }; q[k].g += (x.g || 0) * dias * (quandoDe(k) === "mes" ? 30 / 7 : 1); q[k].por = Math.max(q[k].por || 0, x.g || 0); }); }));
    const peso = (g) => g >= 1000 ? `${String(Math.round(g / 100) / 10).replace(".", ",")} kg` : `${Math.round(g / 10) * 10 || Math.round(g)} g`;
    return Object.values(q).map(x => ({ chave: x.k, marca: temRotulo(x), g: x.por, nome: CRU[x.k] ? x.n.replace(/ (cozido|grelhado)$/, "") : x.k === "t488" ? "Ovos" : x.n, qtd: x.livre ? "à vontade" : x.k === "t488" ? `${Math.ceil(x.g / 50)} unidades` : CRU[x.k] ? `cerca de ${peso(x.g * CRU[x.k])} cru` : peso(x.g) }));
  }
  async function abrirCompras(){
    const b = db();
    if (b){ const { data, error } = await b.from("ritual_compras").select("*").eq("user_id", uid()).order("created_at"); if (error) return falhou(error); s.compras = data || [];
      const pr = await b.from("ritual_produtos").select("id, nome, marca").eq("user_id", uid()).eq("acabando", true); s.acabando = pr.data || []; }
    const feito = (k) => { const x = s.compras.find(c => c.chave === k); return !!(x && x.feito); };
    const pintar = () => {
      const naLista = (k) => quandoDe(k) === lista, meus = s.compras.filter(c => c.chave.startsWith("meu:") && naLista(c.chave)), li = (k, n, q, meu, marca) => `<div class="dt-compra"><button type="button" data-pega="${esc(k)}"><span class="dt-cq ${feito(k) ? "ok" : ""}"></span><span class="txt ${feito(k) ? "pego" : ""}">${esc(n)}<span class="sub">${esc(q || "")}${marcaDe(k) ? `${q ? " · " : ""}<b>${esc(marcaDe(k).marca || "")}</b>` : ""}</span></span></button><button type="button" class="pil" data-item="${esc(k)}" aria-label="Opções de ${esc(n)}">⋯</button>${meu ? `<button type="button" class="dt-tira" data-sai="${esc(k)}" aria-label="Tirar ${esc(n)}">✕</button>` : ""}</div>`;
      return `${topo(`pelo seu plano · ${lista === "mes" ? "30" : "7"} dias`, "Compras")}<div class="seg seg2"><button type="button" class="${lista === "mes" ? "on" : ""}" data-lista="mes">Do mês</button><button type="button" class="${lista === "semana" ? "on" : ""}" data-lista="semana">Da semana</button></div><div class="c dt-ref mt12">${itensCompra().filter(i => naLista(i.chave)).map(i => li(i.chave, i.nome, i.qtd, false, i.marca)).join("") || (meus.length || (lista === "mes" && s.acabando.length) ? "" : `<p class="vazio">Nada nesta lista.</p>`)}${lista === "mes" ? s.acabando.map(p => `<div class="dt-compra"><button type="button" data-repos="${p.id}"><span class="dt-cq"></span><span class="txt">${esc(p.nome)}<span class="sub">${esc(p.marca || "")}${p.marca ? " · " : ""}acabando</span></span></button></div>`).join("") : ""}${meus.map(c => li(c.chave, c.nome, "", true)).join("")}</div>
        ${refsDaFase().some(r => (r.opcoes || []).length > 1) ? `<button type="button" class="btn cont" data-dias>Quantos dias de cada opção</button>` : ""}
        <div class="add-linha"><input type="text" id="cmNovo" maxlength="60" placeholder="Adicionar item"><button type="button" class="btn mini" data-mais-item aria-label="Adicionar">+</button></div>
        ${s.compras.some(c => c.feito && naLista(c.chave)) ? `<button type="button" class="link-sair" data-limpa>Desmarcar tudo desta lista</button>` : ""}<p class="nota">O peso cru é aproximado. No ⋯ dá pra mudar de lista e comparar marcas.</p>`;
    };
    const t = abrirCheia(pintar(), async (e) => {
      const bt = e.target.closest("button"); if (!bt) return; const d = bt.dataset, des = () => { if (tela === t) t.querySelector(".miolo").innerHTML = pintar(); };
      const gravar = async (chave, nome, f) => {
        let x = s.compras.find(c => c.chave === chave);
        if (b){ const r = await b.from("ritual_compras").upsert({ user_id: uid(), chave, nome, feito: f }, { onConflict: "user_id,chave" }).select().single(); if (r.error) return falhou(r.error); }
        if (x) Object.assign(x, { feito: f, nome }); else s.compras.push({ chave, nome, feito: f }); des();
      };
      if (d.x != null) return fecharCheia();
      if (d.pega){ const x = s.compras.find(c => c.chave === d.pega), i = itensCompra().find(y => y.chave === d.pega); return gravar(d.pega, (x && x.nome) || (i && i.nome) || null, !feito(d.pega)); }
      if (d.dias != null) return folhaDias(des);
      if (d.lista){ lista = d.lista; return des(); }
      if (d.repos){ if (b){ const { error } = await b.from("ritual_produtos").update({ acabando: false }).eq("id", d.repos); if (error) return falhou(error); } s.acabando = s.acabando.filter(p => p.id !== d.repos); RL.avisar("Reposto ✓"); return des(); }
      if (d.item) return folhaItem(d.item, des, gravar);
      if (d.maisItem != null){ const n = t.querySelector("#cmNovo").value.trim(); if (!n) return; const k = "meu:" + Date.now(); await gravar(k, n, false); if (lista === "semana") await gravar("quando:" + k, "semana", false); return; }
      if (d.sai){ if (b){ const { error } = await b.from("ritual_compras").delete().eq("user_id", uid()).eq("chave", d.sai); if (error) return falhou(error); } s.compras = s.compras.filter(c => c.chave !== d.sai); return des(); }
      if (d.limpa != null){ if (b){ const { error } = await b.from("ritual_compras").update({ feito: false }).eq("user_id", uid()).in("chave", s.compras.filter(c => c.feito && quandoDe(c.chave) === lista).map(c => c.chave)); if (error) return falhou(error); } s.compras.forEach(c => { if (quandoDe(c.chave) === lista) c.feito = false; }); return des(); }
    });
  }

  function folhaItem(k, des, gravar){
    const i = itensCompra().find(y => y.chave === k), meu = s.compras.find(c => c.chave === k), q = quandoDe(k), outra = q === "mes" ? "semana" : "mes";
    RL.abrirFolha(`<h3>${esc((i && i.nome) || (meu && meu.nome) || "")}</h3><button type="button" class="op" data-k="muda"><span><b>Passar pra lista ${outra === "mes" ? "do mês" : "da semana"}</b><span class="s">${outra === "mes" ? "calcula 30 dias" : "calcula 7 dias"}</span></span><span class="seta">›</span></button>${i && i.marca ? `<button type="button" class="op" data-k="marca"><span><b>Marca</b><span class="s">escolher ou comparar rótulos</span></span><span class="seta">›</span></button>` : ""}<button type="button" class="link-sair" data-k="nao">Fechar</button>`, (f) => f.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-k]"); if (!b) return;
      if (b.dataset.k === "marca"){ RL.fecharFolha(); return folhaMarca(i, des); }
      if (b.dataset.k === "muda"){ await gravar("quando:" + k, outra, false); }
      RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela);
    }));
  }
  /* ---------------- marca da vez e comparador de rótulo ---------------- */
  function folhaMarca(item, des){
    const base = item.chave, um = (v) => String(Math.round(v * 10) / 10).replace(".", ","); let passo = "lista", nova = null;
    const lista = () => { const at = marcaDe(base), op = (id, n, a) => `<button type="button" class="op ${(at ? at.id : "") === id ? "on" : ""}" data-usa="${id}"><span><b>${esc(n)}</b><span class="s">${um(a.kcal)} kcal · ${um(a.prot)} g de proteína em 100 g</span></span></button>`;
      return `<h3>${esc(item.nome)}</h3><p class="ajuda">A marca escolhida vale pra conta do plano todo.</p><div class="dt-trocas">${s.meus.filter(a => a.base === base).map(a => op(a.id, a.marca || a.nome, a)).join("")}${tabela[base] ? op("", "Sem marca (valor médio)", tabela[base]) : ""}</div><button type="button" class="btn" data-k="outra">Achei outra marca</button><button type="button" class="link-sair" data-k="fechar">Fechar</button>`; };
    const form = () => { const c = (id, n, d) => `<label class="campo"><span>${n}</span><input type="text" inputmode="decimal" id="${id}" maxlength="6" placeholder="${d}"></label>`;
      return `<h3>Comparar outra marca</h3><p class="ajuda">Copie do rótulo, na porção que ele usar.</p><label class="campo"><span>Marca</span><input type="text" id="mkM" maxlength="40"></label><div class="duas">${c("mkP", "Porção (g)", "100")}${c("mkK", "Calorias", "0")}${c("mkPr", "Proteína (g)", "0")}${c("mkC", "Carboidrato (g)", "0")}${c("mkG", "Gordura (g)", "0")}</div><button type="button" class="btn" data-k="comparar">Comparar</button><button type="button" class="link-sair" data-k="voltar">Voltar</button>`; };
    const resultado = () => {
      const a = alimento(base), dk = (nova.kcal - a.kcal) / a.kcal, dp = nova.prot - a.prot, igual = Math.abs(dk) <= .1 && dp >= -Math.max(3, a.prot * .12), g = Math.round(item.g), eq = Math.round(g * a.kcal / nova.kcal);
      const l = (n, x, y) => `<tr><td>${n}</td><td>${um(x)}</td><td>${um(y)}</td></tr>`;
      return `<h3>${igual ? "Parecida ✓ Pode levar" : "É diferente da sua"}</h3><p class="ajuda">${igual ? "As calorias e a proteína ficam bem perto." : `${Math.abs(dk) > .1 ? `Tem ${Math.round(Math.abs(dk) * 100)}% ${dk > 0 ? "mais" : "menos"} calorias.` : "As calorias são parecidas."}${dp < -Math.max(3, a.prot * .12) ? " Tem menos proteína." : ""}${Math.abs(dk) > .1 ? ` Pra dar o mesmo, use ${eq} g no lugar de ${g} g.` : ""}`}</p>
        <table class="tb"><thead><tr><th>em 100 g</th><th>${esc(a.marca || "atual")}</th><th>${esc(nova.marca)}</th></tr></thead><tbody>${l("Calorias", a.kcal, nova.kcal)}${l("Proteína (g)", a.prot, nova.prot)}${l("Carboidrato (g)", a.carb, nova.carb)}${l("Gordura (g)", a.gord, nova.gord)}</tbody></table>
        <button type="button" class="btn mt12" data-k="levar">Vou levar esta</button><button type="button" class="link-sair" data-k="voltar">Só estava comparando</button>`;
    };
    async function usar(id){ // uma marca por vez
      const b = db();
      if (b){ let r = await b.from("ritual_alimentos").update({ atual: false }).eq("user_id", uid()).eq("base", base); if (!r.error && id) r = await b.from("ritual_alimentos").update({ atual: true }).eq("id", id); if (r.error){ falhou(r.error); return false; } }
      s.meus.forEach(a => { if (a.base === base) a.atual = a.id === id; }); return true;
    }
    RL.abrirFolha("", (f) => {
      const pinta = () => { f.innerHTML = `<div class="puxador"></div>` + (passo === "lista" ? lista() : passo === "form" ? form() : resultado()); }; pinta();
      f.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return; const k = b.dataset.k;
        if (k === "fechar"){ RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela); return; }
        if (b.dataset.usa != null){ if (await usar(b.dataset.usa)){ pinta(); des(); desenhar(); } return; }
        if (k === "outra"){ passo = "form"; return pinta(); }
        if (k === "voltar"){ passo = "lista"; return pinta(); }
        if (k === "comparar"){
          const v = (id) => num(f.querySelector("#" + id).value || "0"), p = v("mkP"), vs = [v("mkK"), v("mkPr"), v("mkC"), v("mkG")], marca = f.querySelector("#mkM").value.trim();
          if (!marca || !p || !vs[0] || vs.some(x => x == null)){ RL.avisar("Preenche marca, porção e calorias."); return; }
          const [kcal, prot, carb, gord] = vs.map(x => Math.round(x / p * 1000) / 10);
          if (kcal > 910 || prot > 100 || carb > 100 || gord > 100){ RL.avisar("Esses números não batem com a porção. Confere."); return; }
          nova = { nome: item.nome, marca, base, atual: false, kcal, prot, carb, gord }; passo = "resultado"; return pinta();
        }
        if (k === "levar"){
          b.disabled = true; const bb = db(); let a = Object.assign({}, nova);
          if (bb){ const r = await bb.from("ritual_alimentos").insert(nova).select().single(); if (r.error){ falhou(r.error); b.disabled = false; return; } a.id = r.data.id; } else a.id = "m" + Date.now();
          s.meus.push(a); if (!(await usar(a.id))){ b.disabled = false; return; }
          RL.fecharFolha(); document.body.classList.toggle("sem-rolagem", !!tela); RL.avisar(`${a.marca} agora é a marca da vez ✓`); des(); desenhar();
        }
      });
    });
  }

  /* ---------------- toques ---------------- */
  function desenhar(){ const raiz = el && el.querySelector(".dieta"); if (raiz) raiz.innerHTML = telaDia(); }
  async function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return; const d = b.dataset, ref = (id) => s.refs.find(r => r.id === id);
    if (d.dia){ const x = lerData(s.dia); x.setDate(x.getDate() + Number(d.dia)); const iso = RL.diaISO(x); if (iso > RL.diaISO()) return; s.dia = iso; s.abertas = {}; s.regs = []; s.desmarca = false; desenhar(); if (!(await carregarDia())) RL.avisar("Não consegui abrir esse dia."); s.desmarca = completo(); return desenhar(); }
    if (d.abre){ s.abertas[d.abre] = !s.abertas[d.abre]; return desenhar(); }
    if (d.escolha){ s.escolhas[d.escolha] = Number(d.v); return desenhar(); }
    if (d.prato){ const r = ref(d.prato), x = pratoDe(r); return window.RL_Prato.escolher(d.parte, x.p, x.b, () => { guardarPratos(); desenhar(); }); }
    if (d.comi){ b.disabled = true; const r = ref(d.comi); if (!(await registrar("plano", r, itensDe(r).map(x => x.item)))) b.disabled = false; return; }
    if (d.outras) return folhaOutras(ref(d.outras));
    if (d.todas != null){
      const faltam = refsDaFase().filter(r => !r.opcional && !regDe(r)); if (!confirm(`Registrar ${faltam.map(r => r.nome).join(", ")} como no plano? Depois dá pra mudar uma por uma.`)) return;
      b.disabled = true; for (const r of faltam) if (!(await registrar("plano", r, itensDe(r).map(x => x.item)))){ b.disabled = false; return; }
      return;
    }
    if (d.desfazer){ if (confirm("Desfazer este registro?")) desfazer(d.desfazer); return; }
    if (d.extra != null) return abrirMontar({ modo: "extra", ref: null, titulo: "Comi a mais", itens: [] });
    if (d.irMeta != null) return abrirMeta();
    if (d.irCompras != null) return abrirCompras();
  }

  window.RL_Dieta = {
    alimento,
    async render(container){
      el = container; const minha = ++vez; s.dia = RL.diaISO(); s.abertas = {}; s.escolhas = {};
      el.onclick = aoClicar;
      el.innerHTML = `<div class="dieta"><div class="cab"><small>&nbsp;</small><h2>Dieta</h2></div><p class="ajuda">Carregando…</p></div>`;
      const raiz = el.querySelector(".dieta"), ok = await carregar();
      if (minha !== vez || !raiz.isConnected) return;
      if (!ok){ raiz.innerHTML = `<div class="cab"><h2>Dieta</h2></div><div class="c em-breve"><b>Não consegui abrir agora</b>Confere a internet e tenta de novo.</div>`; return; }
      s.desmarca = completo();
      desenhar();
    },
    // Constância: meta de calorias do dia (mesma conta da aba)
    async metaKcal(){ s.dia = s.dia || RL.diaISO(); if (!s.refs.length && !(await carregar())) return null; return meta().kcal; },
    // Constância: registra como "comi esta" (opção do plano) todas as refeições que faltam naquele dia
    async todasFeitas(iso){
      const volta = s.dia; s.dia = iso; s.regs = [];
      try {
        if (!(await carregar())){ RL.avisar("Não consegui abrir agora."); return false; }
        const faltam = refsDaFase().filter(r => !r.opcional && !regDe(r)), b = db();
        for (const r of faltam){
          const its = itensDe(r).map(x => x.item), t = total(its), um = (v) => Math.round(v * 10) / 10;
          const linha = { user_id: uid(), data: iso, refeicao_id: r.id, nome: r.nome, tipo: "plano", itens: its, kcal: um(t.kcal), prot: um(t.prot), carb: um(t.carb), gord: um(t.gord) };
          if (b){ const { error } = await b.from("ritual_dieta_registros").upsert(linha, { onConflict: "user_id,data,refeicao_id" }); if (error) return falhou(error); }
          s.regs.push(linha);
        }
        s.desmarca = false; await marcarHoje();
        RL.avisar(faltam.length ? `${faltam.length === 1 ? "1 refeição registrada" : faltam.length + " refeições registradas"} ✓` : "Já estavam todas ✓");
        return true;
      } finally { s.dia = volta || RL.diaISO(); s.regs = []; }
    },
    // Constância: abre a aba Dieta já no dia escolhido
    async irPara(iso){ s.dia = iso; s.abertas = {}; s.regs = []; const raiz = el && el.querySelector(".dieta"); if (!raiz) return; if (!(await carregar())) return; s.desmarca = completo(); desenhar(); },
    async compras(){ s.dia = RL.diaISO(); if (await carregar()) abrirCompras(); else RL.avisar("Não consegui abrir agora."); },
    limpar(){ vez++; fecharCheia(); Object.assign(s, { acabando: [], refs: [], regs: [], meus: [], peso: null, compras: [], abertas: {}, escolhas: {} }); s.pratos = null; localStorage.removeItem(CHAVE_TROCAS); localStorage.removeItem(CHAVE_PRATOS); }
  };
})();
