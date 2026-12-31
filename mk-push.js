// mk-push.js — avisos do servidor e de atualização MESMO COM O APLICATIVO FECHADO
// Uso no sistema (2 linhas, depois de ligado ao Servidor MK):
//   <script src="mk-push.js"></script>
//   <script>MKPush.botao({sistema:'central', nome:'Central MK'})</script>
// O botão aparece nomeado; tocou, o aparelho pede permissão UMA vez e a
// inscrição sobe pro Servidor MK (atrás da chave já gravada neste aparelho).
// Endereço fixo + chave automática (Central v71-v73): o botão NUNCA
// pede QR. A chave vem do cofre cifrado da Central (window.mk64Cfg),
// que abre sozinho neste aparelho ou baixa com a senha de administrador.
// Defeito corrigido 31/12/2026: antes só lia o cadastro antigo em texto
// puro (mk-casa-cfg-v1), que a v64 apagou — por isso dizia "não ligado,
// escaneie o QR" mesmo com o servidor achado e a chave salva.
(function () {
  var ENDERECO_FIXO = 'https://servidor.mkaudiovisualoficial.com.br';
  function cfgServidor() {
    try {
      if (typeof window.mk64Cfg === 'function') {
        var c = window.mk64Cfg() || {};
        if (c.chave) return { endereco: c.urlUso || c.url || ENDERECO_FIXO, chave: c.chave };
      }
    } catch (e) {}
    try {
      var l = JSON.parse(localStorage.getItem('mk-casa-cfg-v1') || '{}');
      if (l.chave) return { endereco: l.endereco || l.url || ENDERECO_FIXO, chave: l.chave };
    } catch (e) {}
    return null;
  }
  function esperarChave(ms) {
    /* O cofre cifrado abre sozinho ao carregar; se o toque veio antes,
       espera o aviso mk64-pronto em vez de mandar escanear QR. */
    return new Promise(function (resolve) {
      var cfg = cfgServidor();
      if (cfg) return resolve(cfg);
      var fim = setTimeout(function () { resolve(cfgServidor()); }, ms || 4000);
      window.addEventListener('mk64-pronto', function aoPronto() {
        window.removeEventListener('mk64-pronto', aoPronto);
        clearTimeout(fim);
        resolve(cfgServidor());
      });
    });
  }
  var MSG_SEM_CHAVE = 'A chave ainda não chegou neste aparelho. Sem QR: aba Servidor MK → ' +
    '“Baixar chave salva neste aparelho (sem QR)” com a tua senha, e toca aqui de novo. ' +
    'Se já baixou, fecha e abre a Central uma vez.';
  function b64urlParaBytes(s) {
    var pad = '='.repeat((4 - s.length % 4) % 4);
    var b = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }
  async function estado() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'sem-suporte';
    if (Notification.permission === 'denied') return 'negado';
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.getSubscription();
    return sub ? 'ligado' : 'desligado';
  }
  async function ligar(sistema) {
    var cfg = await esperarChave(4000);
    if (!cfg) throw new Error(MSG_SEM_CHAVE);
    if (!('serviceWorker' in navigator) || !('PushManager' in window))
      throw new Error('Este aparelho/navegador não aceita aviso com o aplicativo fechado. No iPhone, instale o aplicativo na tela de início e abra por ele.');
    var permissao = await Notification.requestPermission();
    if (permissao !== 'granted')
      throw new Error('Permissão de aviso negada neste aparelho. Para ligar depois: configurações do aparelho > notificações deste aplicativo.');
    var base = cfg.endereco.replace(/\/$/, '');
    var r = await fetch(base + '/api/push/chave-publica');
    if (!r.ok) throw new Error('Servidor MK não respondeu a chave de aviso (' + r.status + ').');
    var chavePublica = (await r.json()).chavePublica;
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64urlParaBytes(chavePublica)
    });
    var r2 = await fetch(base + '/api/push/inscrever', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-MK-Chave': cfg.chave },
      body: JSON.stringify({ sistema: sistema, inscricao: sub.toJSON() })
    });
    if (!r2.ok) throw new Error('Servidor MK recusou a inscrição (' + r2.status + ').');
    return true;
  }
  async function sincronizar(sistema) {
    /* Inscricao antiga (antes da v22 da ponte) nao tinha as chaves do
       aparelho guardadas no servidor; sem elas o pop-up nao leva texto.
       Abrir o sistema uma vez reenvia a inscricao completa, sem pedir
       permissao de novo. */
    try {
      var cfg = cfgServidor();
      if (!cfg || !('serviceWorker' in navigator) || !('PushManager' in window)) return false;
      if (Notification.permission !== 'granted') return false;
      var reg = await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription();
      if (!sub) return false;
      var r = await fetch(cfg.endereco.replace(/\/$/, '') + '/api/push/inscrever', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-MK-Chave': cfg.chave },
        body: JSON.stringify({ sistema: sistema, inscricao: sub.toJSON() })
      });
      return r.ok;
    } catch (e) { return false; }
  }
  async function desligar(sistema) {
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.getSubscription();
    var cfg = cfgServidor();
    if (sub && cfg) {
      try {
        await fetch(cfg.endereco.replace(/\/$/, '') + '/api/push/cancelar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-MK-Chave': cfg.chave },
          body: JSON.stringify({ sistema: sistema, inscricao: sub.toJSON() })
        });
      } catch (e) {}
    }
    if (sub) await sub.unsubscribe();
    return true;
  }
  function botao(op) {
    var sistema = op.sistema, nome = op.nome || sistema;
    var b = document.createElement('button');
    b.type = 'button';
    b.style.cssText = 'display:block;width:100%;margin:10px 0;padding:14px;border-radius:14px;' +
      'border:1px solid #d4af37;background:#141414;color:#f5e6b8;font-size:16px;font-weight:700;cursor:pointer';
    function pintar(txt) { b.textContent = txt; }
    pintar('🔔 Avisos do servidor mesmo com o aplicativo fechado');
    estado().then(function (e) {
      if (e === 'ligado') sincronizar(sistema);
      if (e === 'ligado') pintar('🔔 Avisos do servidor ligados neste aparelho — tocar para desligar');
      if (e === 'negado') pintar('🔕 Avisos bloqueados neste aparelho (libere nas configurações)');
      if (e === 'sem-suporte') pintar('🔕 Este aparelho não aceita aviso com o aplicativo fechado');
    }).catch(function () {});
    b.addEventListener('click', async function () {
      b.disabled = true;
      try {
        var e = await estado();
        if (e === 'ligado') { await desligar(sistema); pintar('🔔 Avisos do servidor mesmo com o aplicativo fechado'); }
        else { await ligar(sistema); pintar('🔔 Avisos do servidor ligados neste aparelho — tocar para desligar'); }
      } catch (err) {
        alert(err.message || String(err));
      }
      b.disabled = false;
    });
    (op.onde || document.body).appendChild(b);
    if (sistema === 'central') {
      var t = document.createElement('button');
      t.type = 'button';
      t.style.cssText = b.style.cssText;
      t.textContent = '🔔 Testar aviso do servidor agora';
      t.addEventListener('click', async function () {
        t.disabled = true;
        try {
          await sincronizar(sistema);
          var cfg = await esperarChave(4000);
          if (!cfg) throw new Error(MSG_SEM_CHAVE);
          var r = await fetch(cfg.endereco.replace(/\/$/, '') + '/api/avisos-servidor/testar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-MK-Chave': cfg.chave },
            body: '{}'
          });
          var d = await r.json().catch(function () { return {}; });
          if (!r.ok || !d.enviados) throw new Error('O servidor não conseguiu empurrar o teste. Confira se os avisos estão ligados neste aparelho.');
          t.textContent = '✅ Teste empurrado — olhe a notificação';
        } catch (err) { alert(err.message || String(err)); }
        t.disabled = false;
      });
      (op.onde || document.body).appendChild(t);
    }
    return b;
  }
  window.MKPush = { botao: botao, ligar: ligar, desligar: desligar, estado: estado, sincronizar: sincronizar };
  window.addEventListener('mk64-pronto', function () { sincronizar('central'); });
})();
