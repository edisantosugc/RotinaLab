/* =========================================================================
   RotinaLab — figurinhas: símbolos, prontas e o motor que desenha em PNG com
   fundo transparente. Tudo desenho próprio. A tela fica em figurinhas.js.
   ========================================================================= */
(function(){
"use strict";
// Símbolos próprios, caixa 64x64: [nome, traços, preenchidos]
const SIMB={
 peso:["Peso",["M22 32H42","M16 20V44","M22 16V48","M42 16V48","M48 20V44","M10 28V36","M54 28V36"]],
 agacha:["Agachamento",["M6 21H58","M12 13V29","M52 13V29","M32 24V38","M32 25L22 29L19 21","M32 25L42 29L45 21","M32 38L17 40L20 56H14","M32 38L47 40L44 56H50"],["c32 12 5"]],
 inferior:["Inferiores",["M28 18V35","M28 35L46 36V56H53","M28 35L22 54H6","M28 21L18 28L27 33"],["c28 9 5"]],
 superior:["Superiores",["M6 10H58","M12 3V17","M52 3V17","M32 33L19 29V10","M32 33L45 29V10","M32 33V46","M32 46L24 60","M32 46L40 60"],["c32 23 5"]],
 core:["Abdominal",["M45 31L11 47","M44 32V48H54","M11 47L7 42","M4 54H60"],["c52 25 5"]],
 hiit:["HIIT",["o32 37 21","M27 6H37","M32 6V16","M48 19L52 15"],["M35 23L23 40H31L29 52L41 35H33Z"]],
 bike:["Bike",["o15 43 11","o49 43 11","M15 43L25 25H42L49 43","M25 25L32 43L42 25","M15 43H32","M42 25L40 17H47","M21 22H29"]],
 corrida:["Corrida",["M37 20L29 35","M29 35L41 41L37 57","M29 35L23 47H9","M37 20L46 29L55 25","M37 20L25 20L18 29"],["c42 10 5"]],
 cardio:["Cardio",["M32 55C10 40 6 28 10 19C15 9 28 10 32 20C36 10 49 9 54 19C58 28 54 40 32 55Z","M11 33H23L28 24L35 42L40 33H53"]],
 agua:["Água",["M18 10H46L42 56H22Z","M20 30C26 25 31 35 37 30C40 28 42 28 44 30"]],
 skincare:["Skincare",["M20 28H44V52C44 55 42 57 39 57H25C22 57 20 55 20 52Z","M27 28V20H37V28","M32 20V10H42V14","M27 40H37"]],
 cafe:["Café",["M12 28H44V42C44 50 38 54 31 54H25C18 54 12 50 12 42Z","M44 32H49C57 32 57 44 49 44H44","M22 20C19 16 25 14 22 9","M33 20C30 16 36 14 33 9"]],
 cha:["Chá",["M12 24H44V46C44 51 41 54 36 54H20C15 54 12 51 12 46Z","M44 30H49C57 30 57 44 49 44H44","M28 24V36","M23 36H33V45H23Z","M28 17C25 13 31 11 28 7"]],
 filme:["Filme",["M9 27H55V55H9Z","M9 27L7 17L51 8L53 18Z","M20 14L25 23","M34 11L39 20"],["M28 35L39 41L28 47Z"]],
 trabalho:["Trabalho",["M14 14H50V42H14Z","M6 51H58","M24 32L29 27L24 22","M33 33H40"]],
 gravar:["Gravação",["M8 20H20L25 13H39L44 20H56V52H8Z","o32 35 10"]],
 meta:["Meta batida",["M20 8H44V24C44 34 38 39 32 39C26 39 20 34 20 24Z","M20 13H10C10 24 14 28 21 28","M44 13H54C54 24 50 28 43 28","M32 39V50","M21 56H43","M25 50H39"]],
 sol:["Bom dia",["o32 34 12","M32 8V14","M32 54V60","M6 34H12","M52 34H58","M14 16L18 20","M50 16L46 20","M14 52L18 48","M50 52L46 48"]],
 lua:["Boa noite",["M44 42A22 22 0 1 1 28 10A18 18 0 0 0 44 42Z","M48 12V20","M44 16H52"]],
 bateria:["Sem bateria",["M8 22H50V44H8Z","M56 29V37"],["M13 27H18V39H13Z"]],
 celular:["Celular",["M20 6H44V58H20Z","M29 52H35"]],
 casa:["Casa",["M8 32L32 10L56 32","M14 28V56H50V28","M27 56V40H37V56"]],
 presente:["Presente",["M10 26H54V36H10Z","M14 36V56H50V36","M32 26V56","M32 26C20 26 18 12 26 12C31 12 32 20 32 26C32 20 33 12 38 12C46 12 44 26 32 26Z"]]
};

// Motor das figurinhas: devolve sempre um canvas com FUNDO TRANSPARENTE.
// Desenhos e composições próprios. SIMB (símbolos) vem de simbolos.js.

// Estilo: [nome, letra da frase, letra do destaque, quanto o destaque cresce, jeito]
const COMBOS = [
  ["Deco + cursiva", ["500", "Quicksand"], ["400", "Sacramento"], 2.3, ""],
  ["Classic + assinatura", ["500", "Instrument Sans"], ["400", "Alex Brush"], 2.1, ""],
  ["Revista", ["400", "Nothing You Could Do"], ["400", "Abril Fatface"], 1.9, ""],
  ["Tarja", ["600", "Quicksand"], ["700", "Instrument Sans"], 1.15, "tarja"],
  ["Forte", ["400", "Sacramento"], ["400", "Anton"], 1.5, "maiuscula"],
  ["Fofa", ["500", "Quicksand"], ["400", "Pacifico"], 1.75, ""],
  ["Gordinha", ["500", "Quicksand"], ["400", "Titan One"], 1.6, ""],
  ["Retrô", ["400", "Nothing You Could Do"], ["400", "Shrikhand"], 1.8, ""],
  ["Fina + grossa", ["400", "Quicksand"], ["700", "Quicksand"], 1, ""],
  ["Recado", ["700", "Amatic SC"], ["400", "Caveat Brush"], 1.15, ""],
  ["Vazada", ["400", "Sacramento"], ["400", "Titan One"], 1.35, "vazada"],
  ["Eco", ["500", "Quicksand"], ["400", "Shrikhand"], 1.6, "eco"],
  ["Máquina", ["400", "Special Elite"], ["400", "Anton"], 1.5, ""]
].concat([["só Classic", "600", "Instrument Sans"], ["só Deco", "700", "Quicksand"], ["só cursiva", "700", "Dancing Script"], ["só assinatura", "400", "Alex Brush"], ["só manuscrita", "700", "Caveat"], ["só elegante", "italic 700", "Playfair Display"], ["só gordinha", "400", "Titan One"], ["só máquina", "400", "Special Elite"]]
  .map(([n, p, f]) => [n, [p, f], [p, f], 1, "uma"]));
const estilo = (nome) => COMBOS.findIndex(c => c[0] === nome);

const CORES = [["Branco", "#FFFFFF"], ["Preto", "#1C1C1C"], ["Rosa", "#F25CA8"], ["Rosa claro", "#FFC2DC"], ["Vermelho", "#E5383B"], ["Coral", "#FF8A66"], ["Laranja", "#DF7900"], ["Amarelo", "#FFE066"], ["Verde", "#5DBB63"], ["Verde-água", "#8EDBD0"], ["Azul-claro", "#8EC5FF"], ["Azul", "#081886"], ["Lilás", "#C6A5FF"], ["Roxo", "#7B4BD6"], ["Bege", "#E9D8C3"], ["Dourado", "#AD8855"]];

const CORACAO = "M32 55C10 40 6 28 10 19C15 9 28 10 32 20C36 10 49 9 54 19C58 28 54 40 32 55Z", BRILHO = "M32 4C34 24 40 30 60 32C40 34 34 40 32 60C30 40 24 34 4 32C24 30 30 24 32 4Z";
const lum = (c) => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114; };
const oposta = (c) => lum(c) > 150 ? "#1C1C1C" : "#FFFFFF";
const forma = (d) => { const p = new Path2D(); if (d[0] === "c" || d[0] === "o"){ const [a, b, r] = d.slice(1).split(" ").map(Number); p.arc(a, b, r, 0, 7); return p; } return new Path2D(d); };
// "*palavra*" marca o destaque
const ler = (f) => { const pal = [], dest = []; let d = false; f.split(/\s+/).forEach(p => { if (p[0] === "*"){ d = true; p = p.slice(1); } let fim = false; if (p.endsWith("*")){ fim = true; p = p.slice(0, -1); } if (d) dest.push(pal.length); pal.push(p); if (fim) d = false; }); return [pal.join(" "), dest]; };

function simbolo(x, k, px, py, t, cor, ct){
  const [, tr, ch = []] = SIMB[k], e = t / 64;
  x.save(); x.translate(px, py); x.scale(e, e); x.lineCap = x.lineJoin = "round";
  const passe = (c, g) => { x.strokeStyle = x.fillStyle = c; x.lineWidth = 3 + g; tr.forEach(d => x.stroke(forma(d))); ch.forEach(d => { const f = forma(d); x.fill(f); if (g){ x.lineWidth = g; x.stroke(f); x.lineWidth = 3 + g; } }); };
  if (ct) passe(ct, 18 / e);
  passe(cor, 0); x.restore();
}
function carimbo(x, d, px, py, t, cor, ct){ const f = forma(d), e = t / 64; x.save(); x.translate(px, py); x.scale(e, e); x.lineJoin = "round"; if (ct){ x.strokeStyle = ct; x.lineWidth = 18 / e; x.stroke(f); } x.fillStyle = cor; x.fill(f); x.restore(); }
function traco(x, desenhar, cor, larg, ct){ x.save(); x.lineCap = x.lineJoin = "round"; if (ct){ x.strokeStyle = ct; x.lineWidth = larg + 16; x.beginPath(); desenhar(); x.stroke(); } x.strokeStyle = cor; x.lineWidth = larg; x.beginPath(); desenhar(); x.stroke(); x.restore(); }

// enfeites que ocupam lugar próprio (sublinhado e circulado acompanham a palavra)
const soltos = (o) => (o.enf || []).filter(k => k !== "sublinha" && k !== "circula");
const tamEnf = (o, t, k) => Math.max(48, Math.min(120, t * .6)) * ((o.tam && o.tam[k]) || 1);
// reserva espaço em cima, embaixo e dos lados pros enfeites que ela posicionou
function margens(o, m){
  const de = (l) => soltos(o).filter(k => (o.lugar || {})[k] === l), alt = (l) => de(l).length ? Math.max(...de(l).map(k => tamEnf(o, m.t, k))) * 1.25 : 0, lado = (l) => de(l).reduce((s, k) => s + tamEnf(o, m.t, k) * 1.3, 0);
  m.cima = alt("cima"); m.baixo = alt("baixo"); m.h += m.cima + m.baixo; m.antes = lado("antes"); m.w += 2 * Math.max(m.antes, lado("depois"));
  return m;
}
// monta as linhas: cada trecho (normal ou destaque) quebra separado, com a sua letra
function montar(x, o, larg, alt){
  const [, A, B, cresce, jeito] = COMBOS[o.estilo], seg = [];
  o.frase.split(/\s+/).forEach((p, i) => { const d = jeito !== "uma" && o.dest.includes(i), u = seg[seg.length - 1]; if (u && u.d === d) u.p.push(p); else seg.push({ d, p: [p] }); });
  const esp = o.esp || 0, barra = o.linhas ? 1 : o.letra == null ? 1 : o.letra;
  // tudo numa linha só, misturando as letras
  const reta = () => {
    for (let t = 210; ; t -= 3){
      let off = 0; const vao = t * .3;
      const ls = seg.map((s, n) => {
        const tam = s.d ? t * cresce : t, l = s.d ? B : A, fonte = `${l[0]} ${tam}px "${l[1]}"`, u = s.p.map(p => s.d && (jeito === "maiuscula" || jeito === "vazada") ? p.toUpperCase() : p).join(" "), p = s.d && jeito === "tarja" ? tam * .34 : 0;
        x.font = fonte; const w = x.measureText(u).width; if (n) off += vao; off += p; const it = { t: u, d: s.d, w, tam, fonte, off, mesma: n < seg.length - 1 }; off += w + p; return it;
      });
      const h = Math.max(...ls.map(l => l.tam * (jeito === "eco" && l.d ? 1.6 : 1.25)));
      if (off <= Math.max(larg, 1150) || t <= 24){ ls.forEach(l => { l.h = h; l.linha = off; }); return margens(o, { ls, h, t, w: off }); }
    }
  };
  if (o.linhas === "reta" || barra < .04) return reta();
  const tenta = (t) => {
    const ls = []; let ok = true, h = 0;
    seg.forEach(s => {
      const tam = s.d ? t * cresce : t, l = s.d ? B : A, fonte = `${l[0]} ${tam}px "${l[1]}"`, max = s.d && jeito === "tarja" ? larg - tam * .7 : larg;
      x.font = fonte; let u = "";
      const fecha = () => {
        const w = x.measureText(u).width; if (w > max) ok = false;
        const k = jeito === "uma" ? 1.15 : !s.d ? 1.22 : jeito === "tarja" ? 1.45 : jeito === "eco" ? 1.6 : jeito ? 1.22 : cresce > 2 ? (/[gjpqyç]/.test(u) ? 1.16 : .86) : 1.12;
        ls.push({ t: u, d: s.d, w, tam, fonte, h: tam * k + t * esp }); h += tam * k + t * esp;
      };
      s.p.forEach(p => { if (s.d && (jeito === "maiuscula" || jeito === "vazada")) p = p.toUpperCase(); const n = u ? u + " " + p : p; if (!u || (o.linhas !== "uma" && x.measureText(n).width <= max)) u = n; else { fecha(); u = p; } });
      fecha();
    });
    return { ls, h, t, cabe: ok && h <= alt, w: Math.max(...ls.map(l => l.w)) };
  };
  let m = null;
  for (let t = 210; t >= 26; t -= 3){ m = tenta(t); if (m.cabe || t <= 28) break; }
  // barrinha: a letra diminui na mesma largura e as palavras vão se juntando, até virar uma linha só
  if (barra < 1){ const menor = Math.min(reta().t, m.t * .8); m = tenta(menor + (m.t - menor) * barra); }
  return margens(o, m);
}

function escrever(x, o, m, cx, y, esq, ct, cores){
  const jeito = COMBOS[o.estilo][4], cf = cores ? cores[0] : o.cor, cd = cores ? cores[1] : o.cor2;
  const y0 = y, alvos = [], eixo = cx; y += m.cima; if (esq) cx += m.antes;
  m.ls.forEach(l => {
    x.font = l.fonte; x.textAlign = esq ? "left" : "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    if (l.linha) cx = esq ? eixo + m.antes + l.off : eixo - l.linha / 2 + l.off + l.w / 2;
    const c = cf, my = y + l.h / 2, ini = esq ? cx : cx - l.w / 2;
    if (l.d && jeito === "tarja" && !cores){ // dentro do balão a tarja sumiria: fica só a palavra
      const p = l.tam * .34, a = l.tam * 1.3, meio = esq ? cx + p + l.w / 2 : cx;
      x.save(); x.translate(meio, my); x.rotate(-.025);
      const q = () => { x.beginPath(); x.roundRect(-l.w / 2 - p, -a / 2, l.w + p * 2, a, a * .2); };
      if (ct){ x.strokeStyle = ct; x.lineWidth = 14; q(); x.stroke(); }
      x.fillStyle = cd; q(); x.fill(); x.textAlign = "center"; x.fillStyle = cf; x.fillText(l.t, 0, l.tam * .04); x.restore();
    } else if (l.d && jeito === "vazada"){
      if (ct){ x.lineWidth = 26; x.strokeStyle = ct; x.strokeText(l.t, cx, my); }
      x.lineWidth = Math.max(5, l.tam * .035); x.strokeStyle = c; x.strokeText(l.t, cx, my);
    } else if (l.d && jeito === "eco"){
      x.lineWidth = Math.max(3, l.tam * .02); x.strokeStyle = c;
      x.strokeText(l.t, cx, my + l.tam * .3); x.strokeText(l.t, cx, my - l.tam * .3);
      x.save(); x.globalCompositeOperation = "destination-out"; x.lineWidth = l.tam * .1; x.strokeText(l.t, cx, my); x.restore();
      x.fillStyle = c; x.fillText(l.t, cx, my);
    } else {
      if (ct){ x.lineWidth = 24; x.strokeStyle = ct; x.strokeText(l.t, cx, my); }
      x.fillStyle = c; x.fillText(l.t, cx, my);
    }
    const folga = l.d && jeito === "tarja" && !cores ? l.tam * .34 : 0;
    alvos.push({ l, x: ini - folga, y: my, w: l.w + folga * 2 }); if (!l.mesma) y += l.h;
  });
  const des = alvos.filter(a => a.l.d), alvo = des[des.length - 1] || alvos[alvos.length - 1], e0 = tamEnf(o, m.t, ""), g = Math.max(6, m.t * .06);
  const enf = o.enf || [];
  if (enf.includes("sublinha")) traco(x, () => { const a = alvo.x - 10, b = alvo.x + alvo.w + 10, yy = alvo.y + alvo.l.tam * .52; x.moveTo(a, yy); x.quadraticCurveTo((a + b) / 2, yy - g * 2.5, b, yy - g); x.quadraticCurveTo((a + b) / 2, yy + g * .5, a + (b - a) * .25, yy + g * 2.6); }, cd, g, ct);
  if (enf.includes("circula")) traco(x, () => { const mx = alvo.x + alvo.w / 2, rx = alvo.w / 2 + e0 * .55, ry = alvo.l.tam * .66; x.ellipse(mx, alvo.y, rx, ry, -.03, -2.2, 3.7); x.ellipse(mx + 4, alvo.y - 3, rx * 1.03, ry * .93, .02, 3.8, 4.5); }, cd, g * .8, ct);
  // os carimbos ocupam os cantos, um de cada vez
  const p = alvos[0], u = alvos[alvos.length - 1], cantos = (e) => [[u.x + u.w + e * .32, u.y - e * .5], [p.x - e * 1.2, p.y - e * .85], [p.x + p.w + e * .15, p.y - e * 1.1], [u.x - e * 1.25, u.y - e * .2]];
  const esqT = Math.min(...alvos.map(a => a.x)), dirT = Math.max(...alvos.map(a => a.x + a.w)), lg = o.lugar || {}, anda = {};
  const fila = (l) => soltos(o).filter(k => lg[k] === l).reduce((s, k) => s + tamEnf(o, m.t, k) * 1.25, 0);
  let n = 0;
  soltos(o).forEach(k => {
    const e = tamEnf(o, m.t, k), l = lg[k] || "", a0 = anda[l] || 0, dx = (o.des && o.des[k]) || [0, 0]; let pt;
    anda[l] = a0 + e * 1.25;
    if (l === "cima" || l === "baixo") pt = [(esqT + dirT) / 2 - fila(l) / 2 + a0 + e * .125, l === "cima" ? y0 + m.cima - e * 1.12 : y + e * .12];
    else if (l === "antes") pt = [p.x - fila(l) + a0, p.y - e / 2];
    else if (l === "depois") pt = [u.x + u.w + a0 + e * .35, u.y - e / 2];
    else pt = cantos(e)[n++ % 4];
    const px = pt[0] + dx[0], py = pt[1] + dx[1];
    if (k === "coracao") carimbo(x, CORACAO, px, py, e, cd, ct);
    if (k === "brilho"){ carimbo(x, BRILHO, px, py, e, cd, ct); carimbo(x, BRILHO, px + e * .75, py - e * .45, e * .5, cd, ct); }
    if (k === "carinha") traco(x, () => { const a = px + e / 2, b = py + e / 2; x.arc(a, b - e * .05, e * .45, .35, 2.8); x.moveTo(a - e * .2, b - e * .35); x.lineTo(a - e * .2, b - e * .12); x.moveTo(a + e * .2, b - e * .35); x.lineTo(a + e * .2, b - e * .12); }, cd, g, ct);
    if (k === "raios") traco(x, () => { const a = px + e * .3, b = py + e; [[-.5, -.8], [0, -1], [.5, -.8]].forEach(([i, j]) => { x.moveTo(a + i * e * .5, b + j * e * .45); x.lineTo(a + i * e, b + j * e); }); }, cd, g, ct);
    if (k === "flor"){ const a = px + e / 2, b = py + e / 2; for (let i = 0; i < 5; i++){ const r = i * 1.2566 - .3; x.beginPath(); x.arc(a + Math.cos(r) * e * .27, b + Math.sin(r) * e * .27, e * .21, 0, 7); x.fillStyle = cd; x.fill(); } x.beginPath(); x.arc(a, b, e * .16, 0, 7); x.fillStyle = lum(cd) > 225 || lum(cd) < 60 ? "#FFE066" : "#FFFFFF"; x.fill(); }
    if (k === "emoji" && o.emoji){ x.font = `${e * 1.15}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#000"; x.fillText(o.emoji, px + e / 2, py + e / 2); }
  });
  return y0 + m.h;
}

// uma mesa de trabalho só, reaproveitada: o iPhone tem limite de memória pra desenhos grandes
const mesa = document.createElement("canvas"); mesa.width = 1700; mesa.height = 1800;
const mesaX = mesa.getContext("2d", { willReadFrequently: true });
// corte: janela fixa [x, y, larg, alt], usada só enquanto arrasta um enfeite
function figurinha(o, corte){
  const W = 1700, H = 1800, C = 850, c = mesa, x = mesaX; x.clearRect(0, 0, W, H);
  const ct = o.contorno ? (lum(o.cor) > 235 ? "#1C1C1C" : "#FFFFFF") : null;
  const peq = (y, cx = C, al = "center", cor = o.cor) => { if (!o.extra) return; x.font = '600 46px "Quicksand"'; x.textAlign = al; x.textBaseline = "middle"; if (ct){ x.lineJoin = "round"; x.lineWidth = 16; x.strokeStyle = ct; x.strokeText(o.extra, cx, y); } x.fillStyle = cor; x.fillText(o.extra, cx, y); };
  const caixa = (a, b, l, h, r, cor, cheia) => { const q = () => { x.beginPath(); x.roundRect(a, b, l, h, r); }; if (ct){ x.strokeStyle = ct; x.lineWidth = 24; q(); x.stroke(); } if (cheia){ x.fillStyle = cor; q(); x.fill(); } else { x.strokeStyle = cor; x.lineWidth = 7; q(); x.stroke(); } };

  if (o.modelo === "roda"){
    const R = 400, A = COMBOS[o.estilo][1], un = o.frase + "  •  ", fonte = (t) => `${A[0]} ${t}px "${A[1]}"`;
    let t = o.frase.length > 26 ? 62 : 78; x.font = fonte(t);
    const circ = 2 * Math.PI * R, n = Math.max(1, Math.round(circ / x.measureText(un).width)), tx = [...un.repeat(n)];
    const soma = () => tx.reduce((s, k) => s + x.measureText(k).width, 0);
    if (soma() > circ * 1.04){ t *= circ / soma(); x.font = fonte(t); }
    const tot = soma(); let a = -Math.PI / 2;
    x.save(); x.translate(C, 800); x.textAlign = "center"; x.textBaseline = "middle";
    tx.forEach(ch => { const g = x.measureText(ch).width / tot * 2 * Math.PI; a += g / 2; x.save(); x.rotate(a + Math.PI / 2); if (ct){ x.lineJoin = "round"; x.lineWidth = 18; x.strokeStyle = ct; x.strokeText(ch, 0, -R); } x.fillStyle = ch === "•" ? o.cor2 : o.cor; x.fillText(ch, 0, -R); x.restore(); a += g / 2; });
    x.restore();
    if (o.simb) simbolo(x, o.simb, C - 170, 630, 340, o.cor, ct); else carimbo(x, CORACAO, C - 130, 670, 260, o.cor2, ct);
    peq(1290);
  } else if (o.modelo === "chave"){ // botãozinho de ligado
    // enfeites ficam dentro do botão, depois da frase (ou onde ela escolher)
    const lg = Object.assign({}, o.lugar); soltos(o).forEach(k => { if (!lg[k] && !(o.des && o.des[k])) lg[k] = "depois"; });
    const ob = { ...o, lugar: lg }, tx = o.cor, m = montar(x, ob, 820, 230), s = o.simb ? 170 : 0, l = m.w + s + 420, h = Math.max(200, m.h + 80), a = C - l / 2, b = 500;
    caixa(a, b, l, h, h / 2, o.cor2, true);
    if (o.simb) simbolo(x, o.simb, a + 70, b + h / 2 - 70, 140, tx);
    escrever(x, ob, m, a + 80 + s, b + (h - m.h) / 2, true, null, [tx, tx]);
    const bx = a + l - 250, by = b + h / 2 - 55; x.fillStyle = "#5DBB63"; x.beginPath(); x.roundRect(bx, by, 190, 110, 55); x.fill(); x.fillStyle = "#FFFFFF"; x.beginPath(); x.arc(bx + 135, by + 55, 44, 0, 7); x.fill();
    peq(b + h + 50);
  } else if (o.modelo === "balao"){
    const tx = o.cor, m = montar(x, o, 840, 640), s = o.simb ? 190 : 0, l = Math.max(m.w, s, 240) + 200, h = m.h + s + 140, a = C - l / 2, b = 200, r = Math.min(110, h / 2);
    const q = (pintar) => { x.beginPath(); x.roundRect(a, b, l, h, r); pintar(); x.beginPath(); x.moveTo(a + r + 10, b + h - 4); x.quadraticCurveTo(a + r, b + h + 70, a + r - 70, b + h + 95); x.quadraticCurveTo(a + r + 90, b + h + 80, a + r + 120, b + h - 4); x.closePath(); pintar(); };
    if (ct){ x.lineJoin = "round"; x.strokeStyle = ct; x.lineWidth = 24; q(() => x.stroke()); }
    x.fillStyle = o.cor2; q(() => x.fill());
    if (o.simb) simbolo(x, o.simb, C - 85, b + 60, 170, tx);
    escrever(x, o, m, C, b + 70 + s, false, null, [tx, tx]); peq(b + h + 130);
  } else if (o.modelo === "carregando"){
    const m = montar(x, o, 900, 700), s = o.simb ? 230 : 0; if (s) simbolo(x, o.simb, C - 110, 140, 220, o.cor, ct);
    const y = escrever(x, o, m, C, 150 + s, false, ct) + 50, l = 760, p = .3;
    caixa(C - l / 2, y, l, 74, 37, o.cor, false); x.fillStyle = o.cor2; x.beginPath(); x.roundRect(C - l / 2 + 14, y + 14, (l - 28) * p, 46, 23); x.fill();
    carimbo(x, CORACAO, C - l / 2 + 14 + (l - 28) * p - 52, y - 15, 104, o.cor2 === "#FFFFFF" ? "#F25CA8" : o.cor2, null); peq(y + 125);
  } else if (o.modelo === "lado" && o.simb){
    const m = montar(x, o, 720, 520), h = Math.max(260, m.h); simbolo(x, o.simb, 250, 250 + h / 2 - 130, 260, o.cor, ct);
    peq(escrever(x, o, m, 550, 250 + (h - m.h) / 2, true, ct) + 45, 550, "left");
  } else if (o.modelo === "caixa"){
    const m = montar(x, o, 800, 620), s = o.simb ? 230 : 0, l = Math.max(m.w, s) + 180, h = m.h + s + (o.extra ? 80 : 0) + 130;
    caixa(C - l / 2, 200, l, h, 40, o.cor, false); if (s) simbolo(x, o.simb, C - 100, 245, 200, o.cor, ct);
    peq(escrever(x, o, m, C, 265 + s, false, ct) + 35);
  } else {
    const s = o.simb ? 250 : 0; if (s) simbolo(x, o.simb, C - 120, 180, 240, o.cor, ct);
    peq(escrever(x, o, montar(x, o, 960, s ? 720 : 920), C, 200 + s, false, ct) + 50);
  }
  if (corte){ const r = document.createElement("canvas"); r.width = corte[2]; r.height = corte[3]; r.getContext("2d").drawImage(c, -corte[0], -corte[1]); return r; }
  // recorta no tamanho do desenho
  const d = x.getImageData(0, 0, W, H).data; let a = W, b = H, e = 0, f = 0;
  for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) if (d[(j * W + i) * 4 + 3] > 8){ if (i < a) a = i; if (i > e) e = i; if (j < b) b = j; if (j > f) f = j; }
  if (e <= a){ const v = document.createElement("canvas"); v.width = v.height = 40; return v; }
  const g = 24, r = document.createElement("canvas"); r.width = e - a + g * 2; r.height = f - b + g * 2; r.getContext("2d").drawImage(c, g - a, g - b); r.janela = [a - g, b - g, r.width, r.height]; return r;
}

// Versão pra MOSTRAR na tela: encolhe aos poucos (metade por vez), pra não ficar serrilhado.
// Atenção: descarta a figurinha grande recebida. O arquivo salvo/copiado usa sempre a figurinha grande, direto do motor.
function suave(c, maxL, maxA, zoom = 1){
  const f = Math.min(maxL / c.width, maxA / c.height, 1), d = (window.devicePixelRatio || 1) * zoom, L = Math.max(1, Math.round(c.width * f * d)), A = Math.max(1, Math.round(c.height * f * d));
  let a = c;
  while (a.width > L * 2){ const m = document.createElement("canvas"); m.width = Math.ceil(a.width / 2); m.height = Math.ceil(a.height / 2); const x = m.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(a, 0, 0, m.width, m.height); if (a !== c) a.width = 0; a = m; }
  const r = document.createElement("canvas"); r.width = L; r.height = A; const x = r.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(a, 0, 0, L, A); a.width = 0; c.width = 0;
  r.style.width = L / d + "px"; r.style.height = A / d + "px"; return r;
}

// Figurinhas prontas, por assunto. *palavra* = destaque. Tudo dá pra editar depois.
const R="#F25CA8",RC="#FFC2DC",AM="#FFE066",LI="#C6A5FF",VE="#5DBB63",VA="#8EDBD0",AZ="#8EC5FF",CO="#FF8A66",BG="#E9D8C3",VM="#E5383B",BR="#FFFFFF",PR="#1C1C1C";
const f=(frase,est,extra={})=>({frase,est,...extra});
const PRONTAS={
"Bom dia":[
 f("*bom dia* só bora!","Gordinha",{cor2:RC,enf:["carinha"]}),f("*bom dia*","Deco + cursiva",{simb:"sol",enf:["coracao"],cor2:AM}),f("bom dia que seja *incrível*","Tarja",{cor2:R}),
 f("*boa tarde*","Retrô",{cor2:CO,enf:["flor"]}),f("boa tarde","só Deco",{modelo:"roda",cor2:R}),f("*boa noite* ore e agradeça","Fofa",{enf:["coracao"]}),
 f("*boa noite* bora descansar","Classic + assinatura",{simb:"lua",cor2:LI}),f("*bom dia*","Eco",{cor2:BR}),f("oi, *sumidos*","Gordinha",{modelo:"balao",cor2:BR}),f("e aí, dormiu *bem?*","Fofa",{modelo:"balao",cor2:RC})],
"Vida real":[
 f("eu e meu celular hoje: *modo sobrevivência*","Tarja",{simb:"bateria",cor2:VM}),f("sem energia *desde ontem*","Revista",{modelo:"carregando",cor2:R}),f("modo sobrevivência","só Deco",{modelo:"chave",simb:"bateria",cor2:BR}),
 f("carregando a *vontade de viver*","Fina + grossa",{modelo:"carregando",cor2:VE}),f("vida *real*","Deco + cursiva",{enf:["sublinha"],cor2:R}),f("hoje eu só vim *porque precisava*","Recado",{enf:["carinha"]}),
 f("sem condições *por hoje*","Vazada"),f("não perturbe","só Classic",{modelo:"chave",simb:"lua",cor2:PR}),f("eu tô bem, *é só sono*","Fofa",{modelo:"balao",cor2:LI}),f("sobrevivendo na base do *café*","Forte",{simb:"cafe"})],
"Treino":[
 f("*tá pago*","Gordinha",{enf:["carinha"],cor2:AM}),f("o dia só começa depois do *treino*","Fina + grossa",{enf:["circula"],cor2:R}),f("fui com preguiça *mesmo*","Deco + cursiva",{enf:["sublinha"]}),
 f("dia de *pernas*","Retrô",{simb:"inferior"}),f("amanhã eu *não sento*","Tarja",{cor2:R}),f("treino feito","só Deco",{modelo:"roda",simb:"peso",cor2:R}),f("treinei reclamando e terminei *orgulhosa*","Vazada",{cor2:RC}),
 f("modo treino","só Deco",{modelo:"chave",simb:"peso",cor2:RC}),f("*HIIT* pago","Forte",{simb:"hiit"}),f("mais um *pra conta*","Classic + assinatura",{enf:["coracao"],cor2:R})],
"Cardio":[
 f("*cardio* pago","Gordinha",{enf:["coracao"],cor2:RC}),f("pedal hoje? *bora*","Deco + cursiva",{simb:"bike"}),f("*corrida* do dia, ok!","Retrô",{enf:["coracao"]}),f("*caminhada* concluída","Fofa",{simb:"corrida"}),
 f("suor é só *água* indo embora","Tarja",{cor2:AZ}),f("menos estresse *mais pedal*","Revista",{enf:["sublinha"],cor2:VA}),f("cardio em andamento","só Classic",{modelo:"carregando",simb:"cardio",cor2:VM})],
"Água":[
 f("600 ml de *água* em jejum","Deco + cursiva",{simb:"agua",enf:["coracao"]}),f("por aqui já foi *600 ml* em jejum","Revista",{modelo:"caixa"}),f("lembrete: se o xixi tá cor de chá mate, *vai beber sua água*","Tarja",{cor2:AZ}),
 f("no calor é bem mais fácil beber água, *sem desculpas,* bora","Fofa",{cor2:VA}),f("vai beber *sua água*","Gordinha",{modelo:"balao",cor2:AZ}),f("já bebeu *água* hoje?","Gordinha",{enf:["circula"],cor2:AZ}),f("água em dia","só Deco",{modelo:"carregando",simb:"agua",cor2:AZ})],
"Skincare":[
 f("skincare sozinho *não faz milagre,* vai beber sua água","Classic + assinatura",{enf:["brilho"]}),f("hora do *skincare*","Fofa",{cor2:RC,enf:["coracao"]}),f("*skincare* feito","Retrô",{simb:"skincare",cor2:RC}),f("pele boa é *rotina*","Deco + cursiva",{enf:["brilho"],cor2:BG}),f("modo autocuidado","só Deco",{modelo:"chave",simb:"skincare",cor2:RC})],
"Café e chá":[
 f("*cafézin*","Deco + cursiva",{simb:"cafe",modelo:"lado",enf:["coracao"]}),f("hora do café","só Deco",{modelo:"roda",simb:"cafe",cor2:CO}),f("primeiro *o café*","Forte",{simb:"cafe"}),f("trabalho *e café*","Fina + grossa",{enf:["coracao"],cor2:BG}),
 f("*chazin*","Fofa",{simb:"cha",cor2:VA,enf:["coracao"]}),f("hora do *chá*","Classic + assinatura",{simb:"cha",modelo:"lado"}),f("um *chazinho* e tá tudo bem","Recado",{enf:["carinha"]}),f("bora de *cafezinho?*","Gordinha",{modelo:"balao",cor2:BG})],
"Filme":[
 f("hoje tem *filminho*","Revista",{enf:["coracao"],cor2:R}),f("dica de *filme*","Tarja",{simb:"filme",cor2:VM}),f("cinema *em casa*","Deco + cursiva",{simb:"filme"}),f("modo filme","só Deco",{modelo:"chave",simb:"filme",cor2:PR}),f("só mais *um episódio*","Fofa",{modelo:"balao",cor2:LI})],
"Trabalho":[
 f("bora *trabalhar*","Classic + assinatura",{simb:"trabalho",modelo:"lado"}),f("dia de *gravação*","Retrô",{simb:"gravar",cor2:RC}),f("*bastidores* do dia","Gordinha",{enf:["brilho"]}),f("home *office* vibes","Gordinha",{cor2:AM}),f("modo trabalho","só Classic",{modelo:"chave",simb:"trabalho",cor2:BR}),
 f("só arrumei *da cintura pra cima*","Fina + grossa",{enf:["circula"],cor2:R}),f("tem *recebido* novo","Fofa",{simb:"presente",cor2:R}),f("editando vídeo","só Deco",{modelo:"carregando",simb:"gravar",cor2:LI})],
"Semana":["segunda","terça","quarta","quinta","sexta","sábado","domingo"].map((d,i)=>f("*"+d+"*",["Gordinha","Deco + cursiva","Retrô","Classic + assinatura","Fofa","Eco","Revista"][i],{enf:[["carinha"],["coracao"],["sublinha"],["brilho"],["coracao"],[],["flor"]][i],cor2:[AM,BR,VA,BR,R,BR,RC][i]})).concat([f("sextou","só gordinha",{modelo:"roda",cor2:R})])
};

window.RL_FigMotor = { SIMB, COMBOS, CORES, PRONTAS, estilo, lum, ler, simbolo, figurinha, suave };
})();
