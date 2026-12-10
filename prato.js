/* =========================================================================
   RotinaLab — montar o prato por partes: carbo, feijão, proteína (tipo e
   preparo), legumes, salada e gordura. Os gramas saem por regra a partir do
   plano: quem tem mais caloria vem em menos quantidade.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc;
  // [código, nome, rótulo de unidade opcional (g => texto)]
  const CARBO = [["t3", "Arroz branco"], ["t1", "Arroz integral"], ["t91", "Batata cozida"], ["x10", "Purê de batata"], ["t88", "Batata-doce"], ["x2", "Macarrão"], ["t129", "Mandioca"], ["t533", "Cuscuz"], ["t93", "Batata frita"], ["t86", "Mandioquinha"], ["t102", "Cará"], ["t136", "Nhoque"]];
  const FEIJAO = [["t561", "Feijão carioca"], ["t567", "Feijão preto"], ["t563", "Feijão fradinho"]];
  const PROTEINA = [
    ["Frango", [["t410", "Peito grelhado"], ["t408", "Peito desfiado ou cozido"], ["t398", "Coxa cozida, sem pele"], ["t413", "Sobrecoxa assada, sem pele"], ["t401", "Filé à milanesa"]]],
    ["Carne de vaca", [["t377", "Patinho grelhado"], ["t326", "Carne moída"], ["t371", "Carne de panela (músculo)"], ["t328", "Carne de panela (acém)"], ["t351", "Coxão mole"], ["t363", "Lagarto"], ["t346", "Contrafilé grelhado"], ["t368", "Maminha grelhada"]]],
    ["Porco", [["t432", "Lombo assado"], ["t435", "Pernil assado"], ["t429", "Bisteca grelhada"], ["t430", "Costela assada"]]],
    ["Peixe", [["x11", "Tilápia grelhada"], ["t301", "Merluza assada"], ["t308", "Pescada frita"], ["t317", "Salmão grelhado"], ["t318", "Sardinha assada"], ["t277", "Atum em lata"], ["t284", "Camarão cozido"]]],
    ["Ovos", [["t488", "Cozidos ou mexidos sem óleo"], ["t490", "Fritos"]]]
  ];
  const LEGUMES = [["t109", "Cenoura"], ["t100", "Brócolis"], ["t70", "Abobrinha"], ["t64", "Abóbora"], ["t112", "Chuchu"], ["t118", "Couve-flor"], ["t97", "Beterraba"], ["t95", "Berinjela"], ["t116", "Couve refogada"], ["t120", "Espinafre refogado"], ["t162", "Vagem"], ["t147", "Quiabo"]];
  const SALADA = [["t78", "Alface"], ["t157", "Tomate"], ["t142", "Pepino"], ["t152", "Rúcula"], ["t75", "Agrião"], ["t149", "Repolho"], ["t110", "Cenoura ralada"], ["t98", "Beterraba ralada"], ["t107", "Cebola"], ["t139", "Palmito"]];
  const GORDURA = [["t260", "Azeite"], ["t261", "Manteiga"], ["t272", "Óleo"], ["x9", "Maionese light"]];
  const PARTES = [["carbo", "Carbo"], ["feijao", "Feijão"], ["proteina", "Proteína"], ["legumes", "Legumes"], ["salada", "Salada"], ["gordura", "Azeite"]];
  const VARIOS = { legumes: 1, salada: 1 };
  const alim = (id) => window.RL_Dieta.alimento(id);
  const red = (g) => g < 20 ? Math.max(1, Math.round(g)) : Math.round(g / 5) * 5;

  // reconhece o prato do plano: uma opção que tem arroz e frango entre as escolhas
  function base(opcao){
    const acha = (id) => { for (const i of opcao.itens || []){ const x = (i.ou || [i]).find(k => k.a === id); if (x) return x.g; } return null; };
    const arroz = acha("t3"), frango = acha("t410");
    return arroz && frango ? { arroz, frango, feijao: acha("t561") || 100, azeite: acha("t260") || 5 } : null;
  }
  function gramas(parte, id, b){
    const a = alim(id); if (!a) return 100;
    if (parte === "carbo") return red(alim("t3").kcal * b.arroz / a.kcal);
    if (parte === "feijao") return b.feijao;
    if (parte === "legumes") return 80;
    if (parte === "salada") return 50;
    if (parte === "gordura") return id === "x9" ? 12 : b.azeite;
    if (id === "t488" || id === "t490") return 100; // 2 ovos
    // mesma caloria do frango do plano, sem passar de 25% a mais em peso
    return Math.min(red(b.frango * 1.25), red(alim("t410").kcal * b.frango / a.kcal));
  }
  const inicial = (b) => ({ carbo: [item("carbo", "t3", "Arroz branco", b)], feijao: [item("feijao", "t561", "Feijão carioca", b)], proteina: [item("proteina", "t410", "Frango, peito grelhado", b)], legumes: [], salada: [], gordura: [item("gordura", "t260", "Azeite", b)] });
  function item(parte, id, n, b){ const g = gramas(parte, id, b), i = { n, a: id, g }; if ((id === "t488" || id === "t490") && g === 100) i.q = "2 ovos"; return i; }
  const itens = (p) => PARTES.flatMap(([k]) => p[k] || []);
  const qtd = (i) => i.q || `${i.g} g`;

  function linhas(refId, p){
    return PARTES.map(([k, nome]) => { const l = p[k] || []; return `<button type="button" class="pr-l" data-prato="${esc(refId)}" data-parte="${k}"><span class="pr-k">${nome}</span><span class="pr-v">${l.length ? l.map(i => `${esc(i.n)} · ${qtd(i)}`).join("<br>") : `<em>${k === "legumes" || k === "salada" ? "qual foi?" : "sem"}</em>`}</span><span class="seta">›</span></button>`; }).join("");
  }
  // folha de escolha de uma parte do prato
  function escolher(parte, p, b, pronto){
    let sel = (p[parte] || []).map(i => Object.assign({}, i)), tipo = parte === "proteina" ? Math.max(0, PROTEINA.findIndex(([, l]) => sel[0] && l.some(x => x[0] === sel[0].a))) : 0;
    const nomeP = (PARTES.find(x => x[0] === parte) || [])[1], varios = !!VARIOS[parte];
    const lista = () => parte === "proteina" ? PROTEINA[tipo][1] : { carbo: CARBO, feijao: FEIJAO, legumes: LEGUMES, salada: SALADA, gordura: GORDURA }[parte];
    const kcal = (i) => Math.round(alim(i.a).kcal * i.g / 100);
    const html = () => `<div class="puxador"></div><h3>${varios ? `${nomeP}: o que foi?` : `Qual foi ${parte === "proteina" || parte === "gordura" ? "a" : "o"} ${parte === "gordura" ? "gordura" : nomeP.toLowerCase()}?`}</h3>${varios ? `<p class="ajuda">Pode marcar mais de um.</p>` : ""}
      ${parte === "proteina" ? `<div class="chips mb12">${PROTEINA.map(([n], i) => `<button type="button" class="chip ${i === tipo ? "on" : ""}" data-tipo="${i}">${n}</button>`).join("")}</div>` : ""}
      <div class="${parte === "proteina" ? "pr-ops" : "chips"} mb12">${lista().filter(x => alim(x[0])).map(([id, n]) => { const on = sel.some(i => i.a === id); return parte === "proteina" ? `<button type="button" class="op ${on ? "on" : ""}" data-id="${id}"><span><b>${esc(n)}</b><span class="s">${id === "t488" || id === "t490" ? "2 ovos" : gramas(parte, id, b) + " g"} · ${Math.round(alim(id).prot * gramas(parte, id, b) / 100)} g de proteína</span></span></button>` : `<button type="button" class="chip ${on ? "on" : ""}" data-id="${id}">${esc(n)}</button>`; }).join("")}</div>
      ${sel.length ? `<div class="c dt-ref">${sel.map((i, k) => `<div class="dt-al"><span>${esc(i.n)}<span class="sub">${kcal(i)} kcal</span></span><span class="num"><button type="button" data-g="${k}" data-d="-1" aria-label="Menos">−</button><b class="cd-int">${i.g} g</b><button type="button" data-g="${k}" data-d="1" aria-label="Mais">+</button></span></div>`).join("")}</div>` : ""}
      <button type="button" class="btn" data-ok>Pronto</button>${sel.length ? `<button type="button" class="link-sair" data-sem>Não comi ${varios ? "nenhum" : "hoje"}</button>` : ""}`;
    RL.abrirFolha("", (f) => {
      const pinta = () => { const y = f.scrollTop; f.innerHTML = html(); f.scrollTop = y; }; pinta();
      f.addEventListener("click", (e) => {
        const bt = e.target.closest("button"); if (!bt) return; const d = bt.dataset;
        if (d.tipo){ tipo = Number(d.tipo); return pinta(); }
        if (d.id){
          const n = lista().find(x => x[0] === d.id)[1], nome = parte === "proteina" && ["Frango", "Porco", "Ovos"].includes(PROTEINA[tipo][0]) ? `${PROTEINA[tipo][0]}, ${n[0].toLowerCase()}${n.slice(1)}` : n;
          if (sel.some(i => i.a === d.id)) sel = varios ? sel.filter(i => i.a !== d.id) : sel; else sel = (varios ? sel : []).concat(item(parte, d.id, nome, b));
          return pinta();
        }
        if (d.g){ const i = sel[d.g], s = i.g < 20 ? 1 : i.g < 60 ? 5 : 10; i.g = Math.max(1, Math.min(800, i.g + Number(d.d) * s)); delete i.q; return pinta(); }
        if (d.sem != null) sel = [];
        if (d.ok != null || d.sem != null){ p[parte] = sel; RL.fecharFolha(); pronto(); }
      });
    });
  }
  window.RL_Prato = { base, inicial, itens, linhas, escolher };
})();
