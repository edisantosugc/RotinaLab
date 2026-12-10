/* =========================================================================
   RotinaLab — Meu Plano do ano (dentro de "Mais"): metas de treino e cardio,
   ritmo que falta, mês a mês e atalho pra figurinha.
   Conta os dias marcados no Hoje, igual ao card do Hoje.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL;
  const ANO = 2027;
  const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  let el = null, vez = 0, tipo = "treino";
  const s = { plano: null, dias: { treino: [], cardio: [] } };
  const db = () => (RL.estado.usuario ? RL.db : null);
  const meta = (t) => (s.plano && s.plano[t === "treino" ? "meta_treinos" : "meta_cardios"]) || 0;
  const nome = (t, n) => t === "treino" ? (n === 1 ? "treino" : "treinos") : (n === 1 ? "cardio" : "cardios");

  async function carregar(){
    const b = db();
    if (!b){
      if (!s.plano){ s.plano = { meta_treinos: 240, meta_cardios: 300 }; const d = (m, n) => Array.from({ length: n }, (_, i) => `${ANO}-0${m}-${String(i + 1).padStart(2, "0")}`); s.dias = { treino: [...d(1, 20), ...d(2, 19)], cardio: [...d(1, 25), ...d(2, 22)] }; }
      return true;
    }
    const uid = RL.estado.usuario.id;
    const [p, its] = await Promise.all([
      b.from("ritual_plano").select("*").eq("user_id", uid).eq("ano", ANO).maybeSingle(),
      b.from("ritual_rotina_itens").select("id, tipo").eq("user_id", uid).eq("ativo", true).in("tipo", ["treino", "cardio"])
    ]);
    if (p.error || its.error) return false;
    s.plano = p.data || null; s.dias = { treino: [], cardio: [] };
    const doTipo = {}; (its.data || []).forEach(i => { doTipo[i.id] = i.tipo; });
    if (Object.keys(doTipo).length){
      const { data, error } = await b.from("ritual_rotina_marcas").select("item_id, data").eq("user_id", uid).in("item_id", Object.keys(doTipo)).gte("data", `${ANO}-01-01`).lte("data", `${ANO}-12-31`);
      if (error) return false;
      ["treino", "cardio"].forEach(t => { s.dias[t] = Array.from(new Set((data || []).filter(m => doTipo[m.item_id] === t).map(m => m.data))); });
    }
    return true;
  }

  // quantos por semana faltam pra chegar na meta
  function ritmo(t){
    const m = meta(t), falta = m - s.dias[t].length;
    if (!m) return "";
    if (falta <= 0) return `Meta de ${nome(t, 2)} batida!`;
    const hoje = new Date(), ini = new Date(ANO, 0, 1), de = hoje < ini ? ini : hoje, dias = Math.round((new Date(ANO, 11, 31) - new Date(de.getFullYear(), de.getMonth(), de.getDate())) / 864e5) + 1;
    if (dias <= 0) return `Faltaram ${falta} ${nome(t, falta)}.`;
    const porSemana = falta / (dias / 7);
    if (porSemana > 7) return `Faltam ${falta} ${nome(t, falta)} em ${dias} dias. Se precisar, ajuste a meta.`;
    return `Faltam ${falta} ${nome(t, falta)}: uns ${String(Math.round(porSemana * 10) / 10).replace(".", ",")} por semana.`;
  }

  function desenhar(){
    const raiz = el && el.querySelector(".plano-tela"); if (!raiz) return;
    const antes = new Date().getFullYear() < ANO;
    const barra = (t, n, prim) => { const m = meta(t), f = s.dias[t].length; return m ? `<div class="linha2 ${prim ? "" : "mt12"}"><b>${n}</b><span>${f} de ${m} dias</span></div><div class="barra"><i style="width:${Math.min(100, Math.max(1, Math.round(f / m * 100)))}%"></i></div><span class="sub">${ritmo(t)}</span>` : ""; };
    const porMes = Array(12).fill(0); s.dias[tipo].forEach(d => { porMes[Number(d.slice(5, 7)) - 1]++; });
    const n = s.dias.treino.length;
    raiz.innerHTML = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button>
      <div class="cab com-pil"><div><small>metas do ano</small><h2>Meu Plano ${ANO}</h2></div><button type="button" class="pil" data-metas>editar metas</button></div>
      ${meta("treino") || meta("cardio") ? `<div class="c">${barra("treino", "Treinos", true)}${barra("cardio", "Cardios", !meta("treino"))}${antes ? `<span class="sub mt8">Começa a contar em 1º de janeiro de ${ANO}.</span>` : ""}</div>` : `<div class="c em-breve"><b>Sem metas ainda</b>Toque em "editar metas" pra escolher.</div>`}
      <div class="c"><div class="seg seg2"><button type="button" data-tipo="treino" class="${tipo === "treino" ? "on" : ""}">Treinos</button><button type="button" data-tipo="cardio" class="${tipo === "cardio" ? "on" : ""}">Cardios</button></div>
        <div class="pl-mes">${porMes.map((v, i) => `<div aria-label="${MESES[i]}: ${v}"><b>${v || ""}</b><i class="${v ? "f" : ""}" style="height:${v ? Math.max(4, v / 31 * 80) : 3}px"></i><span>${MESES[i][0].toUpperCase()}</span></div>`).join("")}</div></div>
      <button type="button" class="btn" data-figurinha>Figurinha pro Story</button>`;
    raiz.querySelector("[data-figurinha]").dataset.figurinha = n ? `treino ${n}${meta("treino") ? ` de ${meta("treino")}` : ""}` : "";
  }

  function folhaMetas(){
    const f = { treino: meta("treino") || 240, cardio: meta("cardio") || 300 };
    const linha = (t, n) => `<div class="meta"><span class="txt"><b>${n}</b><span class="s">dias no ano</span></span><span class="num"><button type="button" data-m="${t}" data-d="-10" aria-label="Menos">−</button><b>${f[t]}</b><button type="button" data-m="${t}" data-d="10" aria-label="Mais">+</button></span></div>`;
    const html = () => `<div class="puxador"></div><h3>Metas de ${ANO}</h3><p class="ajuda">Pode mudar quando quiser. O que você já fez continua contando.</p>${linha("treino", "Treinos")}${linha("cardio", "Cardios")}<button type="button" class="btn" data-ok>Salvar</button><button type="button" class="link-sair" data-cancelar>Cancelar</button>`;
    RL.abrirFolha("", (folha) => {
      folha.innerHTML = html();
      folha.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.cancelar != null) return RL.fecharFolha();
        if (b.dataset.m){ f[b.dataset.m] = Math.max(10, Math.min(365, (b.dataset.d > 0 && f[b.dataset.m] >= 360) ? 365 : f[b.dataset.m] === 365 ? 360 : f[b.dataset.m] + Number(b.dataset.d))); folha.innerHTML = html(); return; }
        if (b.dataset.ok != null){
          const campos = { meta_treinos: f.treino, meta_cardios: f.cardio }, bb = db();
          b.disabled = true;
          if (bb){
            const { data, error } = await bb.from("ritual_plano").upsert(Object.assign({ user_id: RL.estado.usuario.id, ano: ANO }, campos), { onConflict: "user_id,ano" }).select().single();
            if (error){ console.error(error); RL.avisar("Não deu pra salvar. Confere a internet."); b.disabled = false; return; }
            s.plano = data;
          } else s.plano = Object.assign({}, s.plano, campos);
          RL.fecharFolha(); RL.avisar("Metas salvas ✓"); desenhar();
        }
      });
    });
  }

  window.RL_Plano = {
    async render(container){
      el = container; const minha = ++vez;
      el.innerHTML = `<div class="plano-tela"><p class="ajuda">Carregando…</p></div>`;
      const raiz = el.querySelector(".plano-tela"); window.scrollTo(0, 0);
      el.onclick = (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.mais != null) return RL.abrirAba("mais");
        if (d.metas != null) return folhaMetas();
        if (d.tipo){ tipo = d.tipo; return desenhar(); }
        if (d.figurinha != null && window.RL_Figurinhas) return window.RL_Figurinhas.abrirPlano(d.figurinha);
      };
      const ok = await carregar();
      if (minha !== vez || !raiz.isConnected) return;
      if (!ok){ raiz.innerHTML = `<button type="button" class="voltar-lista" data-mais>‹ Mais</button><div class="c em-breve"><b>Não consegui abrir agora</b>Confere a internet e tenta de novo.</div>`; return; }
      desenhar();
    }
  };
})();
