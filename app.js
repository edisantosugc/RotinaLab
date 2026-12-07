/* =========================================================================
   RotinaLab — base do app (Etapa 2): login, abas e exportar dados.
   As telas de cada aba entram nas próximas etapas.
   ========================================================================= */
(function(){
  "use strict";
  const APP = window.APP || {};
  const $ = (id) => document.getElementById(id);
  const VERSAO_APP = "0.1 · base";

  // Tabelas do app (cada etapa acrescenta as suas aqui) — usadas no "Exportar meus dados"
  const TABELAS = ["ritual_perfil"];

  // Prévia local sem login (só no computador, nunca no endereço publicado)
  const ehLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const modoPrevia = ehLocal && new URLSearchParams(location.search).has("previa");

  document.title = APP.nome || "RotinaLab";
  document.querySelectorAll("[data-app-nome]").forEach(el => { el.textContent = APP.nome || "RotinaLab"; });
  document.querySelectorAll("[data-app-frase]").forEach(el => { el.textContent = APP.frase || ""; });

  const configurado = !!(APP.supabaseUrl && APP.supabaseChave && window.supabase);
  const db = configurado ? window.supabase.createClient(APP.supabaseUrl, APP.supabaseChave, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "oritual-sessao" }
  }) : null;

  function mostrar(tela){
    ["telaCarregando", "telaLogin", "telaApp"].forEach(id => $(id).classList.toggle("oculto", id !== tela));
  }
  function avisar(texto){
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------------- login ---------------- */
  function traduzirErro(msg){
    if (/invalid login credentials/i.test(msg)) return "E-mail ou senha não conferem.";
    if (/email not confirmed/i.test(msg)) return "Esse e-mail ainda não foi confirmado.";
    if (/network|fetch/i.test(msg)) return "Sem conexão com a internet. Tenta de novo.";
    return "Não deu pra entrar agora. Tenta de novo em instantes.";
  }
  $("formLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const erro = $("loginErro"), botao = $("botaoEntrar");
    erro.classList.add("oculto");
    if (!db){ erro.textContent = "O app ainda não está ligado ao banco de dados."; erro.classList.remove("oculto"); return; }
    const email = $("loginEmail").value.trim(), senha = $("loginSenha").value;
    if (!email || !senha){ erro.textContent = "Preencha e-mail e senha."; erro.classList.remove("oculto"); return; }
    botao.disabled = true; botao.textContent = "Entrando...";
    const { error } = await db.auth.signInWithPassword({ email, password: senha });
    botao.disabled = false; botao.textContent = "Entrar";
    if (error){ erro.textContent = traduzirErro(error.message); erro.classList.remove("oculto"); return; }
    $("loginSenha").value = "";
    abrirApp();
  });

  /* ---------------- abas ---------------- */
  const hojeTexto = () => new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const emBreve = (titulo, etapa) => `<div class="c em-breve"><b>${titulo}</b>Chega na ${etapa}.</div>`;
  const ICONES = {
    corpo: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    noite: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    plano: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z"/>',
    comprar: '<path d="M6 6h15l-1.5 9h-12zM6 6L5 3H2"/>',
    atalho: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    config: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    exportar: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'
  };
  const itemMenu = (ic, nome, sub, acao, pronto) => `
    <button type="button" class="item" ${pronto ? `data-acao="${acao}"` : "disabled"}>
      <span class="ic"><svg viewBox="0 0 24 24">${ICONES[ic]}</svg></span>
      <span class="txt">${nome}<span class="sub">${sub}</span></span>
      ${pronto ? '<span class="seta">›</span>' : '<span class="etiqueta">em breve</span>'}
    </button>`;

  const TELAS = {
    hoje: () => `<div class="cab"><small>${hojeTexto()}</small><h2>Bom dia</h2></div>${emBreve("Sua rotina do dia", "Etapa 3 (primeiro acesso + Hoje)")}`,
    treino: () => `<div class="cab"><small>treino</small><h2>Treino</h2></div>${emBreve("Treinos, cargas, cronômetro e cardio guiado", "Etapa 4")}`,
    dieta: () => `<div class="cab"><small>dieta</small><h2>Dieta</h2></div>${emBreve("Plano por refeição e metas", "Etapa 7")}`,
    cuidados: () => `<div class="cab"><small>cabelo e skincare</small><h2>Cuidados</h2></div>${emBreve("Cronograma capilar e skincare", "Etapa 8")}`,
    mais: () => `<div class="cab"><small>${esc(APP.nome || "RotinaLab")}</small><h2>Mais</h2></div>
      <div class="c menu">
        ${itemMenu("corpo", "Corpo", "peso, medidas, relatório em PDF", "", false)}
        ${itemMenu("noite", "Noite", "sono, meditação, gratidão", "", false)}
        ${itemMenu("plano", "Meu Plano 2027", "metas do ano e figurinhas", "", false)}
        ${itemMenu("comprar", "Comprar", "produtos acabando", "", false)}
        ${itemMenu("atalho", "Atalho do iPhone", "passos, calorias e sono", "", false)}
        ${itemMenu("config", "Configurações", "rotina, metas, nome do app", "", false)}
        ${itemMenu("exportar", "Exportar meus dados", "cópia de segurança em JSON", "exportar", true)}
      </div>
      <button type="button" class="link-sair" data-acao="sair">Sair da conta</button>
      <p class="versao">${esc(APP.nome || "RotinaLab")} · versão ${VERSAO_APP}</p>`
  };

  function abrirAba(aba){
    if (!TELAS[aba]) aba = "hoje";
    document.querySelectorAll(".aba").forEach(b => b.classList.toggle("on", b.dataset.aba === aba));
    $("conteudo").innerHTML = TELAS[aba]();
    window.scrollTo(0, 0);
    if (location.hash !== "#" + aba) history.replaceState(null, "", "#" + aba);
  }
  document.querySelector(".abas").addEventListener("click", (e) => {
    const b = e.target.closest(".aba");
    if (b) abrirAba(b.dataset.aba);
  });

  /* ---------------- exportar meus dados (cópia de segurança) ---------------- */
  async function exportarDados(){
    if (!db){ avisar("Na prévia não há dados pra exportar."); return; }
    const copia = { app: APP.nome, exportado_em: new Date().toISOString(), tabelas: {} };
    for (const t of TABELAS){
      const { data, error } = await db.from(t).select("*");
      copia.tabelas[t] = error ? { erro: error.message } : data;
    }
    const blob = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" });
    const nome = `oritual-copia-${new Date().toISOString().slice(0, 10)}.json`;
    const arquivo = new File([blob], nome, { type: "application/json" });
    // No iPhone abre o menu de compartilhar (Salvar em Arquivos); no computador, baixa o arquivo
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })){
      try { await navigator.share({ files: [arquivo], title: nome }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    avisar("Cópia salva.");
  }

  $("conteudo").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-acao]");
    if (!b) return;
    if (b.dataset.acao === "exportar") exportarDados();
    if (b.dataset.acao === "sair"){
      if (!confirm("Sair da conta neste aparelho?")) return;
      if (db) await db.auth.signOut();
      mostrar("telaLogin");
    }
  });

  /* ---------------- início ---------------- */
  function abrirApp(){
    mostrar("telaApp");
    abrirAba((location.hash || "#hoje").slice(1));
  }
  async function iniciar(){
    if (modoPrevia){ abrirApp(); return; }
    if (!db){ mostrar("telaLogin"); return; }
    const { data } = await db.auth.getSession();
    if (data && data.session) abrirApp(); else mostrar("telaLogin");
    db.auth.onAuthStateChange((evento, sessao) => { if (!sessao && evento === "SIGNED_OUT") mostrar("telaLogin"); });
  }
  iniciar();

  if ("serviceWorker" in navigator && !ehLocal) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
