/* =========================================================================
   RotinaLab — aba Hoje: a rotina do dia por Manhã / Dia / Noite.
   Marcar como feito, contador de água, itens seus (adicionar, editar,
   reordenar, apagar), "N de N feitos", dias seguidos e o Plano do ano.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL;
  const esc = RL.esc;
  const ANO_PLANO = 2027;
  const PERIODOS = [["manha", "Manhã"], ["dia", "Dia"], ["noite", "Noite"]];
  const DIAS_CURTOS = ["D", "S", "T", "Q", "Q", "S", "S"];
  const IDEIAS = ["Passeio com o pet", "Duolingo", "Leitura", "LinkedIn", "Alongamento"];

  let el = null;
  const s = { itens: [], feitos: new Set(), datasComMarca: new Set(), treinoDesde: null, agua: 0, aguaPilha: [], aguaExtras: [], plano: null, treinosAno: 0, cardiosAno: 0, passos: { manha: 0, noite: 0 }, editando: false, carregado: false };
  const db = () => (RL.estado.usuario ? RL.db : null);
  const hoje = () => RL.diaISO();

  /* ---------------- carregar ---------------- */
  async function carregar(){
    const b = db();
    if (!b){ // prévia local: exemplos genéricos, nada é salvo
      if (!s.carregado){
        s.itens = [
          { id: "1", nome: "Treino do dia", periodo: "manha", tipo: "treino", dias: [1, 2, 3, 4, 5], ordem: 1 },
          { id: "2", nome: "Cardio", periodo: "manha", tipo: "cardio", dias: [0, 1, 2, 3, 4, 5, 6], ordem: 2 },
          { id: "3", nome: "Skincare da manhã", periodo: "manha", tipo: "skincare_manha", dias: [0, 1, 2, 3, 4, 5, 6], ordem: 3 },
          { id: "4", nome: "Refeições", periodo: "dia", tipo: "refeicoes", dias: [0, 1, 2, 3, 4, 5, 6], ordem: 1 },
          { id: "5", nome: "Dormir às 23:00", periodo: "noite", tipo: "sono", horario: "23:00", dias: [0, 1, 2, 3, 4, 5, 6], ordem: 1 }
        ];
        s.plano = { meta_treinos: 240, meta_cardios: 300 };
      }
      s.carregado = true; return;
    }
    const uid = RL.estado.usuario.id;
    const desde = new Date(); desde.setDate(desde.getDate() - 90);
    const [itens, marcas, agua, plano, passos, progs, saude] = await Promise.all([
      b.from("ritual_rotina_itens").select("*").eq("user_id", uid).eq("ativo", true).order("ordem"),
      b.from("ritual_rotina_marcas").select("item_id, data").eq("user_id", uid).gte("data", RL.diaISO(desde)),
      b.from("ritual_agua").select("ml, copos, extras").eq("user_id", uid).eq("data", hoje()).maybeSingle(),
      b.from("ritual_plano").select("*").eq("user_id", uid).eq("ano", ANO_PLANO).maybeSingle(),
      b.from("ritual_skincare_passos").select("periodo").eq("user_id", uid),
      b.from("ritual_programas").select("inicio, fim").eq("user_id", uid).gte("fim", hoje()).order("inicio"),
      b.from("ritual_saude").select("passos, kcal, atualizado").eq("user_id", uid).eq("data", hoje()).maybeSingle()
    ]);
    s.itens = itens.data || []; s.saude = saude.data || null;
    // programa de treino que ainda não começou: o treino só entra na conta a partir do início
    const pg = (progs.data || [])[0]; s.treinoDesde = pg && pg.inicio > hoje() ? pg.inicio : null;
    const ms = marcas.data || [];
    s.feitos = new Set(ms.filter(m => m.data === hoje()).map(m => m.item_id));
    s.datasComMarca = new Set(ms.map(m => m.data));
    s.agua = window.RL_Agua.mlDe(agua.data); s.aguaPilha = []; s.aguaExtras = (agua.data && agua.data.extras) || [];
    s.plano = plano.data || null;
    s.passos = { manha: 0, noite: 0 };
    (passos.data || []).forEach(p => { s.passos[p.periodo] = (s.passos[p.periodo] || 0) + 1; });
    // treinos do ano do plano (contam a partir de 1º de janeiro)
    s.treinosAno = 0; s.cardiosAno = 0;
    if (s.plano && new Date().getFullYear() >= ANO_PLANO){
      // dias do ano com o item marcado (treino e cardio contam separados)
      const diasDoTipo = async (tipo) => {
        const ids = s.itens.filter(i => i.tipo === tipo).map(i => i.id);
        if (!ids.length) return 0;
        const { data } = await b.from("ritual_rotina_marcas").select("data").eq("user_id", uid).in("item_id", ids).gte("data", `${ANO_PLANO}-01-01`).lte("data", `${ANO_PLANO}-12-31`);
        return new Set((data || []).map(m => m.data)).size;
      };
      [s.treinosAno, s.cardiosAno] = await Promise.all([diasDoTipo("treino"), diasDoTipo("cardio")]);
    }
    s.carregado = true;
  }

  /* ---------------- contas ---------------- */
  const diaSemana = () => new Date().getDay();
  const itensDeHoje = () => s.itens.filter(i => (i.dias || []).includes(diaSemana()));
  function diasSeguidos(){
    const d = new Date();
    if (!s.datasComMarca.has(RL.diaISO(d))) d.setDate(d.getDate() - 1); // hoje ainda pode ser marcado
    let n = 0;
    while (s.datasComMarca.has(RL.diaISO(d))){ n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function saudacao(){
    const h = new Date().getHours();
    const nome = RL.estado.perfil && RL.estado.perfil.como_chamar;
    return (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + (nome ? `, ${esc(nome)}` : "");
  }
  function subtitulo(it){
    if (it.detalhe && it.tipo !== "banho") return esc(it.detalhe);
    if (it.tipo === "treino" && s.treinoDesde) return s.feitos.has(it.id) ? "treino feito" : "treinou? toque pra marcar";
    if (it.tipo === "banho" && s.cabelo) return "cabelo: " + esc(s.cabelo);
    if (it.tipo === "skincare_manha") return s.passos.manha ? `${s.passos.manha} passos` : "falta montar os passos";
    if (it.tipo === "skincare_noite") return s.passos.noite ? `${s.passos.noite} passos` : "falta montar os passos";
    return "";
  }

  /* ---------------- desenhar ---------------- */
  function desenhar(){
    const doDia = itensDeHoje();
    const conta = doDia.filter(i => !(i.tipo === "treino" && s.treinoDesde && !s.feitos.has(i.id)));
    const total = conta.length, feitos = conta.filter(i => s.feitos.has(i.id)).length;
    const seq = diasSeguidos();
    const data = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    let plano = "";
    if (s.plano && (s.plano.meta_treinos || s.plano.meta_cardios)){
      const antes = new Date().getFullYear() < ANO_PLANO;
      const linha = (nome, feitos, meta, primeira) => {
        if (!meta) return "";
        const pct = Math.min(100, Math.round(feitos / meta * 100));
        return `<div class="linha2 ${primeira ? "" : "mt12"}"><span>${nome}</span><b>${feitos} de ${meta} dias</b></div><div class="barra"><i style="width:${Math.max(pct, 1)}%"></i></div>`;
      };
      plano = `<div class="c plano-mini"><p class="secao" style="margin:0 0 6px">Plano ${ANO_PLANO}</p>${linha("Treinos", s.treinosAno, s.plano.meta_treinos, true)}${linha("Cardios", s.cardiosAno, s.plano.meta_cardios, !s.plano.meta_treinos)}${antes ? `<span class="sub">começa em 1º de janeiro de ${ANO_PLANO}</span>` : ""}</div>`;
    }
    const linhaItem = (it, i, lista) => {
      const ok = s.feitos.has(it.id);
      const fora = !(it.dias || []).includes(diaSemana());
      if (s.editando){
        return `<div class="item-hoje ${fora ? "fora" : ""}"><span class="txt"><span>${esc(it.nome)}</span><span class="sub">${resumoDias(it.dias)}${it.horario ? " · " + esc(it.horario) : ""}</span></span>
          <button type="button" class="x" data-mover="${it.id}" data-d="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button><button type="button" class="x" data-mover="${it.id}" data-d="1" ${i === lista.length - 1 ? "disabled" : ""} aria-label="Descer">↓</button><button type="button" class="x" data-editar="${it.id}" aria-label="Editar">✎</button></div>`;
      }
      return `<button type="button" class="item-hoje ${ok ? "feito" : ""}" data-marcar="${it.id}"><span class="ck ${ok ? "ok" : ""}"></span><span class="txt"><span class="nome">${esc(it.nome)}${it.tipo === "livre" ? '<span class="meu">meu</span>' : ""}</span>${subtitulo(it) ? `<span class="sub">${subtitulo(it)}</span>` : ""}</span>${it.horario ? `<span class="hora">${esc(it.horario)}</span>` : ""}</button>`;
    };
    const A = window.RL_Agua, pct = Math.min(100, s.agua / A.meta() * 100);
    const agua = `<div class="item-hoje agua-linha"><div class="ag-topo"><span class="txt"><span>Água</span><span class="sub">${A.mil(s.agua)} de ${A.mil(A.meta())} ml</span></span>${s.aguaPilha.length ? `<button type="button" class="pil ag-desf" data-agua-desfazer>desfazer</button>` : ""}<button type="button" class="pil" data-agua-ajustes aria-label="Ajustes da água">⚙</button></div>
      <div class="barra"><i style="width:${Math.max(pct, s.agua ? 2 : 0)}%"></i></div><span class="sub">${A.falta(s.agua, s.aguaExtras)}</span>${A.botoes("agua-mais", s.aguaExtras)}</div>`;

    const secoes = PERIODOS.map(([per, nome]) => {
      const lista = (s.editando ? s.itens : doDia).filter(i => i.periodo === per).sort((a, b) => a.ordem - b.ordem);
      const temAgua = per === "dia" && !s.editando;
      if (!lista.length && !temAgua) return "";
      return `<p class="secao">${nome}</p><div class="c lista-hoje">${lista.map((it, i) => linhaItem(it, i, lista)).join("")}${temAgua ? agua : ""}</div>`;
    }).join("");

    el.innerHTML = `
      <div class="cab"><small>${data}</small><h2>${saudacao()}</h2></div>
      <div class="hoje-resumo"><span class="pilula">${feitos} de ${total} feitos</span>${seq >= 2 ? `<span class="seq">${seq} dias seguidos</span>` : ""}</div>
      ${s.faltaSono ? `<button type="button" class="op" data-dormiu><span><b>Como você dormiu?</b><span class="s">conta em 10 segundos</span></span><span class="seta">›</span></button>` : ""}
      ${s.saude ? `<div class="c sd-hoje"><span><b>${window.RL_Saude.num(s.saude.passos)}</b><small>passos</small></span><span><b>${window.RL_Saude.num(s.saude.kcal)}</b><small>kcal em movimento</small></span></div>` : ""}
      ${plano}
      ${s.editando ? `<p class="ajuda">Use ↑ ↓ pra reordenar e ✎ pra mudar nome, horário, dias ou apagar. Itens que não são de hoje aparecem mais claros.</p>` : ""}
      ${secoes || `<div class="c em-breve"><b>Sua rotina está vazia</b>Adicione o primeiro item.</div>`}
      ${s.editando ? "" : `<button type="button" class="btn" data-fechar-dia>Fechar o dia</button>`}
      <button type="button" class="btn cont mt8" data-novo>+ Adicionar item à rotina</button>
      <button type="button" class="link-sair" data-editar-rotina>${s.editando ? "Concluir edição" : "Editar rotina"}</button>`;
  }
  const resumoDias = (dias) => {
    const d = (dias || []).slice().sort();
    if (d.length === 7) return "todos os dias";
    if (d.join() === "1,2,3,4,5") return "seg a sex";
    if (d.join() === "0,6") return "fim de semana";
    return d.map(i => ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][i]).join(", ") || "nenhum dia";
  };

  /* ---------------- ações ---------------- */
  async function marcar(id){
    const ok = s.feitos.has(id);
    if (ok) s.feitos.delete(id); else s.feitos.add(id);
    // dias seguidos: hoje conta se tiver pelo menos uma marca
    if (s.feitos.size) s.datasComMarca.add(hoje()); else s.datasComMarca.delete(hoje());
    desenhar();
    const b = db(); if (!b) return;
    const r = ok
      ? await b.from("ritual_rotina_marcas").delete().eq("item_id", id).eq("data", hoje())
      : await b.from("ritual_rotina_marcas").insert({ item_id: id, data: hoje() });
    if (r.error){ RL.avisar("Não deu pra salvar. Confere a internet."); await carregar(); desenhar(); }
  }
  // soma o copo/garrafa escolhido; "desfazer" tira o último que ela somou
  async function mudarAgua(ml){
    if (!ml) return;
    const antes = s.agua; s.agua = Math.max(0, s.agua + ml);
    if (ml > 0) s.aguaPilha.push(ml); desenhar();
    if (!(await window.RL_Agua.gravar(hoje(), s.agua))){ s.agua = antes; desenhar(); }
  }
  async function mover(id, d){
    const it = s.itens.find(i => i.id === id);
    const lista = s.itens.filter(i => i.periodo === it.periodo).sort((a, b) => a.ordem - b.ordem);
    const i = lista.indexOf(it), j = i + d;
    if (j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    lista.forEach((x, k) => { x.ordem = k + 1; });
    desenhar();
    const b = db(); if (b) await Promise.all(lista.map(x => b.from("ritual_rotina_itens").update({ ordem: x.ordem }).eq("id", x.id)));
  }

  /* ---------------- adicionar / editar item ---------------- */
  function abrirFormulario(item){
    const f = item ? { nome: item.nome, periodo: item.periodo, horario: item.horario || "", dias: (item.dias || []).slice() }
                   : { nome: "", periodo: "manha", horario: "", dias: [0, 1, 2, 3, 4, 5, 6] };
    const modo = () => f.dias.length === 7 ? "todos" : f.dias.slice().sort().join() === "1,2,3,4,5" ? "semana" : "escolher";
    let escolher = modo() === "escolher";
    const html = () => `
      <h3>${item ? "Editar item" : "Novo item da rotina"}</h3>
      <p class="ajuda">${item ? "" : "Seu, do jeito que quiser. Dá pra editar, reordenar e apagar depois."}</p>
      <label class="campo"><span>Nome</span><input type="text" id="fiNome" value="${esc(f.nome)}" placeholder="ex.: Passeio com o pet" maxlength="80"></label>
      ${item ? "" : `<div class="chips ideias">${IDEIAS.map(n => `<button type="button" class="chip" data-ideia="${esc(n)}">${n}</button>`).join("")}</div>`}
      <div class="campo"><span>Período</span><div class="seg">${PERIODOS.map(([p, n]) => `<button type="button" class="${f.periodo === p ? "on" : ""}" data-periodo="${p}">${n}</button>`).join("")}</div></div>
      <label class="campo"><span>Horário (opcional)</span><input type="time" id="fiHora" value="${esc(f.horario)}"></label>
      <div class="campo"><span>Repetir</span><div class="chips">
        <button type="button" class="chip ${modo() === "todos" && !escolher ? "on" : ""}" data-repetir="todos">Todos os dias</button>
        <button type="button" class="chip ${modo() === "semana" && !escolher ? "on" : ""}" data-repetir="semana">Seg a sex</button>
        <button type="button" class="chip ${escolher ? "on" : ""}" data-repetir="escolher">Escolher dias</button></div>
        ${escolher ? `<div class="dias-escolha">${DIAS_CURTOS.map((n, i) => `<button type="button" class="${f.dias.includes(i) ? "on" : ""}" data-dia-esc="${i}">${n}</button>`).join("")}</div>` : ""}</div>
      <button type="button" class="btn" data-salvar>${item ? "Salvar" : "Salvar item"}</button>
      ${item ? `<button type="button" class="link-sair perigo" data-apagar>Apagar este item</button>` : ""}
      <button type="button" class="link-sair" data-fechar>Cancelar</button>`;
    RL.abrirFolha(html(), (folha) => {
      const redesenhar = () => { f.nome = folha.querySelector("#fiNome").value; f.horario = folha.querySelector("#fiHora").value; folha.innerHTML = `<div class="puxador"></div>` + html(); };
      folha.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return;
        const d = b.dataset;
        if (d.fechar != null){ RL.fecharFolha(); return; }
        if (d.ideia){ folha.querySelector("#fiNome").value = d.ideia; return; }
        if (d.periodo){ f.periodo = d.periodo; redesenhar(); return; }
        if (d.repetir){
          if (d.repetir === "todos"){ f.dias = [0, 1, 2, 3, 4, 5, 6]; escolher = false; }
          if (d.repetir === "semana"){ f.dias = [1, 2, 3, 4, 5]; escolher = false; }
          if (d.repetir === "escolher") escolher = true;
          redesenhar(); return;
        }
        if (d.diaEsc != null){
          const i = Number(d.diaEsc);
          f.dias = f.dias.includes(i) ? f.dias.filter(x => x !== i) : f.dias.concat(i);
          redesenhar(); return;
        }
        if (d.apagar != null){
          if (!confirm(`Apagar "${item.nome}" da rotina? As marcações antigas dele também somem.`)) return;
          const bb = db(); if (bb) await bb.from("ritual_rotina_itens").delete().eq("id", item.id);
          s.itens = s.itens.filter(i => i.id !== item.id);
          RL.fecharFolha(); desenhar(); return;
        }
        if (d.salvar != null){
          f.nome = folha.querySelector("#fiNome").value.trim();
          f.horario = folha.querySelector("#fiHora").value;
          if (!f.nome){ RL.avisar("Dá um nome pro item."); return; }
          if (!f.dias.length){ RL.avisar("Escolhe pelo menos um dia."); return; }
          const campos = { nome: f.nome, periodo: f.periodo, horario: f.horario || null, dias: f.dias.slice().sort() };
          const bb = db();
          if (item){
            if (bb){ const { error } = await bb.from("ritual_rotina_itens").update(campos).eq("id", item.id); if (error){ RL.avisar("Não deu pra salvar."); return; } }
            Object.assign(item, campos);
          } else {
            const ordem = s.itens.filter(i => i.periodo === f.periodo).reduce((m, i) => Math.max(m, i.ordem || 0), 0) + 1;
            const novo = Object.assign({ tipo: "livre", ordem }, campos);
            if (bb){
              const { data, error } = await bb.from("ritual_rotina_itens").insert(novo).select().single();
              if (error){ RL.avisar("Não deu pra salvar."); return; }
              s.itens.push(data);
            } else s.itens.push(Object.assign({ id: "n" + Date.now() }, novo));
          }
          RL.fecharFolha(); desenhar();
        }
      });
    });
  }

  async function aoClicar(e){
    const b = e.target.closest("button"); if (!b || !el.contains(b)) return;
    const d = b.dataset;
    if (d.marcar) return marcar(d.marcar);
    if (d.aguaMais === "novo"){ const l = await window.RL_Agua.novoDoDia(s.aguaExtras, hoje()); if (l && await window.RL_Agua.gravar(hoje(), s.agua, l)){ s.aguaExtras = l; desenhar(); } return; }
    if (d.aguaMais) return mudarAgua(window.RL_Agua.quanto(d.aguaMais, s.aguaExtras));
    if (d.aguaDesfazer != null){ const v = s.aguaPilha.pop(); return v ? mudarAgua(-v) : null; }
    if (d.aguaAjustes != null) return window.RL_Agua.abrirAjustes(desenhar);
    if (d.mover) return mover(d.mover, Number(d.d));
    if (d.editar) return abrirFormulario(s.itens.find(i => i.id === d.editar));
    if (d.dormiu != null) return window.RL_Noite.abrirManha(s.faltaSono);
    if (d.fecharDia != null) return window.RL_Lembrete && window.RL_Lembrete.abrirDia();
    if (d.novo != null) return abrirFormulario(null);
    if (d.editarRotina != null){ s.editando = !s.editando; desenhar(); }
  }

  window.RL_Hoje = {
    async render(container){
      el = container;
      el.onclick = aoClicar;
      el.innerHTML = `<div class="cab"><small>&nbsp;</small><h2>${saudacao()}</h2></div><p class="ajuda">Carregando…</p>`;
      s.editando = false;
      await carregar();
      if (el === container && document.body.contains(el)) desenhar();
      if (window.RL_Noite) window.RL_Noite.faltaOntem().then(d => { s.faltaSono = d; if (d && el === container && el.querySelector(".hoje-resumo")) desenhar(); }).catch(() => {});
      // o cabelo do dia chega depois, sem atrasar a tela
      if (window.RL_Cuidados && RL.estado.usuario) window.RL_Cuidados.resumo().then(t => { s.cabelo = t; if (el === container && el.querySelector(".hoje-resumo")) desenhar(); }).catch(() => {});
    }
  };
})();
