/* =========================================================================
   RotinaLab — leitor da planilha de treino em PDF (modelo Tay Training).
   Lê pelo lugar de cada texto na página, por regra, sem IA e sem mandar o
   arquivo pra lugar nenhum. O que ficar em dúvida volta marcado pra conferir.
   Recebe as páginas como listas de { x, y, l, t } (y de cima pra baixo).
   ========================================================================= */
(function(raiz){
  "use strict";
  const SERIE = /^(\d+)\s*[xX×]\s*(.+)$/, DESC = /^(\d+)\s*(min|seg)/i, SEMANA = /^semana\s*(\d+)/i, TREINO = /^treino\s*(\d+)/i;
  const DIA = { segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6, domingo: 0 };
  const simples = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const limpo = (t) => String(t).replace(/\s+/g, " ").replace(/\s*\+\s*/g, " + ").trim();

  // junta pedaços da mesma linha que estão colados (o PDF parte "Agachamento" e "Frontal")
  function juntar(itens){
    const l = itens.filter(i => i.t.trim()).map(i => Object.assign({}, i, { t: i.t.trim() })).sort((a, b) => a.y - b.y || a.x - b.x), r = [];
    for (const i of l){ const a = r.find(k => Math.abs(k.y - i.y) < 2.5 && i.x - (k.x + k.l) < 9 && i.x - (k.x + k.l) > -3); if (a){ a.t += " " + i.t; a.l = i.x + i.l - a.x; } else r.push(i); }
    return r;
  }
  const lerSerie = (t) => {
    const m = t.match(SERIE); if (!m) return null;
    const s = { series: Number(m[1]) }, seg = m[2].match(/^(\d+)\s*(seg|s\b|")/i), min = m[2].match(/^(\d+)\s*min/i);
    if (seg) s.tempo_seg = Number(seg[1]); else if (min) s.tempo_seg = Number(min[1]) * 60; else s.reps = m[2].replace(/\s*\+\s*/g, "+").replace(/\s+/g, " ").trim();
    return s;
  };
  const lerDescanso = (t) => { const m = t.match(DESC); return m ? Number(m[1]) * (/min/i.test(m[2]) ? 60 : 1) : null; };

  function lerCronograma(itens, avisos){
    const cab = itens.filter(i => SEMANA.test(i.t)); if (!cab.length) return null;
    const cols = cab.map(c => ({ n: Number(c.t.match(SEMANA)[1]), x: c.x + c.l / 2 })).sort((a, b) => a.n - b.n), semanas = cols.map(() => ({}));
    itens.filter(i => simples(i.t) in DIA).forEach(d => {
      itens.filter(i => Math.abs(i.y - d.y) < 6 && i.x > d.x + d.l).forEach(i => {
        const c = cols.reduce((m, k, n) => Math.abs(k.x - (i.x + i.l / 2)) < Math.abs(cols[m].x - (i.x + i.l / 2)) ? n : m, 0), m = i.t.match(TREINO);
        if (m) semanas[c][String(DIA[simples(d.t)])] = "T" + m[1];
      });
    });
    if (semanas.some(s => !Object.keys(s).length)) avisos.push("Tem semana sem nenhum treino no cronograma.");
    return { semanas };
  }

  function lerTreino(codigo, nome, itens){
    const duvidas = [], cab = itens.find(i => /^exerc[ií]cio/i.test(i.t)); if (!cab) return null;
    const corpo = itens.filter(i => i.y > cab.y + 4 && !/tay training|personal on|cref|taytraining|^on-?line$|^-+$/i.test(i.t)), series = corpo.filter(i => SERIE.test(i.t));
    if (!series.length) return null;
    const xs = Math.min(...series.map(i => i.x)), desc = corpo.filter(i => DESC.test(i.t) && i.x > xs + 20), xd = desc.length ? Math.max(...desc.map(i => i.x + i.l)) : xs + 80;
    let exs = corpo.filter(i => i.x < cab.x + 60 && !SERIE.test(i.t) && i.x + i.l < xs + 4);
    const rot = corpo.filter(i => !exs.includes(i) && i.x > cab.x + 60 && i.x < xs && !SERIE.test(i.t)), inst = corpo.filter(i => i.x > xd);

    // grupos: um espaço maior entre linhas separa os blocos
    exs.sort((a, b) => a.y - b.y); const g = [];
    exs.forEach((e, n) => { if (!n || e.y - exs[n - 1].y > 19) g.push({ ex: [] }); g[g.length - 1].ex.push(e); });
    const faixa = (b) => [b.ex[0].y - 9, b.ex[b.ex.length - 1].y + 9], meio = (b) => { const f = faixa(b); return (f[0] + f[1]) / 2; };
    const perto = (y) => g.reduce((m, b) => { const f = faixa(b), d = y < f[0] ? f[0] - y : y > f[1] ? y - f[1] : 0, k = d * 1000 + Math.abs(y - meio(b)); return k < m.k ? { k, b } : m; }, { k: Infinity, b: null }).b;
    g.forEach(b => { b.rot = []; b.ser = []; b.desc = []; b.inst = []; });
    rot.forEach(i => perto(i.y).rot.push(i)); series.forEach(i => perto(i.y).ser.push(i)); desc.forEach(i => perto(i.y).desc.push(i));
    // grupo sem nome de bloco e sem descanso é continuação do anterior (linha mais alta da tabela)
    for (let n = g.length - 1; n > 0; n--) if (!g[n].rot.length && !g[n].desc.length){ ["ex", "ser", "inst"].forEach(k => { g[n - 1][k] = g[n - 1][k].concat(g[n][k]); }); g.splice(n, 1); }
    inst.sort((a, b) => a.y - b.y).forEach((i, n) => { const ant = inst[n - 1]; i.dono = ant && i.y - ant.y < 16 ? ant.dono : perto(i.y); i.dono.inst.push(i); });

    const blocos = g.map((b, n) => {
      // nome que quebra em duas linhas termina com "+"
      const nomes = []; b.ex.forEach(e => { const a = nomes[nomes.length - 1]; if (a && (/[+,/]$/.test(a.t) || /^[+(]/.test(e.t) || /^(c\/|com |de |e )/.test(e.t))) a.t += " " + e.t, a.y2 = e.y; else nomes.push({ t: e.t, y: e.y, y2: e.y }); });
      b.ser.sort((x, y) => x.y - y.y); const titulo = limpo(b.rot.sort((x, y) => x.y - y.y).map(i => i.t).join(" ")) || `Bloco ${n + 1}`, uma = b.ser.length === 1;
      const bloco = { nome: titulo, descanso_seg: b.desc.length ? lerDescanso(b.desc[0].t) : 60, tipo: "circuito", exercicios: [] }, txt = limpo(b.inst.map(i => i.t).join(" ")).replace(/ \+ /g, " + ");
      if (txt) bloco.instrucao = txt;
      if (!b.rot.length) duvidas.push([n, null, "sem nome de bloco na planilha"]);
      if (!b.desc.length) duvidas.push([n, null, "sem descanso na planilha, coloquei 1 min"]);
      if (b.desc.length > 1) duvidas.push([n, null, "mais de um descanso no mesmo bloco"]);
      const casado = b.ser.length === nomes.length;
      nomes.forEach((e, k) => {
        const i = uma ? b.ser[0] : casado ? b.ser[k] : b.ser.slice().sort((x, y) => Math.abs(x.y - (e.y + e.y2) / 2) - Math.abs(y.y - (e.y + e.y2) / 2))[0], s = i && lerSerie(i.t);
        bloco.exercicios.push(Object.assign({ nome: limpo(e.t) }, s || { series: 3, reps: "10" }));
        if (!s) duvidas.push([n, k, "não achei as séries"]); else if (!uma && !casado) duvidas.push([n, k, "confere as séries"]);
      });
      // Tabata: "20/10" ou "8 rodadas" no nome ou na instrução do bloco
      const tudo = titulo + " " + txt, tb = /tabata/i.test(tudo);
      if (tb){ const m = tudo.match(/(\d+)\s*(?:seg|s|")?\s*[\/x]\s*(\d+)/i), r = tudo.match(/(\d+)\s*(?:rodadas|rounds|vezes|voltas|series|séries)/i); bloco.tipo = "tabata"; bloco.tabata = { faz: m ? Number(m[1]) : 20, descansa: m ? Number(m[2]) : 10, rodadas: r ? Number(r[1]) : 8 }; duvidas.push([n, null, "Tabata: confere os tempos"]); }
      return bloco;
    });
    return { codigo, nome, blocos, duvidas };
  }

  function ler(paginas){
    const avisos = [], treinos = []; let cronograma = null, nome = "", modalidade = "";
    paginas.forEach(p => {
      const it = juntar(p), ini = it.filter(i => TREINO.test(i.t) && i.x < 260 && it.some(k => /^exerc[ií]cio/i.test(k.t) && k.y > i.y && k.y - i.y < 60)).sort((a, b) => a.y - b.y), fim1 = ini.length ? ini[0].y - 12 : 1e9, topo = it.filter(i => i.y < fim1);
      if (!cronograma) cronograma = lerCronograma(topo, avisos);
      topo.forEach(i => { const m = i.t.match(/^m[eê]s\s*(\d+)/i); if (m && !nome) nome = "Mês " + m[1].padStart(2, "0"); const c = i.t.match(/\b(casa|academia)\b/i); if (c && !modalidade) modalidade = c[1][0].toUpperCase() + c[1].slice(1).toLowerCase(); });
      ini.forEach((t, n) => {
        const ate = ini[n + 1] ? ini[n + 1].y - 12 : 1e9, num = t.t.match(TREINO)[1], linha = it.filter(i => Math.abs(i.y - t.y) < 4).sort((a, b) => a.x - b.x).map(i => i.t).join(" ");
        const foco = limpo(linha.replace(TREINO, "").replace(/^[\s–—-]+/, "")), r = lerTreino("T" + num, `Treino ${num}${foco ? " · " + foco : ""}`, it.filter(i => i.y > t.y + 4 && i.y < ate));
        if (r) treinos.push(r); else avisos.push(`Não consegui ler o Treino ${num}.`);
      });
    });
    if (!cronograma) avisos.push("Não achei o cronograma das semanas.");
    else { const usados = new Set(cronograma.semanas.flatMap(s => Object.values(s))); usados.forEach(c => { if (!treinos.some(t => t.codigo === c)) avisos.push(`O cronograma pede o Treino ${c.slice(1)}, mas ele não está na planilha.`); }); }
    return { nome: [nome, modalidade].filter(Boolean).join(" · ") || "Programa novo", cronograma, treinos, avisos };
  }
  raiz.RL_LeitorPlanilha = { ler };
})(typeof window !== "undefined" ? window : globalThis);
