/* =========================================================================
   RotinaLab — núcleo do app: login, abas, configurações e exportar dados.
   Cada aba tem o seu arquivo (hoje.js, primeiro-acesso.js...).
   ========================================================================= */
(function(){
  "use strict";
  const APP = window.APP || {};
  const $ = (id) => document.getElementById(id);
  const VERSAO_APP = "1.2 · Constância";

  // Tabelas do app (cada etapa acrescenta as suas) — usadas no "Exportar meus dados"
  const TABELAS = ["ritual_perfil", "ritual_pesos", "ritual_produtos", "ritual_skincare_passos", "ritual_plano", "ritual_rotina_itens", "ritual_rotina_marcas", "ritual_agua", "ritual_meses", "ritual_programas", "ritual_treinos", "ritual_treino_sessoes", "ritual_cardios", "ritual_avaliacoes", "ritual_avaliacao_fotos", "ritual_figurinhas", "ritual_alimentos", "ritual_dieta_refeicoes", "ritual_dieta_registros", "ritual_compras", "ritual_cabelo_registros", "ritual_cabelo_estados", "ritual_skincare_marcas", "ritual_noites", "ritual_saude"];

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

  /* ---------------- utilidades compartilhadas (window.RL) ---------------- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function avisar(texto){
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  // Data no fuso do celular (AAAA-MM-DD)
  function diaISO(d){
    const x = d || new Date();
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  }
  // Folha que sobe de baixo (formulários curtos)
  function abrirFolha(html, aoAbrir){
    fecharFolha();
    const veu = document.createElement("div");
    veu.className = "veu"; veu.id = "folhaVeu";
    veu.innerHTML = `<div class="folha" role="dialog" aria-modal="true"><div class="puxador"></div>${html}</div>`;
    veu.addEventListener("click", (e) => { if (e.target === veu) fecharFolha(); });
    document.body.appendChild(veu);
    document.body.classList.add("sem-rolagem");
    if (aoAbrir) aoAbrir(veu.querySelector(".folha"));
  }
  function fecharFolha(){
    const v = $("folhaVeu");
    if (v) v.remove();
    document.body.classList.remove("sem-rolagem");
  }
  // no iPhone abre o menu (Salvar Imagem / Arquivos); no computador, baixa
  async function entregar(arquivos){
    const toque = matchMedia("(pointer: coarse)").matches;
    if (toque && navigator.canShare && navigator.canShare({ files: arquivos })){
      try { await navigator.share({ files: arquivos }); } catch (e) { if (e.name !== "AbortError") avisar("Ficou pronto. Toca no botão de novo pra salvar."); }
      return;
    }
    for (const a of arquivos){
      const l = document.createElement("a"), u = URL.createObjectURL(a);
      l.href = u; l.download = a.name; document.body.appendChild(l); l.click(); l.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      await new Promise(r => setTimeout(r, 250));
    }
  }
  const estado = { usuario: null, perfil: null };
  async function carregarPerfil(){
    if (!db || !estado.usuario){ estado.perfil = null; return null; }
    const { data } = await db.from("ritual_perfil").select("*").eq("user_id", estado.usuario.id).maybeSingle();
    estado.perfil = data || null;
    return estado.perfil;
  }
  async function salvarPerfil(campos){
    if (!db || !estado.usuario) return false;
    const linha = Object.assign({ user_id: estado.usuario.id, updated_at: new Date().toISOString() }, campos);
    const { data, error } = await db.from("ritual_perfil").upsert(linha, { onConflict: "user_id" }).select().maybeSingle();
    if (error){ console.error(error); avisar("Não deu pra salvar agora. Confere a internet."); return false; }
    estado.perfil = data;
    return true;
  }
  window.RL = { APP, db, esc, avisar, diaISO, abrirFolha, fecharFolha, entregar, estado, carregarPerfil, salvarPerfil, modoPrevia,
    abrirAba: (a) => abrirAba(a), abrirApp: () => abrirApp() };

  function mostrar(tela){
    ["telaCarregando", "telaLogin", "telaApp", "telaPrimeiroAcesso"].forEach(id => { const el = $(id); if (el) el.classList.toggle("oculto", id !== tela); });
  }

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
    const { data, error } = await db.auth.signInWithPassword({ email, password: senha });
    botao.disabled = false; botao.textContent = "Entrar";
    if (error){ erro.textContent = traduzirErro(error.message); erro.classList.remove("oculto"); return; }
    $("loginSenha").value = "";
    estado.usuario = data.user;
    entrar();
  });

  /* ---------------- abas ---------------- */
  const emBreve = (titulo, etapa) => `<div class="c em-breve"><b>${titulo}</b>Chega na ${etapa}.</div>`;
  const ICONES = {
    constancia: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 15l2.5 2.5L16 13"/>',
    agua: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    corpo: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    noite: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    plano: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.4 6.8 19.2l1-5.9L3.5 9.2l5.9-.8z"/>',
    figurinha: '<path d="M20 12V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6zM20 12h-6a2 2 0 0 0-2 2v6M8.5 9v.5M14 9v.5"/>',
    lembrete: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 0 0 4 0"/>',
    comprar: '<path d="M6 6h15l-1.5 9h-12zM6 6L5 3H2"/>',
    atalho: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    exportar: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    refazer: '<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/>'
  };
  const itemMenu = (ic, nome, sub, acao, pronto) => `
    <button type="button" class="item" ${pronto ? `data-acao="${acao}"` : "disabled"}>
      <span class="ic"><svg viewBox="0 0 24 24">${ICONES[ic]}</svg></span>
      <span class="txt">${nome}<span class="sub">${sub}</span></span>
      ${pronto ? '<span class="seta">›</span>' : '<span class="etiqueta">em breve</span>'}
    </button>`;

  const TELAS = {
    hoje: (el) => { if (window.RL_Hoje) window.RL_Hoje.render(el); else el.innerHTML = emBreve("Hoje", "Etapa 3"); },
    treino: (el) => { if (window.RL_Treino) window.RL_Treino.render(el); else el.innerHTML = emBreve("Treino", "Etapa 4"); },
    dieta: (el) => { if (window.RL_Dieta) window.RL_Dieta.render(el); else el.innerHTML = emBreve("Dieta", "Etapa 7"); },
    cuidados: (el) => { if (window.RL_Cuidados) window.RL_Cuidados.render(el); else el.innerHTML = emBreve("Cuidados", "Etapa 8"); },
    mais: (el) => { el.innerHTML = `<div class="cab"><small>${esc(APP.nome || "RotinaLab")}</small><h2>Mais</h2></div>
      <div class="c menu">
        ${itemMenu("constancia", "Constância", "o calendário de tudo e fechar o mês", "constancia", true)}
        ${itemMenu("corpo", "Corpo", "medidas, fotos e antes e depois", "corpo", true)}
        ${itemMenu("noite", "Noite", "sono, respirar e gratidão", "noite", true)}
        ${itemMenu("plano", "Meu Plano 2027", "metas do ano e mês a mês", "plano", true)}
        ${itemMenu("figurinha", "Figurinhas", "prontas e as suas, pro Story", "figurinhas", true)}
        ${itemMenu("agua", "Água", "meta do dia e seus copos e garrafas", "agua", true)}
        ${itemMenu("comprar", "Comprar", "mercado e produtos acabando", "comprar", true)}
        ${itemMenu("atalho", "Atalho do iPhone", "passos e calorias do Saúde", "atalho", true)}
        ${itemMenu("lembrete", "Lembrete do dia", "aviso no celular se faltar algo", "lembrete", true)}
        ${itemMenu("refazer", "Revisar o primeiro acesso", "mudar suas respostas (nada é apagado)", "refazer", true)}
        ${itemMenu("exportar", "Exportar meus dados", "cópia de segurança em JSON (sem as fotos)", "exportar", true)}
      </div>
      <button type="button" class="link-sair" data-acao="sair">Sair da conta</button>
      <p class="versao">${esc(APP.nome || "RotinaLab")} · versão ${VERSAO_APP}</p>`; }
  };

  function abrirAba(aba){
    if (!TELAS[aba]) aba = "hoje";
    if (window.RL_Treino) window.RL_Treino.sair(); // para cronômetros da aba Treino
    document.querySelectorAll(".aba").forEach(b => b.classList.toggle("on", b.dataset.aba === aba));
    const el = $("conteudo");
    el.onclick = null; // cada aba coloca o seu
    el.innerHTML = "";
    TELAS[aba](el);
    window.scrollTo(0, 0);
    if (location.hash !== "#" + aba) history.replaceState(null, "", "#" + aba);
  }
  document.querySelector(".abas").addEventListener("click", (e) => {
    const b = e.target.closest(".aba");
    if (b) abrirAba(b.dataset.aba);
  });

  /* ---------------- exportar meus dados (cópia de segurança) ---------------- */
  async function exportarDados(){
    if (!db || !estado.usuario){ avisar("Na prévia não há dados pra exportar."); return; }
    const copia = { app: APP.nome, exportado_em: new Date().toISOString(), tabelas: {} };
    for (const t of TABELAS){
      const { data, error } = await db.from(t).select("*");
      copia.tabelas[t] = error ? { erro: error.message } : data;
    }
    const blob = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" });
    const nome = `rotinalab-copia-${diaISO()}.json`;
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
    if (b.dataset.acao === "constancia" && window.RL_Constancia) window.RL_Constancia.render($("conteudo"));
    if (b.dataset.acao === "agua" && window.RL_Agua) window.RL_Agua.abrirAjustes();
    if (b.dataset.acao === "corpo" && window.RL_Corpo) window.RL_Corpo.render($("conteudo"));
    if (b.dataset.acao === "plano" && window.RL_Plano) window.RL_Plano.render($("conteudo"));
    if (b.dataset.acao === "figurinhas" && window.RL_Figurinhas) window.RL_Figurinhas.render($("conteudo"));
    if (b.dataset.acao === "comprar" && window.RL_Dieta) window.RL_Dieta.compras();
    if (b.dataset.acao === "lembrete" && window.RL_Lembrete) window.RL_Lembrete.abrirConfig();
    if (b.dataset.acao === "noite" && window.RL_Noite) window.RL_Noite.render($("conteudo"));
    if (b.dataset.acao === "atalho" && window.RL_Saude) window.RL_Saude.abrir();
    if (b.dataset.acao === "exportar") exportarDados();
    if (b.dataset.acao === "refazer") abrirPrimeiroAcesso();
    if (b.dataset.acao === "sair"){
      if (!confirm("Sair da conta neste aparelho?")) return;
      if (db) await db.auth.signOut();
      if (window.RL_Corpo) window.RL_Corpo.limpar();
      if (window.RL_Figurinhas) window.RL_Figurinhas.limpar();
      if (window.RL_Dieta) window.RL_Dieta.limpar();
      if (window.RL_Cuidados) window.RL_Cuidados.limpar();
      if (window.RL_Lembrete) window.RL_Lembrete.limpar();
      if (window.RL_Planilha) window.RL_Planilha.limpar();
      if (window.RL_Noite) window.RL_Noite.limpar();
      if (window.RL_Saude) window.RL_Saude.limpar();
      if (window.RL_Constancia) window.RL_Constancia.limpar();
      estado.usuario = null; estado.perfil = null;
      mostrar("telaLogin");
    }
  });

  /* ---------------- início ---------------- */
  // toque num aviso do celular: abre a tela certa
  function abrirAviso(q){
    if (q === "dia" && window.RL_Lembrete) window.RL_Lembrete.abrirDia();
    if (q === "noite" && window.RL_Noite){ abrirAba("mais"); window.RL_Noite.render($("conteudo")); }
  }
  function abrirApp(){
    mostrar("telaApp");
    abrirAba((location.hash || "#hoje").slice(1));
    // veio pelo toque no lembrete: abre "Fechar o dia" uma vez
    const q = new URLSearchParams(location.search);
    const aviso = q.get("dia") === "1" ? "dia" : q.get("noite") === "1" ? "noite" : "";
    if (aviso){ history.replaceState(null, "", location.pathname + location.hash); abrirAviso(aviso); }
  }
  function abrirPrimeiroAcesso(){
    if (!window.RL_PrimeiroAcesso){ abrirApp(); return; }
    mostrar("telaPrimeiroAcesso");
    window.RL_PrimeiroAcesso.abrir($("telaPrimeiroAcesso"), () => abrirApp());
  }
  async function entrar(){
    mostrar("telaCarregando");
    await carregarPerfil();
    const adiado = sessionStorage.getItem("rl-primeiro-acesso-depois") === "1";
    if ((!estado.perfil || !estado.perfil.onboarding_concluido) && !adiado) abrirPrimeiroAcesso();
    else abrirApp();
  }
  async function iniciar(){
    if (modoPrevia){
      if (new URLSearchParams(location.search).get("previa") === "primeiro-acesso") abrirPrimeiroAcesso();
      else abrirApp();
      return;
    }
    if (!db){ mostrar("telaLogin"); return; }
    const { data } = await db.auth.getSession();
    if (data && data.session){ estado.usuario = data.session.user; entrar(); }
    else mostrar("telaLogin");
    db.auth.onAuthStateChange((evento, sessao) => {
      if (!sessao && evento === "SIGNED_OUT"){ estado.usuario = null; mostrar("telaLogin"); }
    });
  }
  // espera os arquivos das abas carregarem antes de começar
  window.addEventListener("load", iniciar);

  if ("serviceWorker" in navigator && !ehLocal){
    navigator.serviceWorker.register("sw.js").catch(() => {});
    navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.abrir && estado.usuario) abrirAviso(e.data.abrir); });
  }
})();
