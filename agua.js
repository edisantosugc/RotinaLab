/* =========================================================================
   RotinaLab — água em ml. Meta do dia e os copos/garrafas dela (nome + ml),
   usados no Hoje, no "Fechar o dia" e na Constância.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  const PADRAO = [{ nome: "Copo Life (Case)", ml: 1180 }];
  const db = () => (RL.estado.usuario ? RL.db : null), uid = () => RL.estado.usuario.id, perfil = () => RL.estado.perfil || {};
  const mil = (n) => Math.round(n).toLocaleString("pt-BR");
  const meta = () => Number(perfil().agua_meta_ml) || 3000;
  const recipientes = () => { const r = perfil().agua_recipientes; return Array.isArray(r) && r.length ? r.filter(x => x && x.ml > 0) : PADRAO; };
  // linha antiga (só copos) conta 250 ml por copo
  const mlDe = (linha) => !linha ? 0 : linha.ml != null ? Number(linha.ml) : Number(linha.copos || 0) * 250;

  // copos/garrafas do dia: os do dia (que ela adicionou só pra aquele dia) + os de sempre
  const doDia = (extras) => (Array.isArray(extras) ? extras.filter(x => x && x.ml > 0) : []).concat(recipientes());
  // "mais 1½ copo Life ou 3 garrafas de 600" (pela garrafa do dia, se tiver)
  function falta(ml, extras){
    const r = meta() - ml; if (r <= 0) return "Meta de água do dia batida ✓";
    // conta em meios (2½ copos); sobra de golinho (até 15% do copo) não vira mais meio
    const meios = (x) => { const n = Math.max(1, Math.ceil(r / x.ml * 2 - 0.3)); return `${Math.floor(n / 2) || ""}${n % 2 ? "½" : ""}`; };
    const ops = doDia(extras).slice(0, 2).map(x => `${meios(x)} × ${esc(x.nome)}`);
    return `Falta ${mil(r)} ml: ${ops.join(" ou ")}.`;
  }
  async function ler(iso){
    const b = db(); if (!b) return 0;
    const { data } = await b.from("ritual_agua").select("ml, copos, extras").eq("user_id", uid()).eq("data", iso).maybeSingle();
    return { ml: mlDe(data), extras: (data && data.extras) || [] };
  }
  // extras: só quando mudou a lista do dia (senão fica como está)
  async function gravar(iso, ml, extras){
    const b = db(); if (!b) return true;
    ml = Math.max(0, Math.min(15000, Math.round(ml)));
    const linha = { user_id: uid(), data: iso, ml, copos: Math.round(ml / 250) }; if (extras) linha.extras = extras;
    const { error } = await b.from("ritual_agua").upsert(linha, { onConflict: "user_id,data" });
    if (error){ console.error(error); RL.avisar("Não deu pra salvar a água."); return false; }
    return true;
  }
  // botões: os de sempre + os do dia + "Outro copo ou garrafa" (fica só naquele dia)
  const botoes = (att, extras) => `<div class="ag-recip">${doDia(extras).map((x, i) => `<button type="button" data-${att}="${i}"><b>+ ${esc(x.nome)}</b><small>${mil(x.ml)} ml</small></button>`).join("")}<button type="button" data-${att}="novo"><b>+ Outro</b><small>copo ou garrafa de hoje</small></button></div>`;
  const quanto = (v, extras) => (doDia(extras)[Number(v)] || {}).ml || null;
  // pergunta: copo ou garrafa? quantos ml? Devolve a lista do dia nova (ou null se cancelou)
  function novoDoDia(extras, iso){
    return new Promise((ok) => {
      let tipo = "Garrafa", feito = false;
      const dia = iso === RL.diaISO() ? "hoje" : "esse dia";
      const html = () => `<h3>Onde você está bebendo ${dia}?</h3><p class="ajuda">Vira um botão só ${dia === "hoje" ? "de hoje" : "desse dia"}. No outro dia volta o seu de sempre.</p>
        <div class="campo"><span>É</span><div class="chips">${["Copo", "Garrafa"].map(t => `<button type="button" class="chip ${tipo === t ? "on" : ""}" data-nt="${t}">${t}</button>`).join("")}</div></div>
        <label class="campo"><span>Quantos ml tem</span><input type="number" inputmode="numeric" id="agNovoMl" min="50" max="5000" placeholder="ex.: 600"></label>
        <button type="button" class="btn" data-nok>Adicionar</button><button type="button" class="link-sair" data-nx>Cancelar</button>`;
      RL.abrirFolha(html(), (f) => {
        f.addEventListener("click", (e) => {
          const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
          if (d.nt){ const v = f.querySelector("#agNovoMl").value; tipo = d.nt; f.innerHTML = `<div class="puxador"></div>` + html(); f.querySelector("#agNovoMl").value = v; return; }
          if (d.nx != null){ RL.fecharFolha(); return; }
          if (d.nok != null){
            const ml = Math.round(Number(f.querySelector("#agNovoMl").value));
            if (!(ml >= 50 && ml <= 5000)){ RL.avisar("Coloque quantos ml (entre 50 e 5000)."); return; }
            feito = true; RL.fecharFolha(); ok((extras || []).filter(x => !(x.nome === `${tipo} ${mil(ml)} ml`)).concat({ nome: `${tipo} ${mil(ml)} ml`, ml }));
          }
        });
        f.querySelector("#agNovoMl").focus();
        // folha fechada tocando fora = cancelou
        const v = document.getElementById("folhaVeu"); new MutationObserver((_, o) => { if (!document.body.contains(v)){ o.disconnect(); if (!feito) ok(null); } }).observe(document.body, { childList: true });
      });
    });
  }

  /* ---------------- ajustes: meta e copos/garrafas ---------------- */
  function abrirAjustes(aoMudar){
    let lista = recipientes().map(x => Object.assign({}, x)), m = meta();
    const html = () => `<h3>Água</h3><p class="ajuda">A meta do dia e os copos ou garrafas que você usa. O app faz a conta de quantos faltam.</p>
      <div class="campo"><span>Meta do dia</span><div class="num"><button type="button" data-am="-250" aria-label="Menos">−</button><b>${mil(m)} ml</b><button type="button" data-am="250" aria-label="Mais">+</button></div></div>
      <p class="sub">${lista.filter(x => x.ml > 0).slice(0, 2).map(x => `${(Math.round(m / x.ml * 10) / 10).toLocaleString("pt-BR")} × ${esc(x.nome || "sem nome")}`).join(" · ")}</p>
      <p class="secao">Seus de sempre</p>
      <div class="c">${lista.map((x, i) => `<div class="ag-linha"><input type="text" data-an="${i}" value="${esc(x.nome)}" maxlength="40" aria-label="Nome"><input type="number" inputmode="numeric" data-aml="${i}" value="${x.ml}" min="50" max="5000" aria-label="ml"><span class="sub">ml</span><button type="button" class="x" data-ax="${i}" aria-label="Apagar">✕</button></div>`).join("")}
      <button type="button" class="link-sair sem-mt" data-anovo>+ Adicionar copo ou garrafa</button></div>
      <p class="nota">Estes aparecem todo dia. Copo ou garrafa de um dia só: use “+ Outro” na água do dia.</p>
      <button type="button" class="btn" data-asalvar>Salvar</button><button type="button" class="link-sair" data-afechar>Cancelar</button>`;
    RL.abrirFolha(html(), (f) => {
      const ler = () => { f.querySelectorAll("[data-an]").forEach(e => { lista[e.dataset.an].nome = e.value; }); f.querySelectorAll("[data-aml]").forEach(e => { lista[e.dataset.aml].ml = Number(e.value); }); };
      const re = () => { ler(); f.innerHTML = `<div class="puxador"></div>` + html(); };
      f.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
        if (d.afechar != null) return RL.fecharFolha();
        if (d.am){ m = Math.max(500, Math.min(8000, m + Number(d.am))); return re(); }
        if (d.ax){ ler(); lista.splice(Number(d.ax), 1); f.innerHTML = `<div class="puxador"></div>` + html(); return; }
        if (d.anovo != null){ ler(); lista.push({ nome: "", ml: 500 }); f.innerHTML = `<div class="puxador"></div>` + html(); const n = f.querySelectorAll("[data-an]"); n[n.length - 1].focus(); return; }
        if (d.asalvar != null){
          ler(); const l = lista.map(x => ({ nome: String(x.nome || "").trim(), ml: Math.round(Number(x.ml)) })).filter(x => x.nome && x.ml >= 50 && x.ml <= 5000);
          if (!l.length){ RL.avisar("Deixe pelo menos um copo ou garrafa, com nome e ml."); return; }
          b.disabled = true;
          const ok = db() ? await RL.salvarPerfil({ agua_meta_ml: m, agua_recipientes: l }) : (RL.estado.perfil = Object.assign({}, perfil(), { agua_meta_ml: m, agua_recipientes: l }), true);
          if (!ok){ b.disabled = false; return; }
          RL.fecharFolha(); RL.avisar("Água salva ✓"); if (aoMudar) aoMudar();
        }
      });
    });
  }

  window.RL_Agua = { meta, recipientes, doDia, mlDe, falta, ler, gravar, botoes, quanto, novoDoDia, abrirAjustes, mil };
})();
