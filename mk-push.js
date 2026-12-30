// mk-push.js — aviso de atualização MESMO COM O APLICATIVO FECHADO (30/12/2026)
// Uso no sistema (2 linhas, depois de ligado ao Servidor MK):
//   <script src="mk-push.js"></script>
//   <script>MKPush.botao({sistema:'central', nome:'Central MK'})</script>
// O botão aparece nomeado; tocou, o aparelho pede permissão UMA vez e a
// inscrição sobe pro Servidor MK (atrás da chave já gravada neste aparelho).
// Sem Servidor MK ligado, o botão explica o que falta — nunca finge.
(function () {
  function cfgServidor() {
    try {
      var c = JSON.parse(localStorage.getItem('mk-casa-cfg-v1') || '{}');
      var end = c.endereco || c.url;
      if (end && c.chave) return { endereco: end, chave: c.chave };
    } catch (e) {}
    return null;
  }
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
    var cfg = cfgServidor();
    if (!cfg) throw new Error('Este aparelho ainda não está ligado ao Servidor MK. Escaneie o QR do servidor uma vez e tente de novo.');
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
    pintar('🔔 Avisos mesmo com o aplicativo fechado');
    estado().then(function (e) {
      if (e === 'ligado') pintar('🔔 Avisos ligados neste aparelho — tocar para desligar');
      if (e === 'negado') pintar('🔕 Avisos bloqueados neste aparelho (libere nas configurações)');
      if (e === 'sem-suporte') pintar('🔕 Este aparelho não aceita aviso com o aplicativo fechado');
    }).catch(function () {});
    b.addEventListener('click', async function () {
      b.disabled = true;
      try {
        var e = await estado();
        if (e === 'ligado') { await desligar(sistema); pintar('🔔 Avisos mesmo com o aplicativo fechado'); }
        else { await ligar(sistema); pintar('🔔 Avisos ligados neste aparelho — tocar para desligar'); }
      } catch (err) {
        alert(err.message || String(err));
      }
      b.disabled = false;
    });
    (op.onde || document.body).appendChild(b);
    return b;
  }
  window.MKPush = { botao: botao, ligar: ligar, desligar: desligar, estado: estado };
})();
