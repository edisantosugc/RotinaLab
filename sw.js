/* Service worker do RotinaLab: deixa o app abrir rápido e funcionar como app instalado.
   Páginas e código: busca sempre a versão nova na internet e só usa a cópia guardada
   quando estiver sem conexão. Os dados (Supabase) nunca ficam guardados aqui. */
const VERSAO = "rotinalab-v20";
const ARQUIVOS = ["./", "index.html", "style.css?v=21", "app.js?v=21", "primeiro-acesso.js?v=21", "hoje.js?v=21", "treino.js?v=21", "corpo.js?v=21", "plano.js?v=21", "figurinhas-motor.js?v=21", "figurinhas.js?v=21", "alimentos.js?v=21", "dieta.js?v=21", "cuidados.js?v=21", "lembrete.js?v=21", "planilha-leitor.js?v=21", "planilha.js?v=21", "config.js?v=21", "manifest.webmanifest", "icones/icone-192.png", "icones/apple-touch-icon.png"];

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
  e.waitUntil(self.registration.showNotification(d.titulo || "RotinaLab", { body: d.corpo || "Vamos fechar o dia?", icon: "icones/icone-192.png", badge: "icones/icone-192.png", tag: "lembrete", data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    if (c){ c.postMessage({ abrir: "dia" }); return c.focus(); }
    return clients.openWindow(url);
  }));
});
