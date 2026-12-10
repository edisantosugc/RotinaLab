/* Service worker do RotinaLab: deixa o app abrir rápido e funcionar como app instalado.
   Páginas e código: busca sempre a versão nova na internet e só usa a cópia guardada
   quando estiver sem conexão. Os dados (Supabase) nunca ficam guardados aqui. */
const VERSAO = "rotinalab-v26";
const ARQUIVOS = ["./", "index.html", "style.css?v=26", "app.js?v=26", "primeiro-acesso.js?v=26", "hoje.js?v=26", "treino.js?v=26", "corpo.js?v=26", "plano.js?v=26", "figurinhas-motor.js?v=26", "figurinhas.js?v=26", "alimentos.js?v=26", "prato.js?v=26", "dieta.js?v=26", "cuidados.js?v=26", "lembrete.js?v=26", "planilha-leitor.js?v=26", "planilha.js?v=26", "noite.js?v=26", "saude.js?v=26", "config.js?v=26", "manifest.webmanifest", "icones/icon-192.png", "icones/apple-touch-icon-v2.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // Supabase e fontes: direto da internet
  e.respondWith(
    fetch(e.request).then(r => { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("./")))
  );
});

// Lembrete diário: mostra o aviso e, no toque, abre "Fechar o dia"
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titulo || "RotinaLab", { body: d.corpo || "Vamos fechar o dia?", icon: "icones/icon-192.png", badge: "icones/icon-192.png", tag: (d.url || "").includes("noite") ? "noite" : "lembrete", data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    if (c){ c.postMessage({ abrir: url.includes("noite=1") ? "noite" : "dia" }); return c.focus(); }
    return clients.openWindow(url);
  }));
});
