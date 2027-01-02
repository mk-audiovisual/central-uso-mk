/* MK Systems — Service Worker v110: nome novo, mesmos dados e links */
var CACHE = "central-uso-v110-mk-systems-logo";
var FILES = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "icon-180.png", "favicon-32.png", "logo-mk-systems.png", "tutorial-central.mp4", "mk-push.js", "mk-presenca.js"];
self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) {
        /* Um arquivo que falhar (ex.: durante a publicação) não pode
           derrubar a instalação inteira do service worker. "reload"
           fura o cache HTTP para não guardar versão velha na instalação. */
        return Promise.all(FILES.map(function (f) { return c.add(new Request(f, { cache: "reload" })).catch(function () { return c.add(f).catch(function () { return null; }); }); }));
      })
  );
  /* v92 (dono 31/12 08:27): versao velha nao existe mais. O SW novo NAO
     fica esperando aviso: pula a espera na hora, assume o controle
     (clients.claim na ativacao) e a tela recarrega uma vez ja na nova.
     Era a espera que fazia recarregar mostrar a antiga primeiro. */
  self.skipWaiting();
});
self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        /* Apaga só os caches antigos DA CENTRAL (prefixo dela), inclusive
           o v26 envenenado. Antes apagava TODOS os caches da origem
           mk-audiovisual.github.io, derrubando o offline dos outros
           sistemas (Refeições, Contratos, 360 etc.). */
        return Promise.all(keys.filter(function (k) { return k !== CACHE && k.indexOf("central-uso-") === 0; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  /* v27 CAUSA RAIZ (mesmo defeito do Refeições v19, corrigido na v20):
     este SW guardava em cache TODA resposta GET, inclusive as do
     Supabase, e servia cache-first. A leitura repetida da mesma URL
     (trava, logins, permissões) recebia a resposta velha para sempre,
     então travar/destravar podia não refletir no aparelho. Banco/API e
     qualquer outra origem: direto da rede, nunca do cache. O cache
     antigo (v26, envenenado) é apagado na ativação. */
  var _u;
  try { _u = new URL(e.request.url); } catch (err) { return; }
  if (_u.origin !== self.location.origin) return;
  /* Navegação: rede primeiro, sem cache HTTP, para nunca servir versão
     antiga guardada. Sem internet, cai para a cópia guardada. */
  /* v35: a ficha do aplicativo (manifest) sempre vem da rede; ficha
     velha guardada (ex.: inicio /central-uso-mk/ da era GitHub) faz o
     Chrome recusar instalar mesmo com cadeado. */
  if (_u.pathname.slice(-13) === "manifest.json") {
    e.respondWith(fetch(e.request.url, { cache: "no-store" }).catch(function () { return caches.open(CACHE).then(function (c) { return c.match("manifest.json"); }); }));
    return;
  }
  /* v92: index/sw/js/html sempre da rede primeiro (no-store), cache so
     sem internet. Antes so a navegacao era rede-primeiro e o resto
     (mk-presenca.js, mk-push.js, index.html direto) vinha do cache
     velho — outra metade do flash da versao antiga. Midia pesada
     (tutorial.mp4) continua cache-first para nao baixar de novo. */
  if (e.request.mode === "navigate" || /\.(?:html|js)$/.test(_u.pathname) || _u.pathname.slice(-1) === "/") {
    e.respondWith(
      fetch(e.request.url, { cache: "no-store", credentials: "same-origin" }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request.mode === "navigate" ? "index.html" : e.request, copy); });
        }
        return res;
      }).catch(function () { return caches.open(CACHE).then(function (c) { return c.match(e.request.mode === "navigate" ? "index.html" : e.request); }); })
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(e.request).then(function (r) {
        if (r) return r;
        return fetch(e.request).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            c.put(e.request, copy);
          }
          return res;
        }).catch(function () {
          /* Só navegação cai para a página inicial; manifest/ícone que
             falhar não pode voltar como HTML. */
          if (e.request.mode === "navigate") return c.match("index.html");
          return Response.error();
        });
      });
    })
  );
});

/* v56/v59: aviso mesmo com o aplicativo fechado; v59 le o texto do servidor */
// Trecho para colar no FIM do sw.js de cada sistema (trocar nome e endereço).
// É ele que mostra o aviso com o aplicativo fechado e abre o sistema no toque.
var MK_PUSH_NOME = 'MK Systems';
var MK_PUSH_URL = './';
self.addEventListener('push', function (event) {
  /* v59: o Servidor MK manda o texto cifrado (disco, backup, tunel, erro,
     volta). Sem texto (toque vazio), continua o aviso de atualizacao. */
  var titulo = '🔄 Atualização nova — ' + MK_PUSH_NOME;
  var corpo = 'Saiu versão nova. Toque para abrir e atualizar.';
  var tag = 'mk-atualizacao';
  var url = MK_PUSH_URL;
  try {
    if (event.data) {
      var d = event.data.json();
      if (d && d.titulo) titulo = String(d.titulo).slice(0, 120);
      if (d && d.mensagem) corpo = String(d.mensagem).slice(0, 300);
      if (d && d.tag) tag = String(d.tag).slice(0, 40);
      if (d && d.url && String(d.url).indexOf('://') === -1) url = String(d.url);
    }
  } catch (e) {}
  event.waitUntil(self.registration.showNotification(titulo, {
    body: corpo,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: tag,
    renotify: true,
    data: { url: url }
  }));
});
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
    for (var i = 0; i < lista.length; i++) {
      if ('focus' in lista[i]) { lista[i].navigate(url); return lista[i].focus(); }
    }
    return clients.openWindow(url);
  }));
});
