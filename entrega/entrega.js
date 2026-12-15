// Confirmar dirección de entrega (enlace del correo "Disponible para entrega"):
// /entrega/?c=HS123456&t=código → muestra la dirección guardada, el envío y el total; el cliente la
// confirma o la corrige y, si debe algo, transfiere y sube su comprobante ahí mismo
// (RPC entrega_pedido_publico / confirmar_entrega_publica / registrar_comprobante_saldo, migración 202612130002).
(function(){
  "use strict";
  var DEPTOS = ["Managua","Masaya","Carazo","Granada","Rivas","León","Chinandega","Estelí","Madriz","Nueva Segovia","Matagalpa","Jinotega","Boaco","Chontales","Río San Juan","RACCN (Costa Caribe Norte)","RACCS (Costa Caribe Sur)"];
  var WA = "50578995116";
  var q = new URLSearchParams(location.search);
  var codigo = (q.get("c") || "").trim(), token = (q.get("t") || "").trim();
  var caja = document.getElementById("tarjeta");
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]; }); }
  function rpc(fn, cuerpo){
    return fetch(SUPABASE_URL + "rpc/" + fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY }, body: JSON.stringify(cuerpo) })
      .then(function(r){ return r.ok ? r.json() : null; });
  }
  function aviso(titulo, texto){ caja.innerHTML = '<p class="kicker">Pedido ' + esc(codigo) + '</p><h1>' + esc(titulo) + '</h1><p class="sub">' + texto + '</p><a class="btn sec" href="https://wa.me/' + WA + '" target="_blank" rel="noopener">Escríbanos por WhatsApp</a>'; }
  if(!codigo || !token){ aviso("Enlace incompleto", "Abra el enlace completo desde el correo, o escríbanos por WhatsApp."); return; }

  function cargar(luego){
    return rpc("entrega_pedido_publico", { p_codigo: codigo, p_token: token }).then(function(d){
      if(!d || !d.ok){ aviso("No pudimos abrir su pedido", d && d.motivo === "enlace" ? "El enlace no es válido. Escríbanos por WhatsApp y lo coordinamos." : "Revise su conexión e intente de nuevo."); return; }
      luego(d);
    }).catch(function(){ aviso("Sin conexión", "Revise su internet y vuelva a abrir el enlace."); });
  }
  function us(u){ return "US$" + Number(u).toFixed(2); }
  function cordobas(d, u){ var tc = Number(d.tipo_cambio) > 0 ? Number(d.tipo_cambio) : 37; return Math.ceil(Number(u) * tc / 10) * 10; }
  function cs(d, u){ return "C$" + cordobas(d, u).toLocaleString("en-US"); }
  // Todo lo que debe: saldo + envío (0 = gratis) + bodega.
  function cuenta(d){
    var envio = d.costo_envio != null ? Number(d.costo_envio) : null, saldo = Number(d.saldo) || 0, bodega = Number(d.bodega) || 0;
    return { envio: envio, saldo: saldo, bodega: bodega, total: Math.round((saldo + (envio || 0) + bodega) * 100) / 100 };
  }
  // Retiro en tienda (lo marca el panel): no hay envío ni dirección que confirmar.
  function retiro(d){ return /^retira en/i.test(String(d.direccion || "")); }
  function lugarTxt(d){ return [String(d.direccion || "").split(" · Ref: ")[0].replace(/^retira en /i, ""), d.departamento].filter(Boolean).join(", "); }
  function resumen(d){
    var c = cuenta(d);
    return '<div class="resumen">'
      + (c.saldo > 0.01 ? '<div class="fila"><span>Saldo del pedido</span><b>' + us(c.saldo) + '</b></div>' : '<div class="fila"><span>Pedido</span><b>Pagado ✓</b></div>')
      + (c.bodega > 0 ? '<div class="fila"><span>Bodega (US$5 por día)</span><b>' + us(c.bodega) + '</b></div>' : '')
      + (retiro(d) ? '<div class="fila"><span>Retiro en tienda</span><b class="gratis">Sin costo</b></div>' : '<div class="fila"><span>Envío</span>' + (c.envio === 0 ? '<b class="gratis">Gratis</b>' : '<b>' + (c.envio != null ? us(c.envio) : "A cotizar") + '</b>') + '</div>')
      + '<div class="fila total"><span>Total a pagar</span><b>' + us(c.total) + ' · ' + cs(d, c.total) + '</b></div></div>';
  }
  function wa(d, texto, rotulo){ return '<a class="btn sec" href="https://wa.me/' + WA + '?text=' + encodeURIComponent(texto + " " + d.codigo) + '" target="_blank" rel="noopener">' + rotulo + '</a>'; }

  // Paso 1: a dónde se envía.
  function vistaDireccion(d){
    var depActual = d.departamento || "", c = cuenta(d);
    caja.innerHTML =
      '<p class="kicker">Pedido ' + esc(d.codigo) + '</p>'
      + '<h1>' + (d.nombre ? esc(d.nombre) + ", s" : "S") + 'u pedido está listo</h1>'
      + '<p class="sub">' + (d.confirmada ? "Ya nos confirmó esta dirección. Si desea cambiarla, edítela y vuelva a confirmar." : "Confirme a dónde se lo enviamos, o corrija la dirección.") + '</p>'
      + '<div class="campo"><label for="dep">Departamento</label><select id="dep"><option value="">Elija su departamento</option>' + DEPTOS.map(function(x){ return '<option' + (x.toLowerCase() === depActual.toLowerCase() ? " selected" : "") + '>' + esc(x) + '</option>'; }).join("") + '</select></div>'
      + '<div class="campo"><label for="dir">Dirección de entrega</label><input id="dir" autocomplete="street-address" placeholder="Barrio, calle, número de casa y municipio" value="' + esc(String(d.direccion || "").split(" · Ref: ")[0]) + '"></div>'
      + '<div class="campo"><label for="ref">Punto de referencia</label><input id="ref" placeholder="Opcional" value="' + esc(d.referencia || (String(d.direccion || "").split(" · Ref: ")[1] || "")) + '"></div>'
      + resumen(d)
      + '<p class="nota">' + (c.envio === 0 ? "Se lo enviamos hasta su casa." : "Si cambia de departamento, el envío se ajusta a la tarifa de ese lugar.") + '</p>'
      + '<div class="error oculto" id="err"></div>'
      + '<button class="btn" id="ok" type="button">Confirmar dirección de entrega</button>'
      + wa(d, "Hola, sobre la entrega de mi pedido", "Prefiero coordinar por WhatsApp");
    var boton = document.getElementById("ok"), err = document.getElementById("err");
    function mal(t){ err.textContent = t; err.classList.remove("oculto"); boton.disabled = false; boton.textContent = "Confirmar dirección de entrega"; }
    boton.addEventListener("click", function(){
      var dir = document.getElementById("dir").value.trim(), dep = document.getElementById("dep").value, ref = document.getElementById("ref").value.trim();
      err.classList.add("oculto");
      if(!dep) return mal("Elija su departamento.");
      if(dir.length < 10 || !/\s/.test(dir)) return mal("Escriba la dirección completa: barrio, calle, casa y municipio.");
      boton.disabled = true; boton.textContent = "Confirmando…";
      rpc("confirmar_entrega_publica", { p_codigo: codigo, p_token: token, p_direccion: dir, p_referencia: ref, p_departamento: dep }).then(function(r){
        if(!r || !r.ok) return mal(r && r.motivo === "cerrado" ? "Este pedido ya fue entregado o cancelado." : "No pudimos guardar la dirección. Pruebe de nuevo o escríbanos por WhatsApp.");
        cargar(function(n){ if(n.puede_pagar && !n.comprobante) vistaPago(n); else vistaListo(n); window.scrollTo(0, 0); });
      }).catch(function(){ mal("Sin conexión. Revise su internet e intente de nuevo."); });
    });
  }

  // Paso 2: transferir y subir el comprobante.
  function vistaPago(d){
    var c = cuenta(d), archivo = null;
    caja.innerHTML =
      '<p class="kicker">Pedido ' + esc(d.codigo) + '</p><h1>Pague y suba su comprobante</h1>'
      + (retiro(d) ? '<p class="sub">Lo retira en <b>' + esc(lugarTxt(d)) + '</b>, sin costo de envío.</p>' : '<p class="sub">Se lo enviamos a <b>' + esc([String(d.direccion || "").split(" · Ref: ")[0], d.departamento].filter(Boolean).join(", ")) + '</b>. <button class="enlace" id="cambiar" type="button">Cambiar dirección</button></p>')
      + resumen(d)
      + '<h2>1. Transfiera a una de estas cuentas</h2><div id="cuentas"><p class="nota">Cargando cuentas…</p></div>'
      + '<h2>2. Suba la foto del comprobante</h2>'
      + '<label class="subir" id="zona"><input type="file" id="archivo" accept="image/*,application/pdf"><span id="nombreArchivo">Elegir foto o PDF</span></label>'
      + '<div class="error oculto" id="err"></div>'
      + '<button class="btn" id="enviar" type="button" disabled>Enviar comprobante</button>'
      + wa(d, "Hola, sobre el pago de mi pedido", "Tengo una duda");
    var cb = document.getElementById("cambiar"); if(cb) cb.addEventListener("click", function(){ vistaDireccion(d); });
    rpc("cuentas_pago_publicas", {}).then(function(r){ return r && r.cuentas && r.cuentas.length ? r.cuentas : (typeof HAUSLINE_CUENTAS !== "undefined" ? HAUSLINE_CUENTAS : []); }, function(){ return typeof HAUSLINE_CUENTAS !== "undefined" ? HAUSLINE_CUENTAS : []; }).then(function(lista){
      var z = document.getElementById("cuentas"); if(!z) return;
      z.innerHTML = lista.map(function(x){
        var nio = /c[oó]rdoba|nio|c\$/i.test(String(x.moneda || ""));
        return '<div class="cuenta"><div><b>' + esc(x.banco) + ' · ' + esc(x.moneda) + '</b><span class="num">' + esc(x.numero) + '</span><span>' + esc(x.titular) + '</span><span>Monto: <b>' + (nio ? cs(d, c.total) : us(c.total)) + '</b></span></div><button type="button" data-copiar="' + esc(x.numero) + '">Copiar</button></div>';
      }).join("") || '<p class="nota">Escríbanos por WhatsApp y le damos la cuenta.</p>';
    });
    document.getElementById("cuentas").addEventListener("click", function(e){
      var b = e.target.closest("[data-copiar]"); if(!b || !navigator.clipboard) return;
      navigator.clipboard.writeText(b.getAttribute("data-copiar")).then(function(){ b.textContent = "Copiado"; setTimeout(function(){ b.textContent = "Copiar"; }, 1600); }, function(){});
    });
    var err = document.getElementById("err"), boton = document.getElementById("enviar");
    function mal(t){ err.textContent = t; err.classList.remove("oculto"); boton.disabled = !archivo; boton.textContent = "Enviar comprobante"; }
    document.getElementById("archivo").addEventListener("change", function(){
      err.classList.add("oculto"); archivo = this.files && this.files[0] || null;
      if(archivo && !/^(image\/|application\/pdf)/.test(archivo.type)){ archivo = null; mal("Suba una foto (JPG o PNG) o un PDF."); }
      else if(archivo && archivo.size > 6 * 1024 * 1024){ archivo = null; mal("El archivo pesa más de 6 MB. Suba una captura de pantalla."); }
      document.getElementById("nombreArchivo").textContent = archivo ? "✓ " + archivo.name : "Elegir foto o PDF";
      boton.disabled = !archivo;
    });
    boton.addEventListener("click", function(){
      if(!archivo) return;
      err.classList.add("oculto"); boton.disabled = true; boton.textContent = "Enviando…";
      var ext = (String(archivo.name).split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5); if(ext.length < 2) ext = "jpg";
      var ruta = d.codigo + "/" + Date.now() + "." + ext;
      fetch(SUPABASE_URL.replace(/\/rest\/v1\/?$/, "") + "/storage/v1/object/comprobantes/" + ruta, { method: "POST", headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY, "Content-Type": archivo.type }, body: archivo })
        .then(function(r){ if(!r.ok) throw new Error("subida"); return rpc("registrar_comprobante_saldo", { p_codigo: codigo, p_token: token, p_ruta: ruta }); })
        .then(function(r){ if(!r || !r.ok) throw new Error("registro"); d.comprobante = true; vistaListo(d); window.scrollTo(0, 0); })
        .catch(function(){ mal("No pudimos enviar el comprobante. Pruebe de nuevo o mándelo por WhatsApp."); });
    });
  }

  function vistaListo(d){
    var c = cuenta(d);
    var texto = d.comprobante ? (retiro(d) ? "Recibimos su comprobante. Lo revisamos y le avisamos cuando pueda pasar a retirarlo." : "Recibimos su comprobante. Lo revisamos y le enviamos su pedido a la dirección que confirmó.")
      : d.paga_al_recibir ? "Usted paga al recibir: " + us(c.total) + " (" + cs(d, c.total) + ")."
      : c.total > 0.01 ? "Total a pagar: " + us(c.total) + " (" + cs(d, c.total) + "). Le escribimos por WhatsApp para coordinar." : "No tiene que pagar nada más.";
    caja.innerHTML = '<div class="ok"><div class="icono">✅</div><h1>¡Listo, gracias!</h1><p class="sub">' + esc(texto) + '</p>'
      + '<p class="sub" style="margin-top:8px">' + (retiro(d) ? 'Retira en: ' : '') + '<b>' + esc(retiro(d) ? lugarTxt(d) : [String(d.direccion || "").split(" · Ref: ")[0], d.departamento].filter(Boolean).join(", ")) + '</b></p>'
      + (retiro(d) ? '' : '<button class="btn sec" id="cambiar" type="button">Cambiar dirección</button>') + '<a class="btn sec" href="/">Seguir viendo la tienda</a></div>';
    var cb = document.getElementById("cambiar"); if(cb) cb.addEventListener("click", function(){ vistaDireccion(d); });
  }

  cargar(function(d){
    if(retiro(d)){ if(!d.comprobante && d.puede_pagar) vistaPago(d); else vistaListo(d); return; }
    if(d.confirmada && d.comprobante) vistaListo(d);
    else if(d.confirmada && d.puede_pagar) vistaPago(d);
    else vistaDireccion(d);
  });
})();
