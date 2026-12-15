// ============================================================
//  CHECKOUT HAUSLINE · e-commerce moderno, 3 pasos (páginas)
//  /checkout/?paso=info            → 1. Información (datos del cliente)
//  /checkout/?c=SOL-####&paso=pago → 2. Pago (cuentas + comprobante)
//  /checkout/?c=SOL-####&paso=confirmacion → 3. ¡Gracias!
//  El pedido se crea (SOL-####) al terminar el paso 1. El código sigue
//  siendo SOL hasta que el admin confirme el pago en el panel.
// ============================================================
(function(){
  "use strict";

  var SB_URL  = (typeof SUPABASE_URL !== "undefined") ? SUPABASE_URL : "";
  var SB_KEY  = (typeof SUPABASE_ANON_KEY !== "undefined") ? SUPABASE_ANON_KEY : "";
  var CUENTAS = (typeof HAUSLINE_CUENTAS !== "undefined") ? HAUSLINE_CUENTAS : [];
  var RATE    = (typeof HAUSLINE_EXCHANGE_RATE !== "undefined") ? Number(HAUSLINE_EXCHANGE_RATE) : 37;
  var ENVCFG  = { estandar:(typeof HAUSLINE_ENVIO !== "undefined" && HAUSLINE_ENVIO.estandar) || {dias:"20 a 25 días",recargo:0}, rapido:{recargo:0} };
  // Envío incluido en el precio (config.js): costo por producto, Cargotrans hasta la casa.
  var ENVINC  = (typeof HAUSLINE_ENVIO_INCLUIDO !== "undefined" && HAUSLINE_ENVIO_INCLUIDO.activo) ? HAUSLINE_ENVIO_INCLUIDO : null;
  // Envío internacional (país distinto de Nicaragua): US$15 una vez por compra y pago completo.
  // Espejo de public.envio_internacional_monto() (la base es la que cobra).
  var ENVINTL = (typeof HAUSLINE_ENVIO_INTERNACIONAL !== "undefined" && Number(HAUSLINE_ENVIO_INTERNACIONAL) >= 0) ? Number(HAUSLINE_ENVIO_INTERNACIONAL) : 15;
  function esIntlPais(p){ return !!(p && p !== "Nicaragua"); }
  function envioIntlDe(metodo){ return Math.round(tj(ENVINTL, metodo) * 100) / 100; }
  var LOGOS   = (typeof LOGOS_TARJETA !== "undefined") ? LOGOS_TARJETA : "";
  // Pedido en curso. Los que traían "envío rápido" (ya no existe) pasan al envío único.
  function leerPend(){
    var p=null; try{ p=JSON.parse(sessionStorage.getItem("hausline_encargo")||"null"); }catch(e){ p=null; }
    if(p && p.opts) p.opts.envio="estandar";
    if(p && p.items) p.items.forEach(function(it){ it.envio="estandar"; });
    if(p && p.contacto) p.contacto.envio="estandar";
    return p;
  }
  var WA      = (typeof WHATSAPP_NUMERO !== "undefined" && WHATSAPP_NUMERO) || (typeof WHATSAPP !== "undefined" && WHATSAPP) || "50578995116";
  // Demora extendida (config.js): el mayor retraso entre los productos del pedido en curso.
  function demoraPend(pend){
    if(!pend) return null;
    var ds=(pend.tipo==="carrito" ? (pend.items||[]).map(function(it){ return it.demora; }) : [pend.producto && pend.producto.demora]).filter(Boolean);
    if(!ds.length) return null;
    var extra=Math.max.apply(null, ds.map(function(d){ return Number(d.extra)||0; }));
    var conNota=ds.filter(function(d){ return d.nota; })[0];
    return { extra:extra, nota:conNota ? conNota.nota : "" };
  }
  // Productos del pedido en curso con su demora extendida y su preparación propia (config.js).
  function itemsPend(pend){ return !pend ? [] : pend.tipo==="carrito" ? (pend.items||[]) : (pend.producto ? [pend.producto] : []); }
  // Preparación propia para la aclaración de tiempos: solo si el pedido es de UN producto.
  function prepPend(pend){ var its=itemsPend(pend); return its.length===1 ? (its[0].prep||null) : null; }
  // Entrega estimada: todo se envía junto, así que manda el producto más lento (un producto
  // sin preparación propia ni demora cuenta con el tiempo general).
  function fechaCorta(iso){ try{ return new Date(iso+"T12:00:00").toLocaleDateString("es-NI",{day:"numeric",month:"short"}); }catch(e){ return iso; } }
  // Pedido armado desde el link de pago de Entrega inmediata (se paga completo, entrega ya).
  function inmediataPend(p){ return !!(p && p.opts && p.opts.inmediata); }
  function diasEnvio(flag, pend){
    // Compra inmediata (link de pago del panel): ya está en Nicaragua.
    if(inmediataPend(pend)) return "Entrega inmediata";
    // Apartado de un producto EN CAMINO: llega con la compra que ya viene.
    if(pend && pend.opts && pend.opts.enCamino){ var l=pend.opts.llegada; return l && l.desde ? (l.desde===l.hasta ? "Llega aprox. el "+fechaCorta(l.desde) : "Llega aprox. "+fechaCorta(l.desde)+" – "+fechaCorta(l.hasta)) : "Ya viene en camino"; }
    var m=ENVCFG[flag], its=itemsPend(pend);
    if(!m) return "";
    var ajusta=its.some(function(it){ return it.prep || (it.demora && it.demora.extra > 0); });
    if(!ajusta || m.diasMin == null || typeof rangoEntrega!=="function") return m.dias;
    var min=0, max=0;
    its.forEach(function(it){ var r=rangoEntrega(m, it.demora ? it.demora.extra : 0, it.prep||null); min=Math.max(min,r.min); max=Math.max(max,r.max); });
    return min + " a " + max + " días";
  }
  function cordobas(usdv){ return (typeof cordobasCerrados === "function") ? cordobasCerrados(usdv) : Math.ceil((Number(usdv)||0)*RATE/10)*10; }

  function esc(v){ return String(v==null?"":v).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c]; }); }
  function usd(n){ return "$" + (Number(n)||0).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function nio(n){ return "C$" + Math.round(Number(n)||0).toLocaleString("en-US"); }
  function $(id){ return document.getElementById(id); }
  function imgUrl(src){ if(!src) return ""; return /^https?:\/\//i.test(src) ? src : "/" + String(src).replace(/^\.?\//,""); }
  function esCordoba(c){ var m=String(c&&c.moneda||"").toLowerCase(); return m.indexOf("c")===0||m.indexOf("cór")>=0||m.indexOf("cor")>=0; }
  function esBilletera(c){ var b=String(c&&c.banco||"").toLowerCase(); return b.indexOf("billetera")>=0||b.indexOf("movil")>=0||b.indexOf("móvil")>=0; }
  function badge(c){
    var b=String(c.banco||"").toUpperCase(), m=String(c.moneda||"").toLowerCase();
    if(b.indexOf("LAFISE")>=0) return { bg:(m.indexOf("d")===0||m.indexOf("dól")>=0||m.indexOf("dol")>=0?"#12a15a":"#0e8a8a"), label:"LAFISE" };
    if(b.indexOf("BAC")>=0) return { bg:"#c0392b", label:"BAC" };
    if(b.indexOf("BILLETERA")>=0||b.indexOf("MOVIL")>=0||b.indexOf("MÓVIL")>=0) return { bg:"#7c4dbd", label:"📱" };
    return { bg:"#3a3f4c", label:b.slice(0,5) };
  }

  var ICON = {
    check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    chev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    chat:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/></svg>',
    truck:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h1"/><path d="M14 9h4l4 4v4a1 1 0 0 1-1 1h-1"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="17.5" cy="18.5" r="1.5"/></svg>',
    wa:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.2-1.7-.9-2-1-.3-.1-.5-.2-.7.1-.2.3-.7 1-.9 1.2-.2.2-.3.2-.6.1-.3-.2-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.5-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.3 5.2 4.6.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.7-.7 2-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 2a10 10 0 0 0-8.5 15.2L2 22l4.9-1.3A10 10 0 1 0 12 2z"/></svg>',
    shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6Z"/><path d="m9 12 2 2 4-4"/></svg>',
    alert:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>',
    clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    upload:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/></svg>',
    mail:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };

  var toastT;
  function toast(msg){ var t=$("toast"); if(!t) return; t.textContent=msg; t.classList.add("show"); clearTimeout(toastT); toastT=setTimeout(function(){ t.classList.remove("show"); },1500); }
  function copiar(v){ if(navigator.clipboard) navigator.clipboard.writeText(v).catch(function(){}); }
  function wireCopy(root){ root.querySelectorAll("[data-copy]").forEach(function(b){ b.addEventListener("click", function(e){ e.stopPropagation(); copiar(b.getAttribute("data-copy")); toast(b.getAttribute("data-msg")||"Copiado"); var o=b.textContent; b.classList.add("ok"); b.textContent="✓ Copiado"; setTimeout(function(){ b.classList.remove("ok"); b.textContent=o; },1200); }); }); }

  // Comprobante: al elegir la foto NO se sube ni se crea/confirma nada todavía — se muestra
  // una miniatura con "Comprobante listo", y el cliente puede "Cambiar" (si se equivocó de
  // imagen) o quitarla. El envío real ocurre recién cuando toca el botón de confirmar
  // (onChange avisa para que ese botón cambie de texto cuando hay un archivo listo).
  function wireComprobante(onChange){
    var upInput=$("upInput"), upDrop=$("upDrop"), upPreview=$("upPreview"), upStatus=$("upStatus");
    var staged=null;
    function setStatus(t,m){ if(!upStatus) return; upStatus.hidden=false; upStatus.className="up-status up-"+t; upStatus.textContent=m; }
    function clearStatus(){ if(upStatus){ upStatus.hidden=true; upStatus.textContent=""; } }
    function mostrarDrop(){ if(upDrop) upDrop.style.display=""; if(upPreview){ upPreview.hidden=true; upPreview.innerHTML=""; } }
    function quitar(){ staged=null; if(upInput) upInput.value=""; mostrarDrop(); if(onChange) onChange(null); }
    function mostrarPreview(file){
      if(!upPreview) return;
      var esImg=/^image\//.test(file.type||"");
      var thumb=esImg?'<img src="'+URL.createObjectURL(file)+'" alt="Comprobante">':'<span class="up-pdf">PDF</span>';
      upPreview.innerHTML=thumb
        +'<div class="up-preview-info"><b>'+ICON.check+' Comprobante listo</b><small>'+esc(file.name||"archivo")+'</small></div>'
        +'<button type="button" class="up-preview-cambiar" id="upCambiar">Cambiar</button>'
        +'<button type="button" class="up-preview-quitar" id="upQuitar" aria-label="Quitar comprobante">'+ICON.close+'</button>';
      upPreview.hidden=false;
      if(upDrop) upDrop.style.display="none";
      var camb=$("upCambiar"); if(camb) camb.addEventListener("click", function(){ if(upInput) upInput.click(); });
      var qui=$("upQuitar"); if(qui) qui.addEventListener("click", quitar);
    }
    if(upInput) upInput.addEventListener("change", function(){
      clearStatus();
      var file=this.files&&this.files[0]; if(!file) return;
      if(!/^(image\/|application\/pdf)/.test(file.type||"")){ setStatus("error","Formato no válido. Suba una imagen o PDF."); this.value=""; return; }
      if(file.size>6*1024*1024){ setStatus("error","El archivo pesa demasiado (máx. 6 MB)."); this.value=""; return; }
      staged=file; mostrarPreview(file); if(onChange) onChange(file);
    });
    return { get file(){ return staged; }, quitar:quitar };
  }

  // Animación del camión de HAUSLINE mientras se crea el pedido ("Creando su pedido…").
  function inyectarCamionCSS(){
    if($("camionCss")) return;
    var st=document.createElement("style"); st.id="camionCss";
    st.textContent=".cam-ov{position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:24px;background:rgba(15,23,41,.92);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:camf .3s ease;font-family:var(--font)}"
      +"@keyframes camf{from{opacity:0}to{opacity:1}}.cam-w{width:100%;max-width:440px;text-align:center}"
      +".cam-stage{position:relative;height:156px;border-radius:24px;overflow:hidden;background:linear-gradient(180deg,#1b2233,#0c111c);border:1px solid rgba(255,255,255,.08);box-shadow:0 24px 70px rgba(0,0,0,.55)}"
      +".cam-road{position:absolute;left:0;right:0;bottom:0;height:44px;background:#141a27;border-top:2px solid rgba(255,255,255,.07)}"
      +".cam-lane{position:absolute;left:-48px;right:-48px;top:20px;height:3px;border-radius:2px;background:repeating-linear-gradient(90deg,rgba(79,70,229,.7) 0 24px,transparent 24px 48px);animation:caml .45s linear infinite}"
      +"@keyframes caml{to{transform:translateX(-48px)}}"
      +".cam-van{position:absolute;bottom:24px;left:0;width:158px;height:76px;animation:camd 2.6s cubic-bezier(.45,0,.15,1) forwards}"
      +"@keyframes camd{0%{transform:translateX(-180px)}45%{transform:translateX(120px)}62%{transform:translateX(120px)}100%{transform:translateX(560px)}}"
      +".cam-wheel{transform-box:fill-box;transform-origin:center;animation:cams .42s linear infinite}@keyframes cams{to{transform:rotate(360deg)}}"
      +".cam-t{margin-top:24px;font-size:22px;font-weight:800;color:#fff;opacity:0;transform:translateY(8px);animation:camp .45s ease .5s forwards}.cam-t b{color:#8b83ff}"
      +".cam-s{margin-top:7px;font-size:13.5px;color:#aab2c5;opacity:0;transform:translateY(8px);animation:camp .45s ease .8s forwards}"
      +"@keyframes camp{to{opacity:1;transform:none}}"
      +"@media(prefers-reduced-motion:reduce){.cam-van{animation:none;left:50%;transform:translateX(-50%)}.cam-wheel,.cam-lane{animation:none}.cam-t,.cam-s{animation-delay:.05s}}";
    document.head.appendChild(st);
  }
  function mostrarCamion(texto){
    try{
      inyectarCamionCSS();
      var ov=document.createElement("div"); ov.className="cam-ov"; ov.id="camOv";
      ov.innerHTML='<div class="cam-w"><div class="cam-stage"><div class="cam-road"><div class="cam-lane"></div></div>'
        +'<svg class="cam-van" viewBox="0 0 158 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
        +'<ellipse cx="72" cy="70" rx="66" ry="5" fill="rgba(0,0,0,.35)"/>'
        +'<g><rect x="26" y="4" width="26" height="14" rx="2" fill="#c9c4f7"/><rect x="37.5" y="4" width="3" height="14" fill="#8b83ff"/></g>'
        +'<rect x="4" y="20" width="96" height="34" rx="6" fill="#f4f6fb"/><rect x="4" y="44" width="96" height="8" fill="#4f46e5"/>'
        +'<text x="12" y="37" font-family="Arial" font-size="11" font-weight="800" letter-spacing="1" fill="#10131e">HAUSLINE</text>'
        +'<path d="M100 26 h30 a6 6 0 0 1 5 3 l7 12 a4 4 0 0 1 .6 2 v9 a2 2 0 0 1 -2 2 h-40.6 a2 2 0 0 1 -2 -2 V28 a2 2 0 0 1 2 -2 z" fill="#f4f6fb"/>'
        +'<path d="M129 30 h4 a3 3 0 0 1 2.5 1.4 l5.2 8.6 h-11.7 z" fill="#2b3145"/>'
        +'<g class="cam-wheel"><circle cx="30" cy="56" r="10" fill="#141826"/><circle cx="30" cy="56" r="3.4" fill="#4f46e5"/></g>'
        +'<g class="cam-wheel"><circle cx="112" cy="56" r="10" fill="#141826"/><circle cx="112" cy="56" r="3.4" fill="#4f46e5"/></g></svg></div>'
        +'<div class="cam-t">'+esc(texto||"Creando su pedido…")+' <b>🚚</b></div><div class="cam-s">Un momento, estamos registrando su pedido…</div></div>';
      document.body.appendChild(ov); document.body.style.overflow="hidden";
    }catch(_){}
  }

  var comprobanteSubido=false; // se pone true al subir el comprobante en este dispositivo
  // Diálogo modal reutilizable. cuerpo puede llevar HTML seguro. Devuelve Promise<boolean>
  // (true = botón principal / ok, false = cancelar / cerrar).
  function dlg(o){
    return new Promise(function(resolve){
      var ov=document.createElement("div"); ov.className="dlg-ov";
      ov.innerHTML='<div class="dlg" role="dialog" aria-modal="true"><div class="dlg-ic '+(o.tono||"warn")+'">'+(o.icon||ICON.alert)+'</div><h3>'+esc(o.titulo)+'</h3><p>'+(o.cuerpo||"")+'</p><div class="dlg-btns"><button class="btn dlg-ok">'+esc(o.okTxt||"Continuar")+'</button>'+(o.cancelTxt?'<button class="btn-ghost dlg-cancel">'+esc(o.cancelTxt)+'</button>':'')+'</div></div>';
      document.body.appendChild(ov); document.body.style.overflow="hidden";
      requestAnimationFrame(function(){ ov.classList.add("show"); });
      function done(v){ ov.classList.remove("show"); document.body.style.overflow=""; setTimeout(function(){ try{ov.remove();}catch(_){}} ,200); resolve(v); }
      ov.addEventListener("click", function(e){ if(e.target===ov) done(false); });
      ov.querySelector(".dlg-ok").addEventListener("click", function(){ done(true); });
      var c=ov.querySelector(".dlg-cancel"); if(c) c.addEventListener("click", function(){ done(false); });
    });
  }

  // ---- Progreso ----
  function progreso(n){
    function step(i,lb){ var c=n>i?"done":(n===i?"on":""); return '<div class="prog-step '+c+'"><span class="prog-dot">'+(n>i?"✓":i)+'</span><span class="prog-lb">'+lb+'</span></div>'; }
    function line(i){ return '<div class="prog-line'+(n>i?" on":"")+'"></div>'; }
    $("prog").innerHTML = '<div class="prog">'+step(1,"Información")+line(1)+step(2,"Pago")+line(2)+step(3,"Confirmación")+'</div>';
  }

  // ---- Pago con TARJETA (Pocket) ----
  // Los precios del catálogo son con TRANSFERENCIA. Con tarjeta cada precio lleva la comisión de
  // Pocket encima (precioTarjeta, config.js). La base hace el mismo cálculo al crear el pedido
  // (public.precio_metodo), así que el monto que ve el cliente es el que queda guardado.
  // Pocket NO es pasarela: el link de pago se hace a mano, por eso el cliente lo pide por WhatsApp.
  var TARJ = (typeof HAUSLINE_TARJETA!=="undefined" && HAUSLINE_TARJETA && HAUSLINE_TARJETA.activo) ? HAUSLINE_TARJETA : null;
  function tj(v, metodo){ return (metodo==="tarjeta" && typeof precioTarjeta==="function") ? precioTarjeta(v) : (Number(v)||0); }
  function metodoExtra(ct){ return (ct && ct.metodo==="tarjeta") ? { p_metodo:"tarjeta" } : {}; }
  // El país solo se manda si NO es Nicaragua (la base cobra el envío internacional y el total).
  function paisExtra(ct){ return (ct && esIntlPais(ct.pais)) ? { p_pais:ct.pais } : {}; }
  function waTarjeta(codigo, monto, nombre){
    return "https://wa.me/"+WA+"?text="+encodeURIComponent("Hola"+(nombre?", soy "+nombre:"")+". Quiero pagar con tarjeta mi pedido "+codigo+" por "+usd(monto)+" ("+nio(cordobas(monto))+"). ¿Me envía el link de pago, por favor?");
  }
  function panelTarjetaHTML(monto){
    var marcas = TARJ ? TARJ.marcas : "Visa o Mastercard", no = TARJ ? TARJ.noAcepta : "American Express";
    return '<div class="panel rv"><h1 class="panel-h">Pago con tarjeta</h1>'
      + '<p class="panel-sub">Le enviamos un <b>link de pago seguro</b> por WhatsApp para pagar con su tarjeta de crédito o débito.</p>'
      + '<div class="kv"><span class="kv-k">Monto a pagar</span><span class="kv-v mono">'+usd(monto)+' · '+nio(cordobas(monto))+'</span></div>'
      + '<div class="kv"><span class="kv-k">Tarjetas</span><span class="kv-v">'+(LOGOS||esc(marcas))+'</span></div>'
      + '<div class="note" style="margin-top:12px">No aceptamos <b>'+esc(no)+'</b>.</div></div>';
  }
  function errorTarjeta(e){
    var m = String((e && e.message) || "");
    return /PGRST202|Could not find the function|p_metodo/i.test(m)
      ? "El pago con tarjeta todavía no está disponible. Elija transferencia o escríbanos por WhatsApp."
      : explicarError(e, "crear").texto;
  }

  // ---- Anticipo al apartar ----
  // Por producto: su monto fijo "Apartar con" (× cantidad, sin pasar del total de la línea) o,
  // si no tiene, el 50 %. Espejo de public.anticipo_linea (la base es la que manda).
  function anticipoTotal(items, total, bruto){
    var f = bruto>0 ? total/bruto : 1;
    var s = items.reduce(function(acc,it){ var neto=(Number(it.lineTotal)||0)*f, fijo=Number(it.anticipo)||0; return acc + (fijo>0 ? Math.min(neto, fijo*(Number(it.cantidad)||1)) : neto*0.5); },0);
    return Math.round(s*100)/100;
  }
  function conAnticipoFijo(items){ return items.some(function(it){ return Number(it.anticipo)>0; }); }

  // ---- Resumen del pedido (columna lateral) ----
  // o = { items:[{nombre,marca,imagen,cantidad,lineTotal}], subtotal, descuento, cuponCodigo,
  //       total, ahora, parcial, codigo, envioDias }
  function resumenHTML(o){
    var filas = o.items.map(function(it){
      var f=imgUrl(it.imagen);
      return '<div class="sum-item"><div class="sum-thumb-wrap">'
        + (f?'<img class="sum-thumb" src="'+esc(f)+'" alt="" onerror="this.style.visibility=\'hidden\'">':'<div class="sum-thumb"></div>')
        + ((Number(it.cantidad)||1)>1?'<span class="sum-qty">'+(Number(it.cantidad)||1)+'</span>':'')
        + '</div><div class="sum-info"><b>'+esc(it.nombre)+'</b>'+(it.marca||it.talla?'<small>'+[it.marca?esc(it.marca):'',it.talla?('Talla '+esc(it.talla)):''].filter(Boolean).join(' · ')+'</small>':'')+'</div>'
        + '<span class="sum-lp">'+usd(it.lineTotal)+'</span></div>';
    }).join("");
    var rows = '<div class="sum-row"><span>Subtotal</span><span class="v">'+usd(o.subtotal)+'</span></div>';
    if(o.descTransfer>0.004) rows += '<div class="sum-row"><span>Descuento</span><span class="v" style="color:var(--ok)">− '+usd(o.descTransfer)+'</span></div>';
    if(o.descuento>0) rows += '<div class="sum-row"><span>Descuento'+(o.cuponCodigo?" ("+esc(o.cuponCodigo)+")":"")+'</span><span class="v" style="color:var(--ok)">− '+usd(o.descuento)+'</span></div>';
    rows += '<div class="sum-row"><span>'+(o.envioIntl ? 'Envío internacional' : 'Envío')+'</span><span class="v">'
      + (o.envioIntl ? (Number(o.envioIntlMonto) > 0 ? usd(o.envioIntlMonto) : 'A cotizar') : o.faltaDir ? '<em class="sum-falta">Según su dirección</em>' : (ENVINC&&!o.sinEnvioInc) ? '<em class="sum-inc">Gratis</em>' : 'Por coordinar')+'</span></div>';
    var grand = '<div class="sum-grand"><span class="lb">'+(o.parcial?"Anticipo hoy":"Total a pagar")+'</span><span class="amt"><b>'+usd(o.ahora)+'</b><small>≈ '+nio(cordobas(o.ahora))+'</small></span></div>';
    var pill = o.parcial ? '<div style="text-align:right"><span class="sum-pill">'+(o.fijo?'Apartado':'Abono 50%')+' · total '+usd(o.total)+'</span></div>' : '';
    var code = o.codigo ? '<div class="sum-code"><span>Código de pedido</span><b>'+esc(o.codigo)+'</b></div>' : '';
    // Varios productos: se envían JUNTOS cuando todos estén listos.
    var unidades = o.items.reduce(function(s,it){ return s + (Number(it.cantidad)||1); }, 0);
    var juntos = unidades > 1 ? '<div class="sum-row" style="padding-top:8px;display:block;font-size:12.5px;line-height:1.5;color:var(--ink-2)">📦 Su pedido tiene '+unidades+' productos: se envían <b style="color:var(--ink)">todos juntos una vez que estén fabricados y revisados</b>.</div>' : '';
    var dias = o.envioDias ? '<div class="sum-row" style="padding-top:8px"><span>Entrega estimada</span><span class="v" style="font-family:var(--font)">'+esc(o.envioDias)+'</span></div>'
      + (o.envioDias === "Entrega inmediata"
          ? '<div class="sum-row" style="display:block;padding-top:4px;font-size:12px;line-height:1.5;color:var(--ink-2)">Este producto ya está en Nicaragua: se lo entregamos apenas confirmemos su pago.</div>'
        : /^(Llega aprox|Ya viene en camino)/.test(o.envioDias)
          ? '<div class="sum-row" style="display:block;padding-top:4px;font-size:12px;line-height:1.5;color:var(--ink-2)">Este producto ya fue comprado y viene en camino: se lo entregamos apenas llegue. Las fechas son aproximadas.</div>'
          : (typeof textoTiemposEnvio==="function" ? '<div class="sum-row" style="display:block;padding-top:4px;font-size:12px;line-height:1.5;color:var(--ink-2)">'+esc(textoTiemposEnvio(ENVCFG[o.envioFlag]||ENVCFG.estandar, o.prep||null))+'</div>' : '')) : '';
    // Aviso de demora extendida (producto de un proveedor que tarda más).
    var demora = (o.demora && typeof textoAvisoDemora==="function") ? '<div class="sum-row" style="margin-top:8px;display:block;padding:10px 12px;border:1px solid #f0c36d;background:#fff7e6;border-radius:10px;font-size:12.5px;line-height:1.5;color:#6b4a0c">⏳ '+esc(textoAvisoDemora(o.demora))+'</div>' : '';
    return '<div class="sumcard rv"><h3 class="sum-h">Su pedido</h3>'+filas+'<div class="sum-sep"></div>'+rows+dias+demora+juntos+grand+pill+code
      + '<div class="sum-trust"><span>'+ICON.shield+' Garantía de fábrica</span><span>'+ICON.truck+' Seguimiento en vivo</span></div></div>';
  }

  // ---- Lectura de solicitudes ----
  function leerCodigos(){
    var p=new URLSearchParams(location.search); var raw=p.get("c")||p.get("codigo")||p.get("sol")||"";
    if(!raw && location.hash) raw=location.hash.replace(/^#/,"");
    return raw.split(",").map(function(s){ return s.trim().toUpperCase(); }).filter(Boolean).slice(0,10);
  }
  async function fetchGrupo(codigo){
    var res=await fetch(SB_URL+"rpc/obtener_solicitud_grupo",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_codigo:codigo})});
    if(!res.ok) return null; var data=await res.json(); return (Array.isArray(data)&&data.length)?data:null;
  }
  async function fetchSolicitud(codigo){
    var res=await fetch(SB_URL+"rpc/obtener_solicitud_publica",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_codigo:codigo})});
    if(!res.ok) throw new Error("HTTP "+res.status); var data=await res.json(); return (data&&data.codigo)?data:null;
  }

  // Promociones automáticas: se aplican SOLAS (sin código) cuando el carrito cumple una
  // condición y NO hay cupón. El servidor las aplica de forma autoritativa al crear el
  // pedido; acá solo las usamos para PINTAR el descuento en el resumen. Se cargan una vez.
  var PROMOS=[], promosCargadas=false;
  async function cargarPromos(){
    if(promosCargadas) return PROMOS;
    promosCargadas=true;
    try{ var r=await fetch(SB_URL+"rpc/promociones_activas",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:"{}"}); if(r.ok){ var d=await r.json(); if(Array.isArray(d)) PROMOS=d; } }catch(_){}
    return PROMOS;
  }
  function descFuente(tipo, valor, base){ var d = tipo==="porcentaje" ? base*Number(valor)/100 : Math.min(Number(valor), base); return Math.round(d*100)/100; }
  // La MEJOR promo que cumpla la condición (la que dé más descuento). null si ninguna.
  function mejorPromo(base, cant){
    var mejor=null, mejorDesc=0;
    PROMOS.forEach(function(p){
      var ok = p.condicion_tipo==="cantidad" ? (Number(cant)>=Number(p.condicion_valor)) : (Number(base)>=Number(p.condicion_valor));
      if(!ok) return;
      var d = descFuente(p.tipo, p.valor, base);
      if(d>mejorDesc){ mejorDesc=d; mejor=p; }
    });
    return mejor;
  }
  function calcular(items){
    var now=Date.now();
    var pagado=items.length>0 && items.every(function(s){ return s.estado==="confirmada"; });
    var pendientes=items.filter(function(s){ return s.estado==="pendiente" && new Date(s.vence_at).getTime()>now; });
    var estado=pagado?"pagado":(pendientes.length?"pendiente":"vencido");
    var total=items.reduce(function(t,s){ return t+(Number(s.total)||0); },0);
    var ahora=items.reduce(function(t,s){ return t+(Number(s.abono)||0); },0);
    var vence=items.reduce(function(m,s){ var v=new Date(s.vence_at).getTime(); return (m===null||v<m)?v:m; },null);
    var todos50=items.every(function(s){ return s.pago_tipo==="50"; });
    return { estado:estado, total:total, ahora:ahora, vence:vence, parcial:todos50 && ahora<total, fijo:todos50 && Math.abs(ahora-Math.round(total*50)/100)>0.05 };
  }

  // =========================== PASO 1 · INFORMACIÓN ===========================
  var PAISES=["Nicaragua","Costa Rica","Panamá","Honduras","El Salvador","Guatemala","Belice","México","Estados Unidos","Canadá","Colombia","Venezuela","Ecuador","Perú","Bolivia","Chile","Argentina","Uruguay","Paraguay","Brasil","República Dominicana","Cuba","Puerto Rico","Haití","Jamaica","Trinidad y Tobago","España","Portugal","Francia","Italia","Alemania","Reino Unido","Irlanda","Países Bajos","Bélgica","Luxemburgo","Suiza","Austria","Dinamarca","Noruega","Suecia","Finlandia","Islandia","Polonia","República Checa","Eslovaquia","Hungría","Rumanía","Bulgaria","Grecia","Croacia","Eslovenia","Serbia","Ucrania","Rusia","Turquía","Israel","Emiratos Árabes Unidos","Catar","Arabia Saudita","Kuwait","Baréin","Omán","Jordania","Líbano","Egipto","Marruecos","Argelia","Túnez","Sudáfrica","Nigeria","Kenia","Ghana","Etiopía","China","Japón","Corea del Sur","Taiwán","Hong Kong","Singapur","Malasia","Tailandia","Vietnam","Filipinas","Indonesia","India","Pakistán","Bangladés","Sri Lanka","Australia","Nueva Zelanda","Otro país"];
  var DEPTOS=["Managua","Masaya","Carazo","Granada","Rivas","León","Chinandega","Estelí","Madriz","Nueva Segovia","Matagalpa","Jinotega","Boaco","Chontales","Río San Juan","RACCN (Costa Caribe Norte)","RACCS (Costa Caribe Sur)"];

  // Países con bandera (ISO2) y código telefónico, para el selector buscable y el prefijo del
  // teléfono. Nicaragua primero; el resto ordenado alfabéticamente. { n:nombre, i:ISO2, d:dial }
  var PAISES_DATA=[
    {n:"Nicaragua",i:"NI",d:"505"},
    {n:"Alemania",i:"DE",d:"49"},{n:"Arabia Saudita",i:"SA",d:"966"},{n:"Argelia",i:"DZ",d:"213"},{n:"Argentina",i:"AR",d:"54"},{n:"Australia",i:"AU",d:"61"},{n:"Austria",i:"AT",d:"43"},
    {n:"Bahamas",i:"BS",d:"1"},{n:"Bangladés",i:"BD",d:"880"},{n:"Baréin",i:"BH",d:"973"},{n:"Bélgica",i:"BE",d:"32"},{n:"Belice",i:"BZ",d:"501"},{n:"Bolivia",i:"BO",d:"591"},{n:"Brasil",i:"BR",d:"55"},{n:"Bulgaria",i:"BG",d:"359"},
    {n:"Canadá",i:"CA",d:"1"},{n:"Catar",i:"QA",d:"974"},{n:"Chile",i:"CL",d:"56"},{n:"China",i:"CN",d:"86"},{n:"Chipre",i:"CY",d:"357"},{n:"Colombia",i:"CO",d:"57"},{n:"Corea del Sur",i:"KR",d:"82"},{n:"Costa Rica",i:"CR",d:"506"},{n:"Croacia",i:"HR",d:"385"},{n:"Cuba",i:"CU",d:"53"},
    {n:"Dinamarca",i:"DK",d:"45"},{n:"Ecuador",i:"EC",d:"593"},{n:"Egipto",i:"EG",d:"20"},{n:"El Salvador",i:"SV",d:"503"},{n:"Emiratos Árabes Unidos",i:"AE",d:"971"},{n:"Eslovaquia",i:"SK",d:"421"},{n:"Eslovenia",i:"SI",d:"386"},{n:"España",i:"ES",d:"34"},{n:"Estados Unidos",i:"US",d:"1"},{n:"Estonia",i:"EE",d:"372"},{n:"Etiopía",i:"ET",d:"251"},
    {n:"Filipinas",i:"PH",d:"63"},{n:"Finlandia",i:"FI",d:"358"},{n:"Francia",i:"FR",d:"33"},{n:"Ghana",i:"GH",d:"233"},{n:"Grecia",i:"GR",d:"30"},{n:"Guatemala",i:"GT",d:"502"},{n:"Guyana",i:"GY",d:"592"},
    {n:"Haití",i:"HT",d:"509"},{n:"Honduras",i:"HN",d:"504"},{n:"Hong Kong",i:"HK",d:"852"},{n:"Hungría",i:"HU",d:"36"},{n:"India",i:"IN",d:"91"},{n:"Indonesia",i:"ID",d:"62"},{n:"Irlanda",i:"IE",d:"353"},{n:"Islandia",i:"IS",d:"354"},{n:"Israel",i:"IL",d:"972"},{n:"Italia",i:"IT",d:"39"},
    {n:"Jamaica",i:"JM",d:"1"},{n:"Japón",i:"JP",d:"81"},{n:"Jordania",i:"JO",d:"962"},{n:"Kenia",i:"KE",d:"254"},{n:"Kuwait",i:"KW",d:"965"},{n:"Líbano",i:"LB",d:"961"},{n:"Luxemburgo",i:"LU",d:"352"},
    {n:"Malasia",i:"MY",d:"60"},{n:"Marruecos",i:"MA",d:"212"},{n:"México",i:"MX",d:"52"},{n:"Nigeria",i:"NG",d:"234"},{n:"Noruega",i:"NO",d:"47"},{n:"Nueva Zelanda",i:"NZ",d:"64"},{n:"Omán",i:"OM",d:"968"},
    {n:"Países Bajos",i:"NL",d:"31"},{n:"Pakistán",i:"PK",d:"92"},{n:"Panamá",i:"PA",d:"507"},{n:"Paraguay",i:"PY",d:"595"},{n:"Perú",i:"PE",d:"51"},{n:"Polonia",i:"PL",d:"48"},{n:"Portugal",i:"PT",d:"351"},{n:"Puerto Rico",i:"PR",d:"1"},
    {n:"Reino Unido",i:"GB",d:"44"},{n:"República Checa",i:"CZ",d:"420"},{n:"República Dominicana",i:"DO",d:"1"},{n:"Rumanía",i:"RO",d:"40"},{n:"Rusia",i:"RU",d:"7"},{n:"Serbia",i:"RS",d:"381"},{n:"Singapur",i:"SG",d:"65"},{n:"Sudáfrica",i:"ZA",d:"27"},{n:"Suecia",i:"SE",d:"46"},{n:"Suiza",i:"CH",d:"41"},{n:"Sri Lanka",i:"LK",d:"94"},
    {n:"Tailandia",i:"TH",d:"66"},{n:"Taiwán",i:"TW",d:"886"},{n:"Trinidad y Tobago",i:"TT",d:"1"},{n:"Túnez",i:"TN",d:"216"},{n:"Turquía",i:"TR",d:"90"},{n:"Ucrania",i:"UA",d:"380"},{n:"Uruguay",i:"UY",d:"598"},{n:"Venezuela",i:"VE",d:"58"},{n:"Vietnam",i:"VN",d:"84"}
  ];
  function flag(iso){ if(!iso||iso.length!==2) return "🏳️"; try{ return String.fromCodePoint(0x1F1E6+iso.charCodeAt(0)-65)+String.fromCodePoint(0x1F1E6+iso.charCodeAt(1)-65); }catch(e){ return "🏳️"; } }
  function paisPorNombre(n){ return PAISES_DATA.find(function(p){ return p.n===n; }) || PAISES_DATA[0]; }

  // Selector de país buscable (bandera + código). Popover reutilizable: para el campo País
  // y para el prefijo (+código) del teléfono. cb recibe el país elegido {n,i,d}.
  var PAIS_CB=null;
  function abrirPaisPicker(cb){
    PAIS_CB=cb;
    var ov=$("paisOv");
    if(!ov){
      ov=document.createElement("div"); ov.id="paisOv"; ov.className="pais-ov";
      ov.innerHTML='<div class="pais-sheet"><div class="pais-top"><b>Elija su país</b><button type="button" class="pais-close" aria-label="Cerrar">&times;</button></div><div class="pais-search"><input id="paisInp" placeholder="Buscar país o código…" autocomplete="off"></div><div class="pais-list" id="paisList"></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener("click", function(e){ if(e.target===ov||e.target.closest(".pais-close")) cerrarPaisPicker(); });
      $("paisInp").addEventListener("input", function(){ pintarPaisList(this.value); });
    }
    ov.classList.add("show"); document.body.style.overflow="hidden"; pintarPaisList("");
    setTimeout(function(){ var i=$("paisInp"); if(i){ i.value=""; i.focus(); } },40);
  }
  function cerrarPaisPicker(){ var ov=$("paisOv"); if(ov) ov.classList.remove("show"); document.body.style.overflow=""; PAIS_CB=null; }
  function pintarPaisList(q){
    q=(q||"").trim().toLowerCase(); var list=$("paisList"); if(!list) return;
    var qd=q.replace(/\D/g,"");
    var arr=PAISES_DATA.filter(function(p){ return !q || p.n.toLowerCase().indexOf(q)>=0 || (qd && p.d.indexOf(qd)>=0); });
    list.innerHTML=arr.map(function(p){ return '<button type="button" class="pais-row" data-i="'+p.i+'"><span class="pais-fl">'+flag(p.i)+'</span><span class="pais-nm">'+esc(p.n)+'</span><span class="pais-dc">+'+p.d+'</span></button>'; }).join("") || '<div class="pais-empty">Sin resultados</div>';
    list.querySelectorAll(".pais-row").forEach(function(b){ b.addEventListener("click", function(){ var p=PAISES_DATA.find(function(x){return x.i===b.getAttribute("data-i");}); var cb=PAIS_CB; cerrarPaisPicker(); if(cb&&p) cb(p); }); });
  }
  // Nicaragua: departamento + dirección de entrega (queda guardada en el cliente para coordinar el
  // envío cuando el pedido esté disponible; se le pide confirmarla en ese momento).
  function ubicNI(){ return '<div class="field"><label class="label">Departamento / ciudad *</label><select class="select" name="departamento" required><option value="">Seleccione su departamento</option>'+DEPTOS.map(function(d){return '<option>'+esc(d)+'</option>';}).join("")+'</select></div>'
    +'<div class="field"><label class="label">Municipio o ciudad *</label><input class="input" name="municipio" autocomplete="address-level2" placeholder="Ej. Masatepe" required></div>'
    +'<div class="field"><label class="label">Dirección de entrega *</label><input class="input" name="direccion" autocomplete="street-address" placeholder="Barrio, calle, número de casa" required></div>'
    +'<div class="field"><label class="label">Punto de referencia</label><input class="input" name="ref" placeholder="Ej. Frente al parque, portón negro (opcional)"></div>'
; }
  function ubicIntl(){ return '<div class="row"><div class="field"><label class="label">Ciudad *</label><input class="input" name="ciudad" autocomplete="address-level2" placeholder="Ej. Miami" required></div><div class="field"><label class="label">Estado / Provincia</label><input class="input" name="estado" autocomplete="address-level1" placeholder="Opcional"></div></div>'
    +'<div class="field"><label class="label">Dirección completa *</label><input class="input" name="direccion" autocomplete="street-address" placeholder="Calle, número, apto." required></div>'
    +'<div class="row"><div class="field"><label class="label">Código postal</label><input class="input" name="cp" autocomplete="postal-code" placeholder="Opcional"></div><div class="field"><label class="label">Referencia</label><input class="input" name="ref" placeholder="Opcional"></div></div>'
    +'<div class="note">🌍 <b>Envío internacional:</b> se suman '+usd(ENVINTL)+' de envío a su compra y el pedido se paga completo con link de pago (tarjeta), sin abono del 50 %. El tiempo de entrega se lo confirmamos por WhatsApp.</div>'; }
  // Lee y valida la ubicación. `pais` es el objeto {n,i,d} del selector.
  // ---- Datos correctos: con ellos se envía y se cobra, así que se revisan campo por campo ----
  var DOMINIOS_MAL={ "gmial.com":"gmail.com","gmai.com":"gmail.com","gmal.com":"gmail.com","gamil.com":"gmail.com","gmail.co":"gmail.com","gmail.con":"gmail.com","gmail.cm":"gmail.com","gmail.om":"gmail.com","gmaill.com":"gmail.com","gmil.com":"gmail.com","hotmial.com":"hotmail.com","hotmal.com":"hotmail.com","hotmai.com":"hotmail.com","hotmail.con":"hotmail.com","hotmail.co":"hotmail.com","outlok.com":"outlook.com","outlook.con":"outlook.com","yaho.com":"yahoo.com","yahoo.con":"yahoo.com","iclod.com":"icloud.com","icloud.con":"icloud.com" };
  function correoCorregido(c){ var p=String(c||"").trim().toLowerCase().split("@"); return p.length===2 && DOMINIOS_MAL[p[1]] ? p[0]+"@"+DOMINIOS_MAL[p[1]] : ""; }
  function telLimpio(v, dial){ var n=String(v||"").replace(/\D/g,""); if(n.slice(0,2)==="00") n=n.slice(2); if(dial==="505" && n.length===11 && n.slice(0,3)==="505") n=n.slice(3); return n; }
  // Devuelve qué está mal en un campo ("" = correcto).
  function problemaCampo(n, v, dial, intl){
    v=String(v||"").trim();
    if(n==="nombre") return v.split(/\s+/).filter(function(x){ return x.length>=2; }).length>=2 ? "" : "Escriba su nombre y apellido.";
    if(n==="whatsapp"){ var t=telLimpio(v, dial); return dial==="505" ? (/^[578]\d{7}$/.test(t) ? "" : "Revise su WhatsApp: son 8 dígitos (ej. 8890 1122).") : (t.length>=7 && t.length<=15 ? "" : "Introduzca un número de WhatsApp válido."); }
    if(n==="correo") return !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "El correo no es válido. Revíselo (ej. nombre@correo.com)." : correoCorregido(v) ? "Revise su correo. ¿Es "+correoCorregido(v)+"?" : "";
    if(n==="municipio") return v.length>=3 ? "" : "Escriba su municipio o ciudad.";
    if(n==="direccion") return v.length>=(intl?5:8) && /\s/.test(v) ? "" : "Falta detallar la dirección. Ejemplo: Barrio Guanuca, del parque 2 cuadras al sur, casa 14.";
    return "";
  }
  function leerUbic(form, pais){
    var nombre = pais ? pais.n : "Nicaragua";
    if(nombre==="Nicaragua"){
      var d=form.departamento?form.departamento.value:"", dn=form.direccion?form.direccion.value.trim():"", rn=form.ref?form.ref.value.trim():"";
      var mu=form.municipio?form.municipio.value.trim():"", malDir=problemaCampo("direccion",dn), malMu=problemaCampo("municipio",mu);
      return { ok:!!d&&!malDir&&!malMu, pais:nombre, ciudad:d, municipio:mu, direccion:[dn?(dn+(mu&&mu.toLowerCase()!==d.toLowerCase()?", "+mu:"")):"", rn?("Ref: "+rn):""].filter(Boolean).join(" · ")||null, intl:false, err:!d?"Elija su departamento.":malMu||malDir };
    }
    var ci=form.ciudad?form.ciudad.value.trim():"", di=form.direccion?form.direccion.value.trim():"";
    var est=form.estado?form.estado.value.trim():"", cp=form.cp?form.cp.value.trim():"", ref=form.ref?form.ref.value.trim():"";
    var dir=[di, est, cp?("CP "+cp):"", ref?("Ref: "+ref):""].filter(Boolean).join(" · ");
    return { ok:!!(ci&&di), pais:nombre, ciudad:ci?(ci+", "+nombre):nombre, direccion:dir||null, intl:true, err:"Complete su ciudad y dirección." };
  }
  function recordarPedido(codigo, producto){ try{ var a=JSON.parse(localStorage.getItem("hausline_pedidos")||"[]"); a.push({codigo:String(codigo),producto:producto||"",ts:Date.now()}); localStorage.setItem("hausline_pedidos",JSON.stringify(a.slice(-6))); }catch(e){} }
  function suscribir(correo,nombre,optin){ if(!optin||!correo) return; try{ fetch(SB_URL+"rpc/suscribir_publico",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_correo:correo,p_nombre:nombre||null,p_fuente:"checkout"})}).catch(function(){}); }catch(e){} }
  function guardarGcr(codigo,correo,envio){ try{ if(!codigo||!correo) return; var dias=envio==="rapido"?20:25; var f=new Date(Date.now()+dias*86400000); var fecha=f.getFullYear()+"-"+String(f.getMonth()+1).padStart(2,"0")+"-"+String(f.getDate()).padStart(2,"0"); sessionStorage.setItem("hausline_gcr",JSON.stringify({order_id:String(codigo),email:String(correo),estimated_delivery_date:fecha})); }catch(e){} }

  function renderInfo(){
    progreso(1);
    var pend=leerPend();
    if(!pend){ estado("No hay un pedido en curso","Elija un producto en la tienda y toque “Encargar” para empezar su compra."); return; }
    var esCarrito=pend.tipo==="carrito";
    var pago="total", cupon=null;
    // Cómo va a pagar: transferencia (precio del catálogo) o tarjeta (con la comisión de Pocket).
    var metodo=(TARJ && ((pend.contacto && pend.contacto.metodo==="tarjeta") || (!pend.contacto && pend.metodo==="tarjeta"))) ? "tarjeta" : "transferencia";
    // Eligió la forma de pago en el producto: se muestra fija (con "Cambiar"), sin las dos opciones.
    var metodoFijo=!!(TARJ && pend.metodo);
    var cant=esCarrito?1:Math.max(1,parseInt(pend.opts.cantidad,10)||1);
    // Productos con "Apartar con $X" (panel): SOLO se apartan con ese monto (sin pagar todo ni 50 %)
    // y van con envío estándar (sin recargo de rápido).
    var esFijo=function(it){ return Number(it && it.anticipo)>0; };
    var soloApartar=!inmediataPend(pend) && (esCarrito ? pend.items.some(esFijo) : esFijo(pend.producto));
    if(soloApartar) pago="50";
    // Con tarjeta solo se paga el total (sin 50 % ni apartado).
    if(metodo==="tarjeta") pago="total";
    var envioFlag=esCarrito?(pend.items.some(function(it){return it.envio==="rapido" && !esFijo(it);})?"rapido":"estandar"):(pend.opts.envio==="rapido" && !esFijo(pend.producto)?"rapido":"estandar");
    var intlFlag=false;
    var paisSel=PAISES_DATA[0], dialSel=PAISES_DATA[0], telManual=false; // Nicaragua por defecto
    // Forma de pago: elegida en el producto o al volver del paso 2; si viene del carrito, la elige aquí.
    var elegido=!TARJ || !!pend.metodo || !!pend.contacto;
    var prev=pend.contacto||null, dirOk=false;
    if(prev){
      paisSel=paisPorNombre(prev.pais); intlFlag=paisSel.n!=="Nicaragua"; telManual=true;
      var dd=(String(prev.whatsapp||"").match(/^\+(\d+) /)||[])[1];
      dialSel=(dd===paisSel.d?paisSel:PAISES_DATA.find(function(p){ return p.d===dd; }))||paisSel;
      if(prev.cupon) cupon=prev.cupon;
      if(prev.pago==="50" && metodo!=="tarjeta" && !inmediataPend(pend)) pago="50";
    }
    // Fuera de Nicaragua se paga completo (sin 50 % ni apartado).
    if(intlFlag) pago="total";

    function recargoDe(envio,c,fijo){ return envio==="rapido" && !fijo?(Number(ENVCFG.rapido.recargo)||0)*c:0; }
    function descCupon(base){ if(!cupon) return 0; var d=cupon.tipo==="porcentaje"?base*cupon.valor/100:Math.min(cupon.valor,base); return Math.round(d*100)/100; }
    function calc(){
      var bruto=0, items=[];
      if(esCarrito){ pend.items.forEach(function(it){ var c=Number(it.cantidad)||1; var lp=tj(it.precioUnitario,metodo)*c+tj(recargoDe(it.envio,c,esFijo(it)),metodo); bruto+=lp; items.push({nombre:it.nombre,marca:it.marca,talla:it.talla,imagen:it.imagen,cantidad:c,lineTotal:lp,anticipo:(esFijo(it)?tj(it.anticipo,metodo):it.anticipo)}); }); }
      else { var lp=tj(pend.producto.precio,metodo)*cant+tj(recargoDe(pend.opts.envio,cant,esFijo(pend.producto)),metodo); bruto=lp; items.push({nombre:pend.producto.nombre,marca:pend.producto.marca,talla:pend.opts.talla,imagen:pend.producto.imagen,cantidad:cant,lineTotal:lp,anticipo:(esFijo(pend.producto)?tj(pend.producto.anticipo,metodo):pend.producto.anticipo)}); }
      bruto=Math.round(bruto*100)/100;
      var totalCant=items.reduce(function(n,i){ return n+(Number(i.cantidad)||1); },0);
      // Cupón (si lo escribió) tiene prioridad; si no, la mejor promo automática aplicable.
      var desc=0, descLabel="";
      if(cupon){ desc=descCupon(bruto); descLabel=cupon.codigo; }
      else { var pr=mejorPromo(bruto, totalCant); if(pr){ desc=descFuente(pr.tipo, pr.valor, bruto); descLabel="Promo: "+pr.nombre; } }
      // Envío internacional: aparte del subtotal (no lleva descuento), sumado al total.
      var envIntl=intlFlag?envioIntlDe(metodo):0;
      var neto=Math.max(0,Math.round((bruto-desc)*100)/100), total=Math.round((neto+envIntl)*100)/100;
      return { items:items, subtotal:bruto, descuento:desc, descLabel:descLabel, total:total, envioIntl:envIntl, anticipo:anticipoTotal(items,neto,bruto), ahora:(pago==="50" && !intlFlag)?anticipoTotal(items,neto,bruto):total };
    }
    function totalCon(m){ var antes=metodo; metodo=m; var t=calc(); metodo=antes; return (pago==="50" && m!=="tarjeta" && !intlFlag) ? t.anticipo : t.total; }
    // Opciones de "¿Cuánto paga ahora?" según el método: con tarjeta solo el total.
    // Sin nada que elegir (otro país, tarjeta o entrega inmediata): no se muestra la pregunta;
    // queda la opción oculta para que el pedido se cree con pago completo.
    var PREG='<p class="label" style="margin:18px 0 8px">¿Cuánto paga ahora?</p>';
    function pagoTilesHTML(){
      if(intlFlag || metodo==="tarjeta" || inmediataPend(pend)) return '<div class="tiles" data-pago hidden><button type="button" class="tile sel" data-p="total"></button></div>';
      return PREG+pagoTilesOpc();
    }
    function pagoTilesOpc(){
      if(inmediataPend(pend)) return '<div class="tiles" data-pago><button type="button" class="tile sel" data-p="total"><b>Pago completo</b><small>Entrega inmediata: ya está en Nicaragua</small></button></div>';
      if(metodo==="tarjeta") return '<div class="tiles" data-pago><button type="button" class="tile sel" data-p="total"><b>Pago completo</b><small>Con tarjeta se paga el total del pedido</small></button></div>';
      if(intlFlag) return '<div class="tiles" data-pago><button type="button" class="tile sel" data-p="total"><b>Pago completo</b><small>Los envíos fuera de Nicaragua se pagan completos</small></button></div>';
      if(soloApartar) return '<div class="tiles" data-pago><button type="button" class="tile sel" data-p="50"><b>Apartar con <span data-apartar>'+usd(calc().anticipo)+'</span></b><small>El resto lo paga cuando el producto esté en Nicaragua</small></button></div>';
      return '<div class="tiles" data-pago><button type="button" class="tile'+(pago==="total"?" sel":"")+'" data-p="total"><b>Pagar todo</b><small>El total completo</small></button><button type="button" class="tile'+(pago==="50"?" sel":"")+'" data-p="50"><b>Abono 50%</b><small>La mitad ahora</small></button></div>';
    }
    function metodoTilesHTML(){
      var tr=totalCon("transferencia"), ta=totalCon("tarjeta"), pct=(TARJ && Number(TARJ.comision)) || 0; // el descuento por transferir, sin mezclar el abono del 50 %
      function card(m, titulo, sub, monto, extra){
        var on=elegido && metodo===m;
        return '<button type="button" class="pm'+(on?" sel":"")+'" data-m="'+m+'" aria-pressed="'+on+'"><span class="pm-radio"></span>'
          + '<span class="pm-txt"><b>'+titulo+'</b><small>'+sub+'</small>'+(m==="tarjeta"?LOGOS:'')+'</span>'
          + '<span class="pm-precio"><b>'+usd(monto)+'</b>'+(extra||'')+'</span></button>';
      }
      // Fuera de Nicaragua solo se cobra con link de pago (tarjeta): no se ofrece transferencia.
      if(intlFlag) return '<div class="pm-grid" data-metodo><div class="pm sel pm-fijo" data-m="tarjeta"><span class="pm-txt"><b>Pago con tarjeta (link de pago)</b><small>Le enviamos el link de pago seguro por WhatsApp. Se paga el total.</small>'+LOGOS+'</span><span class="pm-precio"><b>'+usd(ta)+'</b></span></div></div>'
        + '<p class="pm-nota">Para envíos fuera de Nicaragua el pago es solo con link de pago (tarjeta). No aceptamos '+esc(TARJ.noAcepta)+'.</p>';
      return '<div class="pm-grid" data-metodo>'
        + card("transferencia", "Transferencia bancaria", "Le damos las cuentas en el siguiente paso", tr, pct>0 ? '<em class="pm-off">'+pct+'% OFF</em>' : '')
        + card("tarjeta", "Tarjeta de crédito o débito", 'Le enviamos un link de pago seguro por WhatsApp', ta, '')
        + '</div>'
        + (elegido && metodo==="tarjeta" ? '<p class="pm-nota">No aceptamos '+esc(TARJ.noAcepta)+'.</p>' : '');
    }
    function sumOpts(){ var t=calc();
      // Transferencia: se muestra el precio de lista y el descuento aparte (no un precio "más bajo" a secas).
      var lista=null; if(TARJ && metodo==="transferencia"){ var antes=metodo; metodo="tarjeta"; lista=calc(); metodo=antes; }
      return { items:lista?lista.items:t.items, subtotal:lista?lista.subtotal:t.subtotal, descTransfer:lista?Math.round((lista.subtotal-t.subtotal)*100)/100:0, descuento:t.descuento, cuponCodigo:t.descLabel, total:t.total, ahora:t.ahora, parcial:pago==="50" && !intlFlag, fijo:conAnticipoFijo(t.items), envioDias:diasEnvio(envioFlag,pend), envioFlag:envioFlag, prep:prepPend(pend), demora:demoraPend(pend), envioIntl:intlFlag, envioIntlMonto:t.envioIntl, faltaDir:!dirOk };
    }
    function pintarResumen(){ var s=$("resumen"), m=usd(calc().ahora); if(s) s.innerHTML=resumenHTML(sumOpts());
      var t=$("ck").querySelector("[data-sumtot]"); if(t) t.textContent=m;
      var c=$("ck").querySelector("[data-continuar]"); if(c) c.textContent="Continuar con el pago · "+m; }

    // Meta Pixel: entró al paso 1 del checkout (empezó a comprar).
    if(typeof fbq==="function"){
      var _ic=calc();
      fbq("track", "InitiateCheckout", {
        value:_ic.total, currency:"USD", content_type:"product",
        num_items:_ic.items.reduce(function(n,i){ return n+(Number(i.cantidad)||1); },0),
        content_ids: esCarrito ? pend.items.map(function(it){ return it.codigo; }) : [pend.producto.codigo]
      });
    }

    function cuponHTML(){
      if(cupon){ var et=cupon.tipo==="porcentaje"?(cupon.valor+"%"):("US$ "+Number(cupon.valor).toFixed(2)); return '<div class="cup-on">🎟️ <b>'+esc(cupon.codigo)+'</b> · '+esc(et)+' <button type="button" class="cup-x" data-cupq>Quitar</button></div>'; }
      return '<div class="cup"><input class="input" type="text" data-cupc placeholder="Código (opcional)" autocomplete="off"><button type="button" class="cup-ap" data-cupap>Aplicar</button></div><div class="cup-err" data-cuperr hidden></div>';
    }

    $("ck").innerHTML = '<div class="grid">'
      + '<div class="col-main">'
      +   '<button class="back rv" data-volver>← Seguir comprando</button>'
      +   '<form class="ck-form" novalidate>'
      +   '<section class="panel paso rv" data-sec="1">'
      +     '<h1 class="panel-h paso-h"><span class="paso-n">1</span>Sus datos</h1>'
      +     '<div class="field"><label class="label">Nombre completo</label><input class="input" name="nombre" autocomplete="name" placeholder="Ej. María Gómez" required></div>'
      +     '<div class="field"><label class="label">WhatsApp</label><div class="tel"><button type="button" class="tel-code" data-dialbtn><span>'+flag(dialSel.i)+'</span><b data-dialtx>+'+dialSel.d+'</b>'+ICON.chev+'</button><input class="input tel-num" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="8890 1122" required></div></div>'
      +     '<div class="field"><label class="label">Correo electrónico</label><input class="input" name="correo" type="email" inputmode="email" autocomplete="email" placeholder="sucorreo@correo.com" required><p class="ayuda">Aquí le llega la confirmación y el seguimiento. Si no termina su pedido, le recordamos su carrito una sola vez.</p></div>'
      +     '<label class="check"><input type="checkbox" name="optin" checked> Quiero recibir novedades y ofertas de HAUSLINE por correo.</label>'
      +   '</section>'
      +   '<div class="paso-sig" data-sig="2"><button class="btn" type="button" data-sigbtn="1">Continuar con la entrega</button></div>'
      +   '<section class="panel paso" data-sec="2" hidden>'
      +     '<h2 class="panel-h paso-h"><span class="paso-n">2</span>Entrega</h2>'
      +     '<div class="field"><label class="label">País</label><button type="button" class="combo" data-paisbtn><span class="combo-fl">'+flag(paisSel.i)+'</span><span class="combo-tx" data-paistx>'+esc(paisSel.n)+'</span><span class="combo-ch">'+ICON.chev+'</span></button></div>'
      +     '<div data-ubic>'+(intlFlag?ubicIntl():ubicNI())+'</div>'
      +     (esCarrito?"":'<div class="row">'
      +       (pend.opts.talla?'<div class="field"><label class="label">Talla / detalle</label><input class="input" name="talla" placeholder="Talla o N/A" value="'+esc(pend.opts.talla)+'"></div>':"")
      +       '<div class="field" style="max-width:120px"><label class="label">Cantidad</label><input class="input" name="cantidad" type="number" min="1" max="20" value="'+cant+'"></div>'
      +     '</div>')
      +     '<div data-cotiza aria-live="polite"></div>'
      +   '</section>'
      +   '<div class="paso-sig" data-sig="3" hidden><button class="btn" type="button" data-sigbtn="2">Continuar con el pago</button></div>'
      +   '</form>'
      +   '<section class="panel paso" data-sec="3" hidden>'
      +     '<h2 class="panel-h paso-h"><span class="paso-n">3</span>Forma de pago</h2>'
      +     (TARJ ? '<div data-metodos-box>'+metodoTilesHTML()+'</div>' : '<p class="panel-sub">Pago por transferencia. En el siguiente paso ve las cuentas.</p>')
      +     '<div data-tras-metodo'+(elegido?'':' hidden')+'>'
      +       '<div data-pago-box>'+pagoTilesHTML()+'</div>'
      +       '<div class="field"><label class="label">Código de descuento</label><div data-cupon>'+cuponHTML()+'</div></div>'
      +       '<div class="err" data-err hidden></div>'
      +       '<button class="btn" style="margin-top:18px" data-continuar type="button">Continuar con el pago · '+usd(calc().ahora)+'</button>'
      +       '<p class="foot">No se cobra nada en línea. Si no coordina el pago en 24 h, el pedido se cancela solo.</p>'
      +     '</div>'
      +   '</section>'
      + '</div>'
      + '<aside class="col-side plegable"><button type="button" class="sum-tg" data-sumtg aria-expanded="false" aria-controls="resumen"><span>Ver su pedido</span>'+ICON.chev+'<b data-sumtot>'+usd(calc().ahora)+'</b></button><div id="resumen">'+resumenHTML(sumOpts())+'</div></aside>'
      + '</div>';

    var form=$("ck").querySelector(".ck-form");
    form.addEventListener("submit", function(e){ e.preventDefault(); });
    // Al volver del paso de pago, sus datos siguen escritos.
    if(prev){
      form.nombre.value=prev.nombre||""; form.correo.value=prev.correo||""; form.whatsapp.value=String(prev.whatsapp||"").replace(/^\+\d+ /,"");
      if(form.optin) form.optin.checked=prev.optin!==false;
      var pd=String(prev.direccion||"").split(" · Ref: ");
      if(form.municipio && prev.municipio){ form.municipio.value=prev.municipio; var cola=", "+prev.municipio; if(pd[0].slice(-cola.length)===cola) pd[0]=pd[0].slice(0,-cola.length); }
      if(form.direccion) form.direccion.value=pd[0]; if(form.ref && pd[1]) form.ref.value=pd[1];
      if(intlFlag){ if(form.ciudad) form.ciudad.value=String(prev.ciudad||"").replace(", "+paisSel.n,""); } else if(form.departamento) form.departamento.value=prev.ciudad||"";
    }
    // LOS PASOS APARECEN conforme el cliente completa el anterior. Una vez que un paso aparece,
    // se queda (si borra algo, solo pierde la marca de completo y se valida al continuar).
    function datosOk(){
      return ["nombre","whatsapp","correo"].every(function(n){ return !problemaCampo(n, form[n].value, dialSel.d); });
    }
    // Aviso debajo del campo al salir de él; si ya se corrigió, se quita mientras escribe.
    function ponerAviso(i, mal){
      var f=i.closest(".field"), av=f.querySelector(".campo-mal");
      if(!av){ av=document.createElement("p"); av.className="campo-mal"; av.setAttribute("role","alert"); f.appendChild(av); }
      av.textContent=mal; i.classList.add("mal");
    }
    // Botón "Continuar" de cada paso: si falta algo, lo marca y lleva al primer campo por corregir.
    function continuarPaso(n){
      revisarPasos();
      var sigue=paso(n+1); if(!sigue.hidden){ sigue.scrollIntoView({block:"start",behavior:"smooth"}); return; }
      var primero=null;
      (n===1?["nombre","whatsapp","correo"]:["departamento","municipio","ciudad","direccion"]).forEach(function(k){
        var i=form[k]; if(!i) return;
        var mal=k==="departamento"?(i.value?"":"Elija su departamento."):k==="ciudad"?(i.value.trim()?"":"Complete su ciudad y dirección."):problemaCampo(k, i.value, dialSel.d, intlFlag);
        if(mal){ ponerAviso(i, mal); primero=primero||i; }
      });
      if(primero){ primero.scrollIntoView({block:"center",behavior:"smooth"}); primero.focus({preventScroll:true}); }
    }
    $("ck").querySelectorAll("[data-sigbtn]").forEach(function(b){ b.addEventListener("click", function(){ continuarPaso(Number(b.getAttribute("data-sigbtn"))); }); });
    function avisarCampo(e){
      var i=e.target, n=i&&i.name; if(!/^(nombre|whatsapp|correo|departamento|ciudad|municipio|direccion)$/.test(n||"")) return;
      var f=i.closest(".field"), av=f.querySelector(".campo-mal"), mal=i.value.trim()?problemaCampo(n, i.value, dialSel.d, intlFlag):"";
      if(n==="correo" && correoCorregido(i.value)) mal=""; // ese aviso (con botón) lo pone correo-sugerencia.js
      if(!mal){ if(av) av.remove(); i.classList.remove("mal"); return; }
      if(e.type==="input" && !av) return;
      ponerAviso(i, mal);
    }
    ["input","focusout"].forEach(function(ev){ form.addEventListener(ev, avisarCampo); });
    function cotizaHTML(){
      if(!dirOk || intlFlag) return "";
      var dep=form.departamento.value;
      return ENVINC
        ? '<div class="cotiza"><span class="cotiza-ic">'+ICON.truck+'</span><span class="cotiza-tx"><b>Envío a '+esc(dep)+'</b><small>Se lo llevan hasta su casa</small></span><span class="cotiza-p"><b>Gratis</b></span></div>'
        : '<div class="cotiza"><span class="cotiza-ic">'+ICON.truck+'</span><span class="cotiza-tx"><b>Envío a '+esc(dep)+'</b><small>Le confirmamos el costo cuando su pedido esté listo</small></span></div>';
    }
    function paso(n){ return $("ck").querySelector('[data-sec="'+n+'"]'); }
    function sig(n, ver){ var e=$("ck").querySelector('[data-sig="'+n+'"]'); if(e) e.hidden=!ver; }
    function revisarPasos(){
      var ok1=datosOk(), antes=dirOk; dirOk=leerUbic(form, paisSel).ok;
      paso(1).classList.toggle("listo", ok1);
      if(ok1 && paso(2).hidden){ paso(2).hidden=false; sig(2,false); sig(3,true); }
      paso(2).classList.toggle("listo", dirOk);
      if(ok1 && dirOk && paso(3).hidden){ paso(3).hidden=false; sig(3,false); }
      paso(3).classList.toggle("listo", elegido);
      var tras=$("ck").querySelector("[data-tras-metodo]"); if(tras) tras.hidden=!elegido;
      var c=$("ck").querySelector("[data-cotiza]"), h=cotizaHTML(); if(c && c.getAttribute("data-h")!==h){ c.innerHTML=h; c.setAttribute("data-h",h); }
      if(antes!==dirOk) pintarResumen();
    }
    ["input","change","focusout"].forEach(function(ev){ form.addEventListener(ev, revisarPasos); });
    // CARRITO ABANDONADO: al escribir un correo válido se guarda el carrito (RPC
    // guardar_carrito_abandonado). Si en 2 h no termina el pedido, le llega UN correo con sus
    // productos (api/_automatico.js). Si lo termina, no se le escribe. Best-effort: nunca molesta.
    (function(){
      var ultimo="";
      function guardarCarrito(){
        var correo=(form.correo.value||"").trim().toLowerCase();
        if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(correo)) return;
        var t=calc(), fuente=esCarrito?pend.items:[{ codigo:pend.producto.codigo }];
        var items=t.items.map(function(it,i){ return { codigo:(fuente[i]&&fuente[i].codigo)||null, nombre:it.nombre||"", marca:it.marca||"", talla:it.talla||"", imagen:it.imagen||"", cantidad:it.cantidad||1, precio:Math.round((Number(it.lineTotal)||0)*100)/100 }; });
        var firma=correo+"|"+(form.nombre.value||"").trim()+"|"+JSON.stringify(items);
        if(firma===ultimo) return; ultimo=firma;
        try{ fetch(SB_URL+"rpc/guardar_carrito_abandonado",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_correo:correo,p_nombre:(form.nombre.value||"").trim()||null,p_items:items,p_total:t.total})}).catch(function(){}); }catch(_){}
      }
      if(form.correo){ form.correo.addEventListener("change", guardarCarrito); form.correo.addEventListener("blur", guardarCarrito); }
      if(form.nombre) form.nombre.addEventListener("change", guardarCarrito);
    })();
    var revs=$("ck").querySelectorAll(".rv"); for(var i=0;i<revs.length;i++) revs[i].style.animationDelay=Math.min(i*50,300)+"ms";
    $("ck").querySelector("[data-volver]").addEventListener("click", function(){ location.href="/"; });
    $("ck").querySelector("[data-sumtg]").addEventListener("click", function(){ var ab=this.parentNode.classList.toggle("abierto"); this.setAttribute("aria-expanded", ab?"true":"false"); this.firstChild.textContent=ab?"Ocultar su pedido":"Ver su pedido"; });
    function actualizarDial(){ var d=$("ck").querySelector("[data-dialbtn]"); if(!d) return; d.querySelector("span").textContent=flag(dialSel.i); d.querySelector("[data-dialtx]").textContent="+"+dialSel.d; }
    $("ck").querySelector("[data-paisbtn]").addEventListener("click", function(){ abrirPaisPicker(function(p){
      paisSel=p; intlFlag=p.n!=="Nicaragua";
      var b=$("ck").querySelector("[data-paisbtn]"); b.querySelector(".combo-fl").textContent=flag(p.i); b.querySelector("[data-paistx]").textContent=p.n;
      form.querySelector("[data-ubic]").innerHTML=intlFlag?ubicIntl():ubicNI();
      // El teléfono ya se escribió en el paso 1: no se le cambia el prefijo por elegir otro país.
      if(!telManual && !form.whatsapp.value.trim()){ dialSel=p; actualizarDial(); }
      // Fuera de Nicaragua: pago completo + envío internacional (se repintan opciones y montos).
      if(intlFlag) pago="total";
      revisarPasos(); refrescarMetodo();
    }); });
    $("ck").querySelector("[data-dialbtn]").addEventListener("click", function(){ abrirPaisPicker(function(p){ dialSel=p; telManual=true; actualizarDial(); revisarPasos(); }); });
    if(form.cantidad) form.cantidad.addEventListener("input", function(){ cant=Math.min(20,Math.max(1,parseInt(form.cantidad.value,10)||1)); refrescarMetodo(); });
    // Al cambiar el método (o el pago), se repintan los montos de los botones y el resumen.
    function wirePago(){ $("ck").querySelectorAll("[data-pago] .tile").forEach(function(b){ b.addEventListener("click", function(){ pago=b.getAttribute("data-p"); $("ck").querySelectorAll("[data-pago] .tile").forEach(function(x){x.classList.remove("sel");}); b.classList.add("sel"); refrescarMetodo(); }); }); }
    function refrescarMetodo(){
      soloTarjetaIntl();
      if(metodo==="tarjeta" || intlFlag) pago="total"; else if(soloApartar) pago="50";
      var pb=$("ck").querySelector("[data-pago-box]"); if(pb){ pb.innerHTML=pagoTilesHTML(); wirePago(); }
      var box=$("ck").querySelector("[data-metodos-box]"); if(box){ box.innerHTML=metodoTilesHTML(); wireMetodo(); }
      var ap=$("ck").querySelector("[data-apartar]"); if(ap) ap.textContent=usd(calc().anticipo);
      pintarResumen();
    }
    function soloTarjetaIntl(){
      if(!intlFlag || !TARJ) return;
      metodo="tarjeta"; elegido=true;
      var f=$("ck").querySelector("[data-metodo-fijo]"); if(f) f.hidden=true;
      var bx=$("ck").querySelector("[data-metodos-box]"); if(bx) bx.hidden=false;
    }
    function wireMetodo(){ $("ck").querySelectorAll("[data-metodo] button.pm").forEach(function(b){ b.addEventListener("click", function(){ metodo=b.getAttribute("data-m"); elegido=true; refrescarMetodo(); revisarPasos(); }); }); }
    wireMetodo();
    { var cm=$("ck").querySelector("[data-cambiar-metodo]"); if(cm) cm.addEventListener("click", function(){ var f=$("ck").querySelector("[data-metodo-fijo]"); if(f) f.hidden=true; var bx=$("ck").querySelector("[data-metodos-box]"); if(bx) bx.hidden=false; }); }
    wirePago();
    if(intlFlag && TARJ) refrescarMetodo();
    revisarPasos(); if(prev) pintarResumen();
    function wireCupon(){
      var box=$("ck").querySelector("[data-cupon]"); if(!box) return;
      var ap=box.querySelector("[data-cupap]"); if(ap) ap.addEventListener("click", function(){ var i=box.querySelector("[data-cupc]"); aplicarCupon(i?i.value:""); });
      var inp=box.querySelector("[data-cupc]"); if(inp) inp.addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); aplicarCupon(inp.value); } });
      var q=box.querySelector("[data-cupq]"); if(q) q.addEventListener("click", function(){ cupon=null; box.innerHTML=cuponHTML(); wireCupon(); pintarResumen(); });
    }
    // guardado=true: el código vino solo de la memoria del navegador (no lo escribió el cliente
    // ni venía en el link). Si ya no sirve, se olvida en silencio en vez de mostrar un error.
    async function aplicarCupon(code, guardado){ code=(code||"").trim().toUpperCase().replace(/\s+/g,""); if(!code) return;
      // Los cupones del panel son HAUS-XXXXX: si el cliente lo escribe sin el guion ("HAUS87TWT"), se lo ponemos.
      if(/^HAUS[A-Z0-9]{5}$/.test(code)) code="HAUS-"+code.slice(4);
      // Los de "volver a comprar" son HAUS10-XXXXX: lo mismo ("HAUS107K4QX" → "HAUS10-7K4QX").
      else { var mh=code.match(/^HAUS(\d{1,2})([A-Z0-9]{5})$/); if(mh) code="HAUS"+mh[1]+"-"+mh[2]; } var errB=$("ck").querySelector("[data-cuperr]");
      try{ var t=calc(), res=null;
        // Si se cae la señal un momento (en iPhone: "Load failed"), se reintenta solo 2 veces.
        for(var intento=0; intento<3; intento++){
          try{ res=await fetch(SB_URL+"rpc/validar_cupon",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_codigo:code,p_total:t.subtotal})}); break; }
          catch(errRed){ if(intento===2) throw errRed; await new Promise(function(r){ setTimeout(r, intento?2500:900); }); }
        }
        if(!res.ok) throw await errorHttp(res, "cupon"); var r=await res.json();
        if(!r||!r.valido){
          if(guardado){ try{ localStorage.removeItem("hausline_cupon"); localStorage.removeItem("hausline_cupon_txt"); }catch(e){} var ci=$("ck").querySelector("[data-cupc]"); if(ci) ci.value=""; return; }
          if(errB){ errB.textContent=(r&&r.motivo)||"Código no válido."; errB.hidden=false; } return; }
        cupon={id:r.id,codigo:r.codigo,tipo:r.tipo,valor:Number(r.valor)}; var box=$("ck").querySelector("[data-cupon]"); box.innerHTML=cuponHTML(); wireCupon(); pintarResumen();
      }catch(e){ if(guardado) return;
        // Sin señal: no es falla del sistema → evento "sin_conexion" (no sale en la lista de errores).
        if(!e||!e.status&&/failed to fetch|load failed|networkerror|network request failed/i.test(String(e&&e.message||e))){ try{ if(window.HauslineSalud) window.HauslineSalud.registrar("sin_conexion",{mensaje:"validar_cupon "+code}); }catch(_){} if(errB){ errB.textContent="Se cortó su conexión. Revise su internet y toque Aplicar de nuevo."; errB.hidden=false; } return; }
        falla("cupon_error", "No se pudo validar el cupón "+code+": "+((e&&e.message)||"error")); if(errB){ errB.textContent="No pudimos validar el cupón. "+explicarError(e, "cupon").texto; errB.hidden=false; } }
    }
    wireCupon();
    // Carga las promos automáticas y re-pinta el resumen (para mostrar el descuento aplicado).
    cargarPromos().then(function(){ pintarResumen(); });
    // Cupón que llega del link del correo (Brevo, ?cupon=CODIGO) o guardado desde la home
    // (localStorage hausline_cupon): lo autocompletamos y aplicamos solo, sin que el cliente
    // tenga que escribirlo. Si ya no es válido, aplicarCupon muestra el aviso y no lo aplica.
    (function(){
      var code = "", guardado = false;
      try{ code = new URLSearchParams(location.search).get("cupon") || ""; }catch(e){}
      if(!code){ try{ code = localStorage.getItem("hausline_cupon") || ""; guardado = !!code; }catch(e){} }
      code = (code || "").trim();
      if(code && !cupon){
        var inp = $("ck").querySelector("[data-cupc]"); if(inp) inp.value = code;
        aplicarCupon(code, guardado);
      }
    })();
    $("ck").querySelector("[data-continuar]").addEventListener("click", function(){ enviarInfo(form, pend, esCarrito, calc, envioFlag, cupon, this, paisSel, dialSel); });
  }

  async function enviarInfo(form, pend, esCarrito, calc, envioFlag, cupon, btn, pais, dial){
    var err=$("ck").querySelector("[data-err]");
    function showErr(m){ if(err){ err.textContent=m; err.hidden=false; err.scrollIntoView({block:"center",behavior:"smooth"}); } }
    if(err) err.hidden=true;
    var nombre=form.nombre.value.trim(), correo=form.correo.value.trim();
    var num=telLimpio(form.whatsapp.value, dial.d);
    var wa="+"+dial.d+" "+num;
    var ub=leerUbic(form, pais);
    var mal=problemaCampo("nombre",nombre)||problemaCampo("whatsapp",num,dial.d); if(mal) return showErr(mal);
    if(!correo) return showErr("Escriba su correo electrónico (es obligatorio para el seguimiento).");
    mal=problemaCampo("correo",correo); if(mal) return showErr(mal);
    if(!ub.ok) return showErr(ub.err);
    // Verificación: el cliente confirma que su WhatsApp y correo están bien (por ahí lo
    // contactamos y le llega el seguimiento). Si algo está mal, vuelve a corregir.
    var ok = await dlg({ tono:"accent", icon:ICON.chat, titulo:"Verifique sus datos",
      cuerpo:"Enviamos su pedido a esta dirección y le avisamos a este correo. Confirme que todo está bien escrito:<br><br><b>Recibe:</b> "+esc(nombre)+"<br><b>Dirección:</b> "+esc([ub.direccion,ub.ciudad].filter(Boolean).join(", "))+"<br><b>WhatsApp:</b> "+esc(wa)+"<br><b>Correo:</b> "+esc(correo),
      okTxt:"Sí, son correctos", cancelTxt:"Corregir" });
    if(!ok) return;
    var optin=form.optin&&form.optin.checked;
    var pago=$("ck").querySelector("[data-pago] .sel").getAttribute("data-p");
    var mSel=$("ck").querySelector("[data-metodo] .pm.sel"); var metodo=(TARJ && ((mSel && mSel.getAttribute("data-m")==="tarjeta") || ub.intl)) ? "tarjeta" : "transferencia";
    // Para el producto único, la cantidad puede haber cambiado en el form: la guardamos.
    if(!esCarrito && form.cantidad){ pend.opts.cantidad = Math.min(20,Math.max(1,parseInt(form.cantidad.value,10)||1)); }
    if(!esCarrito && form.talla){ pend.opts.talla = form.talla.value.trim(); }
    // NO se crea el pedido todavía: guardamos TODO (con los datos de contacto) y pasamos al
    // pago. El pedido se crea RECIÉN cuando el cliente reporta el pago (paso 2), así no se
    // crean pedidos ni se manda correo por gente que se va sin pagar.
    pend.contacto = { nombre:nombre, whatsapp:wa, correo:correo||null, ciudad:ub.ciudad||null, direccion:ub.direccion, municipio:ub.municipio||null, pais:ub.pais, pago:pago, cupon: cupon ? { codigo:cupon.codigo, tipo:cupon.tipo, valor:cupon.valor } : null, optin:optin, envio:envioFlag, metodo:metodo };
    try{ sessionStorage.setItem("hausline_encargo", JSON.stringify(pend)); }catch(_){}
    location.href="/checkout/?paso=pago";
  }

  // ===================== CREAR EL PEDIDO (recién al reportar el pago) =====================
  var codigoCreado = null;
  async function crearPedido(pend){
    if(codigoCreado) return codigoCreado;
    var ct = pend.contacto || {};
    var codigo;
    if(pend.tipo==="carrito"){
      var envioFlag = ct.envio || (pend.items.some(function(it){return it.envio==="rapido";})?"rapido":"estandar");
      var payload = pend.items.map(function(it){ var c=Number(it.cantidad)||1; return { producto:it.nombre, producto_codigo:it.codigo||null, marca:it.marca||null, talla:it.talla||null, color:it.color||null, cantidad:c, precio_unitario:it.precioUnitario||0, recargo:(it.envio==="rapido" && !(Number(it.anticipo)>0)?(Number(ENVCFG.rapido.recargo)||0)*c:0), envio:(it.envio==="rapido" && !(Number(it.anticipo)>0))?"rapido":"estandar", imagen:it.imagen||null }; });
      var r1=await (typeof hauslineFetchSolicitud==="function"?hauslineFetchSolicitud:fetch)(SB_URL+"rpc/crear_solicitud_carrito",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:(typeof hauslineAuthHeader==="function"?hauslineAuthHeader():"Bearer "+SB_KEY)},body:JSON.stringify(Object.assign({p_nombre:ct.nombre,p_whatsapp:ct.whatsapp,p_correo:ct.correo,p_ciudad:ct.ciudad,p_direccion:ct.direccion,p_envio:envioFlag,p_pago:((ct.metodo==="tarjeta"||esIntlPais(ct.pais))?"total":ct.pago),p_cupon_codigo:ct.cupon?ct.cupon.codigo:null,p_items:payload},metodoExtra(ct),paisExtra(ct)))});
      if(!r1.ok) throw await errorHttp(r1,"crear"); codigo=String(await r1.json());
      try{ localStorage.removeItem("hausline_carrito"); }catch(_){}
    } else {
      var p=pend.producto, c2=Math.max(1,parseInt(pend.opts.cantidad,10)||1);
      var rec=(pend.opts.envio==="rapido" && !(Number(pend.producto.anticipo)>0)?(Number(ENVCFG.rapido.recargo)||0)*c2:0);
      var r2=await (typeof hauslineFetchSolicitud==="function"?hauslineFetchSolicitud:fetch)(SB_URL+"rpc/crear_solicitud_publica",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:(typeof hauslineAuthHeader==="function"?hauslineAuthHeader():"Bearer "+SB_KEY)},body:JSON.stringify(Object.assign({p_nombre:ct.nombre,p_whatsapp:ct.whatsapp,p_correo:ct.correo,p_ciudad:ct.ciudad,p_direccion:ct.direccion,p_producto:p.nombre,p_producto_codigo:p.codigo||null,p_marca:p.marca||null,p_talla:pend.opts.talla||null,p_color:pend.opts.color||null,p_cantidad:c2,p_precio_unitario:p.precio,p_envio:pend.opts.envio==="rapido"?"rapido":"estandar",p_recargo:rec,p_pago:((ct.metodo==="tarjeta"||esIntlPais(ct.pais))?"total":ct.pago),p_imagen:p.imagen||null,p_cupon_codigo:ct.cupon?ct.cupon.codigo:null},metodoExtra(ct),paisExtra(ct)))});
      if(!r2.ok) throw await errorHttp(r2,"crear"); codigo=String(await r2.json());
    }
    codigoCreado = codigo;
    suscribir(ct.correo, ct.nombre, ct.optin); guardarGcr(codigo, ct.correo, ct.envio||"estandar"); recordarPedido(codigo, pend.tipo==="carrito"?"Su carrito":pend.producto.nombre);
    return codigo;
  }
  // Sube un archivo al bucket y registra la ruta (marca pago reportado). Devuelve/lanza.
  async function subirArchivo(file, codigo){
    var base=SB_URL.replace(/\/rest\/v1\/?$/,"");
    var ext=String(file.name||"").split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"") || (file.type.indexOf("pdf")>=0?"pdf":"jpg");
    var ruta=String(codigo).replace(/[^A-Za-z0-9-]/g,"")+"/"+Date.now()+"."+ext;
    var up=await fetch(base+"/storage/v1/object/comprobantes/"+ruta.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:SB_KEY,Authorization:"Bearer "+SB_KEY,"Content-Type":file.type||"application/octet-stream"},body:file});
    if(!up.ok) throw await errorHttp(up,"upload");
    var reg=await fetch(SB_URL+"rpc/registrar_comprobante_publico",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_codigo:codigo,p_ruta:ruta})});
    if(!reg.ok) throw await errorHttp(reg,"reg");
    // false = el pedido ya no está esperando pago (ya confirmado o vencido): la foto sí se subió.
    if(!(await reg.json())){ var np=new Error("reg: pedido no pendiente"); np.noPendiente=true; np.etapa="reg"; throw np; }
  }

  // ============ PASO 2 · PAGO (PRE-ORDEN: el pedido aún NO existe) ============
  // Se muestra cuando el cliente viene del paso 1 (sin código). El pedido se crea recién
  // cuando reporta el pago (sube comprobante o toca "Ya realicé mi pago").
  async function renderPagoPreorden(){
    progreso(2);
    await cargarPromos();
    var pend=leerPend();
    if(!pend || !pend.contacto){ estado("Empiece su pedido", "Elija un producto en la tienda y complete sus datos para pagar."); return; }
    var esCarrito=pend.tipo==="carrito"; var ct=pend.contacto; var intl=esIntlPais(ct.pais); var pago = (ct.pago==="50" && ct.metodo!=="tarjeta" && !intl)?"50":"total";
    var metodo = (TARJ && ct.metodo==="tarjeta") ? "tarjeta" : "transferencia";
    function recargoDe(envio,c,fijo){ return envio==="rapido" && !fijo?(Number(ENVCFG.rapido.recargo)||0)*c:0; }
    var bruto=0, sumItems=[];
    if(esCarrito){ pend.items.forEach(function(it){ var c=Number(it.cantidad)||1; var fj=Number(it.anticipo)>0; var lp=tj(it.precioUnitario,metodo)*c+tj(recargoDe(it.envio,c,fj),metodo); bruto+=lp; sumItems.push({nombre:it.nombre,marca:it.marca,talla:it.talla,imagen:it.imagen,cantidad:c,lineTotal:lp,anticipo:(fj?tj(it.anticipo,metodo):it.anticipo)}); }); }
    else { var c2=Math.max(1,parseInt(pend.opts.cantidad,10)||1); var fj2=Number(pend.producto.anticipo)>0; var lp=tj(pend.producto.precio,metodo)*c2+tj(recargoDe(pend.opts.envio,c2,fj2),metodo); bruto=lp; sumItems.push({nombre:pend.producto.nombre,marca:pend.producto.marca,talla:pend.opts.talla,imagen:pend.producto.imagen,cantidad:c2,lineTotal:lp,anticipo:(fj2?tj(pend.producto.anticipo,metodo):pend.producto.anticipo)}); }
    bruto=Math.round(bruto*100)/100;
    var totalCant=sumItems.reduce(function(n,i){ return n+(Number(i.cantidad)||1); },0);
    var desc=0, descLabel="";
    if(ct.cupon){ desc=descFuente(ct.cupon.tipo, ct.cupon.valor, bruto); descLabel=ct.cupon.codigo; }
    else { var pr=mejorPromo(bruto, totalCant); if(pr){ desc=descFuente(pr.tipo, pr.valor, bruto); descLabel="Promo: "+pr.nombre; } }
    var neto=Math.max(0,Math.round((bruto-desc)*100)/100);
    var envIntl=intl?envioIntlDe(metodo):0, total=Math.round((neto+envIntl)*100)/100;
    var ahora = pago==="50"?anticipoTotal(sumItems,neto,bruto):total;
    // Transferencia: productos y subtotal con el precio de lista + la línea del descuento.
    var listaItems=sumItems, listaBruto=bruto;
    if(TARJ && metodo==="transferencia"){
      listaBruto=0; listaItems=sumItems.map(function(it, i){ var o=esCarrito?pend.items[i]:pend.producto, c=Number(it.cantidad)||1, fj=Number(o.anticipo)>0; var lp=tj(esCarrito?o.precioUnitario:o.precio,"tarjeta")*c+tj(recargoDe(esCarrito?o.envio:pend.opts.envio,c,fj),"tarjeta"); listaBruto+=lp; return Object.assign({}, it, { lineTotal:lp }); });
      listaBruto=Math.round(listaBruto*100)/100;
    }
    var sumHTML=resumenHTML({ items:listaItems, subtotal:listaBruto, descTransfer:Math.round((listaBruto-bruto)*100)/100, descuento:desc, cuponCodigo:descLabel, total:total, ahora:ahora, parcial:pago==="50", fijo:conAnticipoFijo(sumItems), envioIntl:intl, envioIntlMonto:envIntl, demora:demoraPend(pend) });

    if(metodo==="tarjeta"){ renderTarjetaPreorden(pend, ahora, sumHTML); return; }
    $("ck").innerHTML='<div class="grid"><div class="col-main">'
      + '<button class="back rv" data-volver>← Volver a mis datos</button>'
      + '<div class="panel rv"><h1 class="panel-h">Elija cómo pagar</h1><p class="panel-sub">Transfiera el monto y confirme. Su pedido se crea al confirmar el pago.</p>'+metodosHTML(ahora)+'</div>'
      + '<div class="panel rv"><h2 class="panel-h">Envíe su comprobante</h2><p class="panel-sub">Súbalo para agilizar la confirmación (opcional; también puede por WhatsApp luego).</p>'
      +   '<label class="up-drop" id="upDrop"><input type="file" id="upInput" accept="image/*,application/pdf" hidden><span class="up-ic">'+ICON.upload+'</span><span class="up-txt"><b>Suba su comprobante</b><small>Imagen (JPG/PNG) o PDF · máx. 6 MB</small></span></label>'
      +   '<div class="up-preview" id="upPreview" hidden></div>'
      +   '<div class="up-status" id="upStatus" hidden></div>'
      + '</div>'
      + '<div class="err" data-err hidden></div>'
      + '<button class="btn" id="ckConfirmar" type="button" style="margin-top:16px">Ya realicé mi pago →</button>'
      + '<p class="foot">No se cobra nada en línea. Al confirmar le damos su número de orden.</p>'
      + '</div><aside class="col-side">'+sumHTML+'</aside></div>';
    anim(); wireMetodos($("ck"));
    var bk=$("ck").querySelector("[data-volver]"); if(bk) bk.addEventListener("click", function(){ location.href="/checkout/?paso=info"; });
    var err=$("ck").querySelector("[data-err]");
    function showErr(m, accion, codigo){ if(err){ err.innerHTML=esc(m)+accionError(accion, m, codigo); err.hidden=false; err.scrollIntoView({block:"center",behavior:"smooth"}); } }
    var conf=$("ckConfirmar");
    var comp=wireComprobante(function(file){ if(conf) conf.textContent = file ? "Enviar comprobante y confirmar pedido →" : "Ya realicé mi pago →"; });
    async function finalizar(file){
      if(err) err.hidden=true;
      mostrarCamion("Creando su pedido…"); var t0=Date.now(); var etapa="crear";
      try{
        var cod=await crearPedido(pend);
        etapa = file ? "comprobante" : "reportar";
        if(file){ await subirArchivo(file, cod); }
        else { await fetch(SB_URL+"rpc/reportar_pago_publico",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_codigo:cod})}); }
        try{ sessionStorage.removeItem("hausline_encargo"); }catch(_){}
        var esperar=1600-(Date.now()-t0); if(esperar>0) await new Promise(function(r){ setTimeout(r,esperar); });
        location.href="/checkout/?c="+encodeURIComponent(cod)+"&paso=confirmacion";
      }catch(e){
        falla("checkout_error", "No se pudo confirmar el pedido ("+etapa+"): "+((e&&e.message)||"error"), {paso:"pago", etapa:etapa, con_comprobante:!!file, codigo:codigoCreado});
        var ov=$("camOv"); if(ov){ try{ov.remove();}catch(_){} document.body.style.overflow=""; }
        var ex=explicarError(e, e&&e.etapa==="upload" ? "upload" : etapa);
        if(etapa!=="crear" && codigoCreado){
          // El pedido YA quedó creado: no decir que no se confirmó. Al volver a tocar el botón se
          // reintenta solo lo que faltó (crearPedido reusa el mismo código, no duplica).
          var queFalto = etapa==="comprobante" ? "no pudimos subir su comprobante" : "no pudimos avisar su pago";
          if(err){
            err.innerHTML=esc("Su pedido ya quedó registrado (código "+codigoCreado+"), pero "+queFalto+". "+ex.texto+" Si prefiere, envíelo por WhatsApp con su código.")+
              accionError("whatsapp", etapa==="comprobante" ? "no se pudo subir mi comprobante, se lo envío por aquí." : "ya transfiera pero no se pudo avisar el pago.", codigoCreado);
            err.hidden=false; err.scrollIntoView({block:"center",behavior:"smooth"});
          }
          if(conf) conf.textContent = file ? "Reintentar enviar comprobante →" : "Reintentar →";
        } else {
          showErr(ex.texto, ex.accion);
        }
      }
    }
    if(conf) conf.addEventListener("click", async function(){
      if(comp.file){ finalizar(comp.file); return; }
      var subir = await dlg({ tono:"warn", icon:ICON.upload, titulo:"¿Ya transfirió?", cuerpo:"Al confirmar creamos su pedido y le damos su número de orden. Si puede, <b>suba su comprobante</b> para agilizar; si no, puede enviarlo por WhatsApp después.", okTxt:"Subir comprobante", cancelTxt:"Sí, ya transferí →" });
      if(subir){ var inp=$("upInput"); if(inp) inp.click(); return; }
      finalizar(null);
    });
  }

  // Paso 2 con TARJETA (el pedido aún no existe): al tocar el botón se crea el pedido (con el
  // precio con tarjeta, lo calcula la base) y se abre WhatsApp con el mensaje para pedir el link
  // de Pocket. La pestaña de WhatsApp se abre ANTES de esperar al servidor (si no, el navegador la
  // bloquea); si igual no se abrió, la confirmación tiene el botón.
  function renderTarjetaPreorden(pend, monto, sumHTML){
    var ct=pend.contacto||{};
    $("ck").innerHTML='<div class="grid"><div class="col-main">'
      + '<button class="back rv" data-volver>← Volver a mis datos</button>'
      + panelTarjetaHTML(monto)
      + '<div class="err" data-err hidden></div>'
      + '<button class="btn btn-wa" id="ckTarjeta" type="button" style="margin-top:16px">'+ICON.wa+' Solicitar mi link de pago</button>'
      + '<p class="foot">Al tocarlo creamos su pedido y se abre WhatsApp con el mensaje listo. Le respondemos con el link para pagar con su tarjeta.</p>'
      + '</div><aside class="col-side">'+sumHTML+'</aside></div>';
    anim();
    var bk=$("ck").querySelector("[data-volver]"); if(bk) bk.addEventListener("click", function(){ location.href="/checkout/?paso=info"; });
    var err=$("ck").querySelector("[data-err]"), btn=$("ckTarjeta");
    btn.addEventListener("click", async function(){
      if(err) err.hidden=true;
      var w=null; try{ w=window.open("", "_blank"); }catch(_){ w=null; }
      btn.disabled=true; mostrarCamion("Creando su pedido…");
      try{
        var cod=await crearPedido(pend);
        try{ sessionStorage.removeItem("hausline_encargo"); }catch(_){}
        var url=waTarjeta(cod, monto, ct.nombre);
        if(w && !w.closed){ try{ w.location.href=url; }catch(_){} }
        location.href="/checkout/?c="+encodeURIComponent(cod)+"&paso=confirmacion";
      }catch(e){
        if(w){ try{ w.close(); }catch(_){} }
        falla("checkout_error", "No se pudo crear el pedido con tarjeta: "+((e&&e.message)||"error"), {paso:"pago", metodo:"tarjeta"});
        var ov=$("camOv"); if(ov){ try{ov.remove();}catch(_){} document.body.style.overflow=""; }
        btn.disabled=false;
        if(err){ err.innerHTML=esc(errorTarjeta(e))+accionError("whatsapp", "quiero pagar con tarjeta pero no se pudo crear el pedido."); err.hidden=false; err.scrollIntoView({block:"center",behavior:"smooth"}); }
      }
    });
  }

  // =========================== PASO 2 · PAGO (pedido YA creado: links de correo/mipedido) ===
  var timerInt=null, pollInt=null, confInt=null, ultimoEstado=null;

  // Envuelto en [data-metodos] para poder repintarlo si llegan las cuentas del panel.
  function metodosHTML(monto){ return '<div data-metodos="'+esc(Number(monto)||0)+'">'+metodosInner(monto)+'</div>'; }
  // Las cuentas "Visible a clientes" del panel llegan después de cargar (config.js): si la
  // lista cambió mientras el cliente ya está en el paso de pago, se repinta con las nuevas.
  document.addEventListener("hausline:cuentas", function(){
    document.querySelectorAll("[data-metodos]").forEach(function(el){
      el.innerHTML = metodosInner(Number(el.getAttribute("data-metodos"))||0);
      wireMetodos(el);
    });
  });
  function metodosInner(monto){
    if(!CUENTAS.length) return '<div class="note"><b>Escríbanos por WhatsApp</b> y le damos los datos de pago.</div>';
    return '<div class="methods">'+CUENTAS.map(function(cu,i){
      var b=badge(cu), cord=esCordoba(cu);
      var num=cord?String(cordobas(monto)):(Number(monto)||0).toFixed(2);
      var txt=cord?nio(cordobas(monto)):usd(monto);
      var etq=esBilletera(cu)?"Número":"N° de cuenta";
      return '<div class="method" data-acct="'+i+'">'
        +'<button class="method-head" type="button" aria-expanded="false"><span class="radio"></span>'
        +'<span class="method-badge" style="background:'+b.bg+'">'+b.label+'</span>'
        +'<span class="method-name"><b>'+esc(cu.banco)+(cu.moneda?" · "+esc(cu.moneda):"")+'</b><small>Transferencia bancaria</small></span>'
        +'<span class="method-chev">'+ICON.chev+'</span></button>'
        +'<div class="method-body" hidden>'
        +'<div class="kv"><span class="kv-k">'+etq+'</span><span class="kv-copy"><span class="kv-v mono">'+esc(cu.numero)+'</span><button class="copy" data-copy="'+esc(cu.numero)+'" data-msg="Cuenta copiada">Copiar</button></span></div>'
        +'<div class="kv"><span class="kv-k">Monto exacto</span><span class="kv-copy"><span class="kv-v mono">'+esc(txt)+'</span><button class="copy" data-copy="'+esc(num)+'" data-msg="Monto copiado">Copiar</button></span></div>'
        +'<div class="kv"><span class="kv-k">Titular</span><span class="kv-v">'+esc(cu.titular)+'</span></div>'
        +'</div></div>';
    }).join("")+'</div>';
  }
  function wireMetodos(root){
    var ms=root.querySelectorAll(".method[data-acct]");
    function toggle(m){ var abrir=!m.classList.contains("sel"); ms.forEach(function(x){ x.classList.remove("sel"); var h=x.querySelector(".method-head"); if(h)h.setAttribute("aria-expanded","false"); var b=x.querySelector(".method-body"); if(b)b.hidden=true; }); if(abrir){ m.classList.add("sel"); var h=m.querySelector(".method-head"); if(h)h.setAttribute("aria-expanded","true"); var b=m.querySelector(".method-body"); if(b)b.hidden=false; } }
    ms.forEach(function(m){ var h=m.querySelector(".method-head"); if(h) h.addEventListener("click", function(){ toggle(m); }); });
    wireCopy(root);
  }

  function renderPago(items){
    progreso(2);
    var c=calcular(items);
    var grupo=(items[0]&&items[0].grupo_codigo)||null;
    var codigo=grupo||items.map(function(s){return s.codigo;}).join(",");
    ultimoEstado=c.estado;
    var pagado=c.estado==="pagado", vencido=c.estado==="vencido";
    // El envío internacional viene dentro del total del primer producto: se separa para mostrarlo aparte.
    var envIntlSrv=items.reduce(function(t,s){ return t+(Number(s.envio_internacional)||0); },0);
    var sumItems=items.map(function(s){ return { nombre:s.producto, marca:s.marca, talla:s.talla, imagen:s.imagen, cantidad:s.cantidad, lineTotal:Math.round(((Number(s.total)||0)-(Number(s.envio_internacional)||0))*100)/100 }; });
    // Internacional: lo dice la base; si no, los datos que el cliente llenó en este mismo teléfono.
    var pvIntl=leerPend(), esIntl=items.some(function(s){ return s.internacional===true; }) || !!(pvIntl && pvIntl.contacto && pvIntl.contacto.pais && pvIntl.contacto.pais!=="Nicaragua");
    var sumHTML=resumenHTML({ items:sumItems, subtotal:Math.round((c.total-envIntlSrv)*100)/100, descuento:0, total:c.total, ahora:c.ahora, parcial:c.parcial, fijo:c.fijo, codigo:codigo, envioIntl:esIntl, envioIntlMonto:envIntlSrv });

    if(pagado){
      $("ck").innerHTML='<div class="grid"><div class="col-main">'
        +'<div class="panel rv" style="text-align:center;padding:34px 22px"><div class="conf-check" style="width:64px;height:64px;box-shadow:0 0 0 6px var(--ok-soft)">'+ICON.check+'</div>'
        +'<h1 class="panel-h" style="font-size:20px;margin-top:16px">¡Pago confirmado!</h1><p class="panel-sub" style="margin-top:6px">Recibimos su pago. Su pedido ya está en proceso y le contactamos por WhatsApp.</p>'
        +'<a class="btn btn-wa" style="max-width:340px;margin:8px auto 0" href="https://wa.me/'+WA+'?text='+encodeURIComponent("Hola, sobre mi pedido "+codigo+": ")+'" target="_blank" rel="noopener noreferrer">'+ICON.wa+' Escríbanos por WhatsApp</a></div>'
        +'</div><aside class="col-side">'+sumHTML+'</aside></div>';
      anim(); return;
    }

    var waMsg="Hola, acabo de realizar el pago de mi pedido "+codigo+" por "+usd(c.ahora)+". Adjunto mi comprobante.";
    var timer = vencido
      ? '<div class="timer exp">'+ICON.alert+'<div><b>Tiempo agotado</b><small>El período de pago terminó. Escríbanos para reactivarlo.</small></div></div>'
      : '<div class="timer" id="timerBox">'+ICON.clock+'<div><b id="timer">--:--:--</b><small>Tiempo restante para pagar. Si no se paga a tiempo, el pedido se cancela solo.</small></div></div>';
    var yaComp=items.some(function(s){ return s.comprobante; });
    if(items.some(function(s){ return s.metodo_pago==="tarjeta"; })){
      $("ck").innerHTML='<div class="grid"><div class="col-main">'
        + '<button class="back rv" data-volver>← Volver</button>'
        + timer + panelTarjetaHTML(c.ahora)
        + '<a class="btn btn-wa" style="margin-top:16px" href="'+waTarjeta(codigo, c.ahora, null)+'" target="_blank" rel="noopener noreferrer">'+ICON.wa+' Solicitar mi link de pago</a>'
        + '<p class="foot">© HAUSLINE · King of Shoes · <a href="/">Volver a la tienda</a></p>'
        + '</div><aside class="col-side">'+sumHTML+'</aside></div>';
      anim();
      var bkT=$("ck").querySelector("[data-volver]"); if(bkT) bkT.addEventListener("click", function(){ history.length>1?history.back():location.href="/"; });
      if(!vencido && c.vence) iniciarContador(c.vence);
      return;
    }

    $("ck").innerHTML='<div class="grid"><div class="col-main">'
      + '<button class="back rv" data-volver>← Volver</button>'
      + timer
      + '<div class="panel rv"><h1 class="panel-h">Elija cómo pagar</h1><p class="panel-sub">Toque el banco al que va a transferir para ver el número de cuenta.</p>'+metodosHTML(c.ahora)+'</div>'
      + '<div class="panel rv"><h2 class="panel-h">Envíe su comprobante</h2><p class="panel-sub">Es opcional, pero agiliza la confirmación de su pago.</p>'
      +   '<a class="btn btn-wa" href="https://wa.me/'+WA+'?text='+encodeURIComponent(waMsg)+'" target="_blank" rel="noopener noreferrer">'+ICON.wa+' Enviar por WhatsApp</a>'
      +   '<div class="divider-or">o súbalo aquí</div>'
      +   (yaComp
          ? '<div class="up-status up-done">✓ Ya recibimos su comprobante. Lo estamos verificando.</div>'
          : '<label class="up-drop" id="upDrop"><input type="file" id="upInput" accept="image/*,application/pdf" hidden><span class="up-ic">'+ICON.upload+'</span><span class="up-txt"><b>Suba su comprobante</b><small>Imagen (JPG/PNG) o PDF · máx. 6 MB</small></span></label>'
            +'<div class="up-preview" id="upPreview" hidden></div>')
      +   '<div class="up-status" id="upStatus" hidden></div>'
      + '</div>'
      + '<button class="btn" id="ckConfirmar" type="button" style="margin-top:16px">Ya realicé mi pago →</button>'
      + '<p class="foot">© HAUSLINE · King of Shoes · <a href="/">Volver a la tienda</a></p>'
      + '</div><aside class="col-side">'+sumHTML+'</aside></div>';
    anim();
    wireMetodos($("ck"));
    var bk=$("ck").querySelector("[data-volver]"); if(bk) bk.addEventListener("click", function(){ history.length>1?history.back():location.href="/"; });
    var codigoRef=grupo||(items[0]&&items[0].codigo)||codigo;
    var conf=$("ckConfirmar");
    var comp=yaComp?null:wireComprobante(function(file){ if(conf) conf.textContent = file ? "Enviar comprobante y confirmar pago →" : "Ya realicé mi pago →"; });
    if(conf) conf.addEventListener("click", async function(){
      var staged = comp && comp.file;
      // Si NO envió su comprobante (ni ahora ni antes), avisamos: sin comprobante no podemos confirmar el pedido.
      var yaTiene = items.some(function(s){ return s.comprobante; }) || comprobanteSubido;
      if(!staged && !yaTiene){
        var subir = await dlg({ tono:"warn", icon:ICON.upload, titulo:"¿Ya envió su comprobante?",
          cuerpo:"Sin su <b>comprobante de pago</b> no podemos confirmar su pedido. Súbalo acá o envíelo por WhatsApp. Si ya lo mandó por WhatsApp, continúe.",
          okTxt:"Subir comprobante", cancelTxt:"Ya lo envié →" });
        if(subir){ var inp=$("upInput"); if(inp) inp.click(); return; }
      }
      conf.disabled=true; conf.textContent = staged ? "Enviando comprobante…" : "Un momento…";
      try{
        if(staged){ await subirArchivo(staged, codigoRef); comprobanteSubido=true; }
        try{ await fetch(SB_URL+"rpc/reportar_pago_publico",{method:"POST",headers:{"Content-Type":"application/json",apikey:SB_KEY,Authorization:"Bearer "+SB_KEY},body:JSON.stringify({p_codigo:codigoRef})}); }catch(_){}
        location.href="/checkout/?c="+encodeURIComponent(codigoRef)+"&paso=confirmacion";
      }catch(e){
        falla("comprobante_error", "No se pudo subir el comprobante: "+((e&&e.message)||"error"), {codigo:codigoRef||null});
        conf.disabled=false; conf.textContent = staged ? "Enviar comprobante y confirmar pago →" : "Ya realicé mi pago →";
        var exU=explicarError(e, e&&e.etapa==="upload" ? "upload" : "reg");
        var st=$("upStatus"); if(st){ st.hidden=false; st.className="up-status up-error"; st.innerHTML=esc((e&&e.noPendiente ? "" : "No se pudo enviar el comprobante. ")+exU.texto)+accionError(exU.accion==="volver"||exU.accion==="tienda" ? "whatsapp" : exU.accion, exU.texto, codigoRef); }
      }
    });
    if(!vencido && c.vence) iniciarContador(c.vence);
  }

  function anim(){ var revs=$("ck").querySelectorAll(".rv"); for(var i=0;i<revs.length;i++) revs[i].style.animationDelay=Math.min(i*50,300)+"ms"; wireCopy($("ck")); }

  function iniciarContador(venceMs){
    clearInterval(timerInt);
    function tick(){ var t=$("timer"); if(!t) return; var diff=venceMs-Date.now(); if(diff<=0){ clearInterval(timerInt); var box=$("timerBox"); if(box){ box.className="timer exp"; box.innerHTML=ICON.alert+'<div><b>Tiempo agotado</b><small>El período de pago terminó.</small></div>'; } cargarPago(true); return; } var h=Math.floor(diff/3600000),m=Math.floor(diff%3600000/60000),s=Math.floor(diff%60000/1000); t.textContent=String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0"); }
    tick(); timerInt=setInterval(tick,1000);
  }

  // =========================== PASO 3 · CONFIRMACIÓN ===========================
  // Línea de estados del pedido. "Orden confirmada" SOLO se marca cuando el admin confirma
  // (estado='confirmada'); antes queda en "Pago en revisión".
  function timelineHTML(estados){
    return '<div class="tl">'+estados.map(function(e){
      var ic = e.st==="done" ? ICON.check : (e.st==="active" ? '<span class="tl-pulse"></span>' : '');
      return '<div class="tl-step '+e.st+'"><div class="tl-dot">'+ic+'</div><div class="tl-txt"><b>'+esc(e.t)+'</b>'+(e.s?'<small>'+esc(e.s)+'</small>':'')+'</div></div>';
    }).join("")+'</div>';
  }
  // Mapea el estado REAL del pedido (ya confirmado) al índice de la línea pública:
  //   3 = Preparando · 4 = Enviado/en camino · 5 = Entregado.
  function nivelPedido(pe){
    var e=String(pe||"");
    if(e==="entregado") return 5;
    if(["empaquetado","disponible_entrega","transito_nicaragua","recibido_estados_unidos","transito_internacional","despachado","etiqueta_creada"].indexOf(e)>=0) return 4;
    return 3; // pedido_confirmado, pagado, en_preparacion, control_calidad…
  }
  // Cancelado: la solicitud se descartó/venció, o el pedido ya confirmado se canceló.
  function canceladoDe(items){
    if(!items || !items.length) return false;
    var todosMuertos = items.every(function(s){ return s.estado==="descartada" || s.estado==="vencida" || s.estado==="cancelada"; });
    var pedidoCancelado = items.some(function(s){ return s.pedido_estado==="cancelado"; });
    return todosMuertos || pedidoCancelado;
  }
  function estadosConf(items){
    var cancelado = canceladoDe(items);
    var confirmado = !cancelado && !!(items && items.length && items.every(function(s){ return s.estado==="confirmada"; }));
    var pe=null; if(items){ items.forEach(function(s){ if(s.pedido_estado && pe==null) pe=s.pedido_estado; }); }
    var nivel = confirmado ? nivelPedido(pe) : 1; // sin confirmar: "Pago en revisión" activo
    var defs=[
      { t:"Pedido recibido", s:"Registramos su pedido" },
      { t:"Pago en revisión", s: confirmado?"Verificamos su pago":"Estamos verificando su pago" },
      { t:"Orden confirmada", s: confirmado?"¡Su pago fue confirmado!":"Cuando validemos su pago" },
      { t:"Preparando su pedido", s:"Alistamos su producto" },
      { t:"Enviado", s:"Su pedido va en camino" },
      { t:"Entregado", s:"¡Gracias por su compra!" }
    ];
    return { cancelado:cancelado, confirmado:confirmado, pe:pe, estados: defs.map(function(d,i){
      return { t:d.t, s:d.s, st: i<nivel ? "done" : (i===nivel ? (nivel===5?"done":"active") : "pending") };
    }) };
  }
  function firmaConf(items){
    if(!items || !items.length) return "none";
    var est = items.map(function(s){ return s.estado; }).sort().join(",");
    var pe=""; items.forEach(function(s){ if(s.pedido_estado && !pe) pe=s.pedido_estado; });
    return est+"|"+pe;
  }
  async function renderConfirmacion(codigo){
    progreso(3); clearInterval(pollInt); clearInterval(timerInt); clearInterval(confInt);
    var ayuda="https://wa.me/"+WA+"?text="+encodeURIComponent("Hola, sobre mi pedido "+codigo+": ");
    var firma=null;
    function pintar(items){
      var r=estadosConf(items); var confirmado=r.confirmado;
      var esTarjeta=(items||[]).some(function(s){ return s.metodo_pago==="tarjeta"; });
      var yaEnvio=(items||[]).some(function(s){ return s.comprobante; });
      var montoAhora=(items||[]).reduce(function(t,s){ return t+(Number(s.abono)||0); },0);
      if(r.cancelado){
        $("ck").innerHTML='<div class="conf">'
          + '<div class="conf-check" style="background:#d8402e">'+ICON.alert+'</div>'
          + '<h1 class="conf-h">Pedido cancelado</h1>'
          + '<p class="conf-p">Este pedido fue cancelado. Si cree que es un error o desea retomarlo, escríbanos por WhatsApp.</p>'
          + '<div class="conf-code"><span class="lb">Número de orden</span><b>'+esc(codigo)+'</b><button class="copy" data-copy="'+esc(codigo)+'" data-msg="¡Número copiado!">Copiar número</button></div>'
          + '<a class="btn btn-wa" style="margin-top:16px" href="'+ayuda+'" target="_blank" rel="noopener noreferrer">'+ICON.wa+' Escríbanos por WhatsApp</a>'
          + '<a class="btn btn-ghost" style="margin-top:10px" href="/">Volver a la tienda</a>'
          + '</div>';
        wireCopy($("ck"));
        return;
      }
      $("ck").innerHTML='<div class="conf">'
        + '<div class="conf-check'+(confirmado?"":" pend")+'">'+ICON.check+'</div>'
        + '<h1 class="conf-h">'+(confirmado?"¡Pago confirmado!":"¡Pedido recibido!")+'</h1>'
        + '<p class="conf-p">'+(confirmado?"Su pago fue confirmado y su pedido ya está en proceso.":esTarjeta?"Gracias por su compra. Le enviamos por WhatsApp el link para pagar con su tarjeta ("+usd(montoAhora)+").":"Gracias por su compra. Estamos verificando su pago; le avisamos a su correo cuando quede confirmado.")+'</p>'
        + '<div class="conf-code"><span class="lb">Número de orden</span><b>'+esc(codigo)+'</b><button class="copy" data-copy="'+esc(codigo)+'" data-msg="¡Número copiado!">Copiar número</button></div>'
        + '<div class="panel" style="margin-top:22px;text-align:left"><h3 class="panel-h" style="margin-bottom:14px">Estado de su pedido</h3>'+timelineHTML(r.estados)+'</div>'
        + '<p class="conf-hint">Guarde su número de orden <b>'+esc(codigo)+'</b>: lo necesita para consultar su pedido.</p>'
        + (confirmado ? '' : esTarjeta
            ? '<a class="btn btn-wa" style="margin-top:8px" href="'+waTarjeta(codigo, montoAhora, null)+'" target="_blank" rel="noopener noreferrer">'+ICON.wa+' Solicitar mi link de pago</a>'
            : yaEnvio ? '' : '<a class="btn" style="margin-top:8px" href="/checkout/?c='+encodeURIComponent(codigo)+'&paso=pago">Ver cuentas para pagar</a>')
        + '<a class="btn btn-wa" style="margin-top:10px" href="'+ayuda+'" target="_blank" rel="noopener noreferrer">'+ICON.wa+' Escríbanos por WhatsApp</a>'
        + '<a class="btn btn-ghost" style="margin-top:10px" href="/">Volver a la tienda</a>'
        + '</div>';
      wireCopy($("ck"));
      // Meta Pixel: compra completada. Se dispara UNA sola vez por pedido (aunque esta
      // pantalla haga polling o se recargue después), con un flag en localStorage.
      if(typeof fbq==="function"){
        try{
          var _pixelKey="hausline_pixel_purchase_"+codigo;
          if(!localStorage.getItem(_pixelKey)){
            fbq("track","Purchase",{
              value: items.reduce(function(t,s){ return t+(Number(s.total)||0); },0),
              currency:"USD", content_type:"product",
              content_ids: items.map(function(s){ return s.producto_codigo||s.producto||""; }).filter(Boolean),
              num_items: items.reduce(function(n,s){ return n+(Number(s.cantidad)||1); },0)
            });
            localStorage.setItem(_pixelKey,"1");
          }
        }catch(_){}
      }
      dispararResenaGoogle(codigo);
    }
    // Consulta el estado y repinta SOLO si cambió. Corre al entrar y cada 15s (polling) para
    // que el seguimiento se refleje sin recargar. Se detiene al entregar o si la pestaña se oculta.
    async function tick(silencioso){
      var items=null; try{ items=await fetchGrupo(codigo); }catch(_){ items=null; }
      var f=firmaConf(items);
      if(silencioso && f===firma) return;
      firma=f; pintar(items);
      if(canceladoDe(items) || (items && items.some(function(s){ return s.pedido_estado==="entregado"; }))) clearInterval(confInt);
    }
    await tick(false);
    confInt=setInterval(function(){ if(document.hidden) return; tick(true); }, 15000);
  }

  // ---- Estado / error ----
  // Aviso silencioso al panel ("Salud de clientes"): así nos enteramos si el checkout le falla a alguien.
  function falla(nombre, mensaje, detalle){ try{ if(window.HauslineSalud) window.HauslineSalud.error(nombre, mensaje, detalle||null); }catch(_){} }
  // Error del servidor con su mensaje REAL (Supabase devuelve JSON {message}): así el cliente
  // ve qué pasó de verdad y no siempre "revise su internet".
  async function errorHttp(r, etapa){
    var t=""; try{ t=(await r.text()).slice(0,300); }catch(_){}
    var e=new Error(etapa+" HTTP "+r.status+(t?": "+t:""));
    var m=t; try{ var j=JSON.parse(t); m=j.message||j.error||j.msg||t; }catch(_){}
    e.status=r.status; e.servidor=String(m||""); e.etapa=etapa;
    return e;
  }
  // Traduce cualquier falla a un mensaje claro para el cliente.
  // accion: "whatsapp" (botón para escribirnos), "volver" (a sus datos), "tienda" o null.
  function explicarError(e, etapa){
    var srv=(e&&e.servidor)||"", msg=(e&&e.message)||"", st=e&&e.status;
    if(!st && (/failed to fetch|load failed|networkerror|network request failed|abort|timeout|timed out/i.test(msg) || (e&&e.name)==="TypeError"))
      return { texto:"No pudimos conectarnos con el servidor. Revise su conexión a internet e intente de nuevo.", accion:null };
    if(e && e.noPendiente) return { texto:"Recibimos su comprobante, pero este pedido ya no está esperando pago (puede que ya lo hayamos confirmado o que haya vencido). Envíenos el comprobante por WhatsApp con su código y lo revisamos.", accion:"whatsapp" };
    if(/demasiados pedidos seguidos/i.test(srv)) return { texto:"Registramos varios pedidos seguidos con este WhatsApp. Para continuar, escríbanos por WhatsApp y lo terminamos juntos.", accion:"whatsapp" };
    if(/demasiados pedidos/i.test(srv)) return { texto:"Estamos recibiendo muchos pedidos en este momento. Espere unos minutos e intente de nuevo.", accion:null };
    if(/whatsapp inv/i.test(srv)) return { texto:"Su número de WhatsApp no es válido. Vuelva a sus datos y revíselo.", accion:"volver" };
    if(/nombre inv/i.test(srv)) return { texto:"Falta su nombre completo. Vuelva a sus datos y revíselo.", accion:"volver" };
    if(/carrito vac/i.test(srv)) return { texto:"Su carrito está vacío. Vuelva a la tienda y agregue los productos de nuevo.", accion:"tienda" };
    if(/demasiados productos/i.test(srv)) return { texto:"Su pedido tiene más de 30 productos. Divídalo en dos pedidos o escríbanos por WhatsApp.", accion:"whatsapp" };
    if(/producto inv/i.test(srv)) return { texto:"Hubo un problema con el producto. Vuelva a la tienda y agréguelo de nuevo.", accion:"tienda" };
    if(etapa==="upload"){
      if(st===413 || /too large|maximum allowed size|exceeded/i.test(srv)) return { texto:"El comprobante pesa demasiado. Suba una captura de pantalla (es más liviana) o envíelo por WhatsApp.", accion:"whatsapp" };
      if(/mime|content.?type|invalid.*type/i.test(srv)) return { texto:"Ese formato no se puede subir. Use una foto (JPG o PNG) o un PDF.", accion:null };
    }
    if(st>=500) return { texto:"Nuestro sistema tuvo un problema momentáneo. Intente de nuevo en un minuto; si sigue, escríbanos por WhatsApp.", accion:"whatsapp" };
    return { texto:"Algo falló de nuestro lado. Intente de nuevo; si sigue pasando, escríbanos por WhatsApp y lo resolvemos por ahí.", accion:"whatsapp" };
  }
  // Botón de ayuda debajo del mensaje de error.
  function accionError(accion, texto, codigo){
    if(accion==="whatsapp") return '<a class="err-accion" href="https://wa.me/'+WA+'?text='+encodeURIComponent("Hola, quiero terminar mi pedido en la web"+(codigo?" (código "+codigo+")":"")+" y me salió este aviso: "+texto)+'" target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>';
    if(accion==="volver") return '<a class="err-accion" href="/checkout/?paso=info">Revisar mis datos</a>';
    if(accion==="tienda") return '<a class="err-accion" href="/">Ir a la tienda</a>';
    return "";
  }
  function estado(titulo, detalle){
    $("prog").innerHTML="";
    $("ck").innerHTML='<div class="state"><div style="color:var(--ink-3);margin-bottom:12px">'+ICON.alert+'</div>'
      +'<h1 style="font-size:20px;font-weight:800;margin:0">'+esc(titulo)+'</h1>'
      +'<p style="font-size:13.5px;color:var(--ink-2);margin:10px 0 0;line-height:1.55">'+esc(detalle)+'</p>'
      +'<a class="btn" style="max-width:280px;margin:22px auto 0" href="/">Ir a la tienda</a></div>';
  }

  // ---- Google Customer Reviews (opt-in), solo en la confirmación ----
  var GCR_MERCHANT_ID="5847964157", gcrDone=false;
  function dispararResenaGoogle(codigo){
    if(gcrDone) return; var raw; try{ raw=sessionStorage.getItem("hausline_gcr"); }catch(_){ return; } if(!raw) return;
    var d; try{ d=JSON.parse(raw); }catch(_){ return; } if(!d||!d.email||!d.order_id) return;
    if(codigo && String(d.order_id).toUpperCase()!==String(codigo).toUpperCase()) return;
    gcrDone=true; try{ sessionStorage.removeItem("hausline_gcr"); }catch(_){}
    window.renderOptIn=function(){ if(!window.gapi||!window.gapi.load) return; window.gapi.load("surveyoptin", function(){ try{ window.gapi.surveyoptin.render({merchant_id:GCR_MERCHANT_ID,order_id:String(d.order_id),email:String(d.email),delivery_country:"NI",estimated_delivery_date:String(d.estimated_delivery_date||""),opt_in_style:"CENTER_DIALOG"}); }catch(_){} }); };
    var s=document.createElement("script"); s.src="https://apis.google.com/js/platform.js?onload=renderOptIn"; s.async=true; s.defer=true; document.head.appendChild(s);
  }

  // ---- Carga del paso Pago + polling ----
  var CODIGOS=[];
  async function cargarPago(silencioso){
    try{
      var items=null;
      if(CODIGOS.length===1) items=await fetchGrupo(CODIGOS[0]).catch(function(){ return null; });
      if(!items){ var rs=await Promise.all(CODIGOS.map(function(c){ return fetchSolicitud(c).catch(function(){ return null; }); })); items=rs.filter(Boolean); }
      if(!items.length){ if(!silencioso) estado("No encontramos ese pedido","Verifique el código (ej. SOL-1234). Si acaba de crearlo, espere unos segundos y recargue."); return; }
      if(silencioso && ultimoEstado!==null && calcular(items).estado===ultimoEstado) return;
      renderPago(items);
    }catch(ex){ if(!silencioso){ falla("checkout_error", "No se pudo cargar el pedido: "+((ex&&ex.message)||"error"), {paso:"confirmacion"}); estado("No pudimos cargar su pedido", explicarError(ex, "cargar").texto); } }
  }
  function iniciarPolling(){ clearInterval(pollInt); pollInt=setInterval(function(){ if(document.hidden) return; cargarPago(true); },20000); }

  // ---- Link de pago de ENTREGA INMEDIATA (lo manda el panel desde Compras libres) ----
  // /checkout/?inmediata=021R&talla=M → arma el pedido con ese producto (precio de Entrega
  // inmediata del catálogo, nunca el del link) y abre "Información" para que el cliente ponga
  // sus datos, pague completo y suba el comprobante.
  var _qs = new URLSearchParams(location.search);
  if(_qs.get("inmediata")){
    var _cod = String(_qs.get("inmediata")).trim().toUpperCase(), _talla = String(_qs.get("talla") || "").trim();
    var _metodo = _qs.get("metodo") === "tarjeta" ? "tarjeta" : (_qs.get("metodo") === "transferencia" ? "transferencia" : null);
    var _cant = Math.min(20, Math.max(1, parseInt(_qs.get("cantidad"), 10) || 1));
    estado("Preparando su compra…", "Un momento, estamos cargando el producto.");
    var CAT_URL = "https://xgdijumnmaqfirmckugw.supabase.co", CAT_KEY = "sb_publishable_NwpQth6G3qhpvtnRan3Xfg_8EqPM4Pw";
    fetch(CAT_URL + "/rest/v1/catalogo_web?select=codigo,datos&codigo=eq." + encodeURIComponent(_cod), { headers: { apikey: CAT_KEY, Authorization: "Bearer " + CAT_KEY } })
      .then(function(r){ return r.ok ? r.json() : []; })
      .then(function(filas){ return new Promise(function(listo){
        // Las promociones de la web (productos.js) también aplican en Entrega inmediata.
        if(typeof ofertaDe === "function") return listo(filas);
        var sc = document.createElement("script"); sc.src = "../productos.js?v=20261106a";
        sc.onload = sc.onerror = function(){ listo(filas); }; document.head.appendChild(sc);
      }); })
      .then(function(filas){
        var d = filas && filas[0] && filas[0].datos;
        var precio = d ? Number(Number(d.precioEntregaInmediata) > 0 ? d.precioEntregaInmediata : d.precio) : 0;
        try{
          if(d && precio > 0 && typeof ofertaDe === "function"){
            var base = typeof buscarProducto === "function" ? buscarProducto(_cod) : null;
            var o = ofertaDe(Object.assign({}, base || {}, d, { codigo: _cod, precio: Number(d.precio) || (base && base.precio) || precio }));
            if(o && Number(o.descuento) > 0) precio = Math.round(precio * (1 - Number(o.descuento) / 100));
          }
        }catch(e){}
        if(!d || !(precio > 0)){ estado("Este producto ya no está disponible", "Escríbanos por WhatsApp y le ayudamos con su compra."); return; }
        var img = (Array.isArray(d.imagenes) && d.imagenes[0]) || d.imagen || "";
        sessionStorage.setItem("hausline_encargo", JSON.stringify({
          tipo: "producto",
          producto: { codigo: _cod, nombre: d.nombre || _cod, marca: d.marca || "", imagen: img, precio: precio, cotizar: false, demora: null, prep: null },
          opts: { talla: _talla, color: "", cantidad: _cant, envio: "estandar", precio: precio, inmediata: true },
          metodo: _metodo
        }));
        location.replace("/checkout/?paso=info");
      })
      .catch(function(){ estado("No pudimos cargar el producto", "Revise su conexión y vuelva a abrir el enlace, o escríbanos por WhatsApp."); });
    return;
  }

  // ---- Router ----
  var PASO=new URLSearchParams(location.search).get("paso");
  CODIGOS=leerCodigos();
  if(!SB_URL||!SB_KEY){ falla("checkout_error", "Configuración incompleta (sin SB_URL/SB_KEY)"); estado("Configuración incompleta","No se pudo conectar con el servidor de pagos. Escríbanos por WhatsApp."); }
  else if(PASO==="info" && !CODIGOS.length){ renderInfo(); }
  else if(PASO==="confirmacion" && CODIGOS.length){ renderConfirmacion(CODIGOS[0]); }
  else if(PASO==="pago" && !CODIGOS.length){ renderPagoPreorden(); }
  else if(CODIGOS.length){ cargarPago(false); iniciarPolling(); }
  else { estado("Empiece su pedido","Abra esta página desde el enlace que le dimos, o elija un producto en la tienda y toque “Encargar”."); }
})();
