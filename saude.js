/* =========================================================================
   RotinaLab — Atalho do iPhone: passos e calorias do app Saúde.
   Aqui ficam a chave pessoal e o passo a passo pra montar o atalho.
   ========================================================================= */
(function(){
  "use strict";
  const RL = window.RL, esc = RL.esc; let tela = null, chave = "";
  const db = () => (RL.estado.usuario ? RL.db : null);
  const url = () => `${RL.APP.supabaseUrl}/rest/v1/rpc/ritual_receber_saude?apikey=${RL.APP.supabaseChave}`;
  const fechar = () => { if (tela){ tela.remove(); tela = null; document.body.classList.remove("sem-rolagem"); } chave = ""; };
  async function ultimo(){ const b = db(); if (!b) return { passos: 6240, kcal: 310, atualizado: new Date().toISOString() }; const { data } = await b.from("ritual_saude").select("data, passos, kcal, atualizado").eq("user_id", RL.estado.usuario.id).order("data", { ascending: false }).limit(1); return (data || [])[0] || null; }
  const num = (n) => n == null ? "–" : Number(n).toLocaleString("pt-BR");
  const copia = (nome, txt) => `<div class="dt-al"><span><b>${nome}</b><span class="sub sd-cod">${esc(txt)}</span></span><span class="num"><button type="button" class="pil cd-on" data-copia="${esc(txt)}">copiar</button></span></div>`;
  const passo = (n, t, s) => `<div class="cd-ps"><b>${n}</b><span>${t}${s ? `<span class="sub">${s}</span>` : ""}</span></div>`;
  function html(u){
    return `<div class="cab com-pil"><div><small>mais</small><h2>Atalho do iPhone</h2></div><button type="button" class="pil" data-x aria-label="Fechar">✕</button></div>
      <div class="c"><b>${u ? "Última vez que chegou" : "Ainda não chegou nada"}</b><span class="sub">${u ? `${num(u.passos)} passos · ${num(u.kcal)} kcal · ${new Date(u.atualizado).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : "Monte o atalho uma vez e ele passa a mandar sozinho."}</span></div>
      <p class="secao">1. Pegue o que vai colar</p><div class="c dt-ref">${copia("Endereço", url())}${chave ? copia("Sua chave", chave) : `<div class="dt-al"><span><b>Sua chave</b><span class="sub">aparece uma vez só. Gerar outra cancela a anterior</span></span><span class="num"><button type="button" class="pil cd-on" data-gera>gerar</button></span></div>`}</div>
      <p class="secao">2. Monte no app Atalhos</p><div class="c dt-ref">${[
        ["Abra <strong>Atalhos</strong>, toque no <strong>+</strong> e dê o nome RotinaLab"],
        ["Adicione <strong>Buscar Amostras de Saúde</strong>", "Tipo: <strong>Passos</strong>. Filtro: Data de Início é <strong>hoje</strong>. Agrupar por: <strong>Dia</strong>"],
        ["Adicione <strong>Calcular Estatísticas</strong>", "<strong>Soma</strong> das amostras de cima"],
        ["Repita as duas com <strong>Energia Ativa</strong>", "mesmo filtro, hoje e agrupado por dia"],
        ["Adicione <strong>Obter Conteúdo de URL</strong>", "Cole o <strong>endereço</strong>. Toque na setinha: Método <strong>POST</strong>, Corpo <strong>JSON</strong>"],
        ["No JSON, adicione 3 campos de <strong>Texto</strong>", "<strong>p_chave</strong>: cole a sua chave<br><strong>p_passos</strong>: a 1ª Estatística<br><strong>p_kcal</strong>: a 2ª Estatística"],
        ["Adicione <strong>Mostrar Notificação</strong> com o resultado e toque em <strong>▶</strong>", "Deve aparecer “RotinaLab: … passos ✓”. Depois pode tirar essa notificação"]].map((p, i) => passo(i + 1, p[0], p[1])).join("")}</div>
      <p class="secao">3. Deixe automático</p><div class="c dt-ref">${passo(1, "Em Atalhos, aba <strong>Automação</strong> → <strong>+</strong> → <strong>App</strong>", "Escolha um app que você abre todo dia, como o Instagram, e <strong>É Aberto</strong>")}${passo(2, "Marque <strong>Executar Imediatamente</strong> e escolha o atalho <strong>RotinaLab</strong>", "Com a tela bloqueada o iPhone não libera os dados do Saúde, por isso é melhor do que por horário")}</div>
      <div class="c dt-ref">${["p_chave", "p_passos", "p_kcal"].map(n => copia("Nome do campo", n)).join("")}</div>
      <p class="nota">Essa chave só consegue gravar passos e calorias. Com ela ninguém vê nada seu. Os números são estimativas do iPhone e do relógio.</p>`;
  }
  async function abrir(){
    fechar(); const u = await ultimo().catch(() => null);
    tela = document.createElement("div"); tela.className = "tela-cheia"; tela.innerHTML = `<div class="miolo">${html(u)}</div>`; document.body.appendChild(tela); document.body.classList.add("sem-rolagem");
    tela.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.x != null) return fechar();
      if (d.copia){ try { await navigator.clipboard.writeText(d.copia); b.textContent = "copiado ✓"; setTimeout(() => { b.textContent = "copiar"; }, 1500); } catch (x) { RL.avisar("Segure no texto pra copiar."); } }
      if (d.gera != null){
        b.disabled = true; const bb = db();
        if (bb){ const { data, error } = await bb.rpc("ritual_criar_chave"); if (error){ console.error(error); RL.avisar("Não deu pra gerar agora."); b.disabled = false; return; } chave = data; } else chave = "chave-de-exemplo";
        const y = tela.scrollTop; tela.querySelector(".miolo").innerHTML = html(u); tela.scrollTop = y;
      }
    });
  }
  window.RL_Saude = { abrir, num, limpar: fechar };
})();
