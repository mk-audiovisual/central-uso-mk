/* MK Presença — sistema com login manda posição permitida pro Servidor MK.
   Uso: MKPresenca.iniciar({sistema:"controle-de-frota", login:"joao",
     nome:"João"}) — pede localização só com permissão da pessoa.
   NUNCA usar em tela de cliente/Totem. */
(function(){
  var abertoDesde=Date.now(),timer=null,ultima=null;
  function aparelho(){try{var id=localStorage.getItem("mk-device-id");
    if(!id){id="d"+Math.random().toString(36).slice(2)+Date.now().toString(36);
      localStorage.setItem("mk-device-id",id);}return id;}catch(e){return "anon";}}
  function enviar(cfg,pos){
    fetch("https://servidor.mkaudiovisualoficial.com.br/api/presenca",{
      method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,
      body:JSON.stringify({aparelho:aparelho(),sistema:cfg.sistema,login:cfg.login||"",
        nome:cfg.nome||"",lat:pos.coords.latitude,lng:pos.coords.longitude,
        precisao:pos.coords.accuracy||0,ts:Date.now(),aberto_desde:abertoDesde})
    }).catch(function(){});
  }
  window.MKPresenca={iniciar:function(cfg){
    if(!navigator.geolocation||timer)return;
    function pegar(){navigator.geolocation.getCurrentPosition(function(pos){
      ultima=pos;enviar(cfg,pos);},function(){},
      {enableHighAccuracy:true,maximumAge:10000,timeout:20000});}
    pegar();timer=setInterval(function(){if(ultima)enviar(cfg,ultima);pegar();},25000);
  },parar:function(){if(timer)clearInterval(timer);timer=null;}};
})();
