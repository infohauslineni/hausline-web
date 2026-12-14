/* Mi cuenta · Detalle del pedido. pedido_cliente(codigo) solo responde si el pedido es de la
   cuenta con sesión (si no → "no encontrado"). Si el pedido está DISPONIBLE (ya en Nicaragua),
   no se muestra seguimiento internacional: se muestra la dirección de entrega, el costo de
   delivery configurado y "Solicitar envío", que registra la solicitud y abre WhatsApp. */
(function () {
  "use strict";
  var C = window.HauslineCuenta;
  var main = document.getElementById("contenido");
  var esc = C.esc;
  var codigo = String(C.param("id") || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  var CAJA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>';
  var CAMION = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>';
  var PIN = '<svg viewBox="0 0 24 24" style="width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;flex:none;margin-top:2px" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
  var WA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5a9.4 9.4 0 0 1-4.8-1.31l-.34-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.43 9.44-9.43a9.4 9.4 0 0 1 9.43 9.44c0 5.2-4.24 9.43-9.44 9.43m8.03-17.46A11.3 11.3 0 0 0 12.05.7C5.8.7.7 5.8.7 12.05c0 2 .52 3.95 1.52 5.66L.6 23.6l6.03-1.58a11.3 11.3 0 0 0 5.42 1.38c6.25 0 11.34-5.09 11.35-11.35 0-3.03-1.18-5.88-3.33-8.02"/></svg>';

  var estado = { p: null, dirs: [], tarifas: [], entrega: null, elegida: null, urls: [], rb: null, orig: null };

  function noEncontrado() {
    main.innerHTML = '<div class="cta-card cta-vacio" style="margin-top:6px"><p style="font-weight:600;font-size:17px">No encontramos el pedido ' + esc(codigo) + " en su cuenta</p>" +
      '<p class="cta-nota" style="font-size:13.5px;margin-top:8px">Solo ve los pedidos hechos con el mismo correo de su cuenta (ya verificado) o comprados con su sesión abierta. Si es suyo y usó otro correo, escríbanos y lo asociamos.</p>' +
      '<a class="cta-btn auto" style="margin-top:18px" href="' + C.linkWhatsApp("Hola, quiero asociar mi pedido " + codigo + " a mi cuenta de HAUSLINE.") + '" target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>' +
      (/^HS\d{6}$/.test(codigo) ? '<p class="cta-nota" style="font-size:13.5px;margin-top:16px">También puede verlo sin iniciar sesión: <a href="/pedido/?c=' + encodeURIComponent(codigo) + '">seguimiento de ' + esc(codigo) + "</a></p>" : "") + "</div>";
  }

  // Etapa de cada producto (seguimiento por producto del panel), en palabras del cliente.
  var ESTADO_ITEM = {
    pendiente: { label: "En fabricación", ok: false },
    recibido: { label: "Listo · revisado en control de calidad", ok: true },
    enviado: { label: "Enviado", ok: true },
    entregado: { label: "Entregado", ok: true },
  };
  // Fotos del pedido con su URL firmada, en orden: control de calidad → recibido → empaque → entrega.
  var TIPOS_FOTO = [
    ["control_calidad", "Control de calidad", "Revisamos su pedido antes de enviarlo. Estas son las fotos reales de su producto."],
    ["recibido_hausline", "Recibido en HAUSLINE", "Su pedido ya llegó a nuestras manos en Nicaragua."],
    ["empaque", "Empaquetado", "Así va empacado su pedido."],
    ["entrega", "Entrega", ""],
  ];
  function armarGaleria(p) {
    var todas = (p.fotos || []).map(function (f, i) { return { tipo: f.tipo, item: f.pedido_item_id || null, url: estado.urls[i] }; }).filter(function (f) { return f.url; });
    var g = [];
    TIPOS_FOTO.forEach(function (t) { todas.forEach(function (f) { if (f.tipo === t[0]) g.push({ tipo: f.tipo, item: f.item, url: f.url, titulo: t[1] }); }); });
    g.forEach(function (f, i) { f.indice = i; });
    estado.galeria = g;
  }
  function fotosDe(itemId) {
    return (estado.galeria || []).filter(function (f) { return f.tipo === "control_calidad" && itemId && f.item === itemId; });
  }

  var disponible = function (p) { return p.estado_codigo === "disponible_entrega" || p.estado_codigo === "pagado"; };
  function linkSeguro(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : null; }

  // Pedido de producto ORIGINAL (comprado para el cliente en una tienda oficial en línea): no hay
  // fabricación ni control de calidad; esa etapa es "Compra en tienda oficial" y se muestran los
  // datos de la compra. Si la función aún no existe en la base, el pedido se ve como siempre.
  var COMPRA_ORIGINAL = "Compra en tienda oficial";
  async function cargarOriginal() {
    try {
      var x = await C.sb.rpc("pedido_original_publico", { p_codigo: codigo });
      return !x.error && x.data && x.data.original ? x.data : null;
    } catch (e) { return null; }
  }
  function etiquetaEtapa(e) {
    return estado.orig && (e.id === "fabricacion" || e.id === "calidad") ? COMPRA_ORIGINAL : e.label;
  }

  function progreso(estadoCodigo) {
    var e = C.etapa(estadoCodigo);
    if (e.id === "cancelado") return '<p class="cta-sub" style="margin:0">Este pedido fue cancelado. Si tiene dudas, escríbanos por WhatsApp.</p>';
    var etapas = estado.orig ? C.ETAPAS.filter(function (x) { return x.id !== "calidad"; }) : C.ETAPAS;
    var id = estado.orig && e.id === "calidad" ? "fabricacion" : e.id;
    var actual = 0;
    etapas.forEach(function (x, i) { if (x.id === id) actual = i; });
    return '<ol class="cta-pasos">' + etapas.map(function (paso, i) {
      var clase = i < actual || e.id === "entregado" ? "hecho" : i === actual ? "actual" : "";
      return '<li class="cta-paso ' + clase + '"><span class="n" aria-hidden="true">' + (clase === "hecho" ? "✓" : "") + "</span>" + esc(etiquetaEtapa(paso)) + (clase === "actual" ? '<span class="cta-nota" style="margin:0 0 0 auto">Actual</span>' : "") + "</li>";
    }).join("") + "</ol>";
  }

  function seccionOriginal(p) {
    var o = estado.orig;
    if (!o || p.estado_codigo === "cancelado") return "";
    var kv = function (k, v) { return v ? '<div class="cta-kv"><span>' + esc(k) + "</span><b>" + esc(v) + "</b></div>" : ""; };
    var url = /^https:\/\//i.test(String(o.url_rastreo || "")) ? String(o.url_rastreo) : null;
    return '<section class="cta-sec"><h2 class="cta-sec-h">Producto original</h2><div class="cta-card cta-pad">' +
      '<p class="cta-nota" style="margin:0 0 10px">Su producto es original: lo compramos para usted en ' + esc(o.tienda || "la tienda oficial") + ", sin pasar por control de calidad." +
      (o.pedido_tienda ? "" : " Aquí verá el número de pedido de la tienda en cuanto lo compremos.") + "</p>" +
      kv("Tienda", o.tienda) + kv("Nº de pedido de la tienda", o.pedido_tienda) + kv("Rastreo de la tienda", o.rastreo) +
      (url ? '<a class="cta-btn linea" style="margin-top:12px" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Rastrear el envío de la tienda</a>' : "") +
      "</div></section>";
  }
  function entregaEstimada(p) {
    var e = C.etapa(p.estado_codigo);
    if (e.id === "entregado") return p.fecha_entrega ? "Entregado el " + C.fecha(p.fecha_entrega) : "Entregado";
    if (e.id === "cancelado") return "—";
    if (e.id === "disponible") return "Ya está en Nicaragua";
    if (p.fecha_estimada) {
      // Si llegó el día y el pedido sigue en camino (p. ej. en País de destino, sin pasar a
      // Disponible), la entrega se corre 3 días más cada vez: nunca mostramos una fecha vencida.
      var f = new Date(String(p.fecha_estimada).slice(0, 10) + "T12:00:00");
      var hoy = new Date(); hoy.setHours(12, 0, 0, 0);
      var g = 0;
      while (f.getTime() <= hoy.getTime() && g++ < 60) f.setDate(f.getDate() + 3);
      return C.fecha(f.toISOString().slice(0, 10));
    }
    return p.envio_rapido ? "15–20 días" : "20–25 días";
  }

  // Misma aclaración que en la tienda (config.js → textoTiemposEnvio).
  function aclaracionTiempos(p) {
    return "El tiempo de entrega incluye aprox. 4 a 5 días de preparación, o lo que indique el producto (es igual en estándar y en rápido); " +
      "el resto es tránsito, que empieza a contar cuando su pedido sale en camino. Las fechas son aproximadas, no exactas: muchas veces las paqueterías retrasan los envíos.";
  }

  function tarjetaProducto(p) {
    var e = C.etapa(p.estado_codigo);
    var items = p.productos || [];
    var it = items[0] || {};
    var foto = C.img(it.imagen);
    var det = [it.talla ? "Talla " + it.talla : null, it.color ? String(it.color).toUpperCase() : null].filter(Boolean).join(" · ");
    // Pedido con varios productos: se listan TODOS (foto, talla, color, cantidad, precio), con la
    // etapa de CADA producto y sus fotos de control de calidad. Se envían juntos cuando todos
    // estén fabricados y revisados.
    var enCamino = ["pendiente", "fabricacion", "calidad"].indexOf(e.id) !== -1;
    var otros = items.length > 1 ? '<p class="cta-eyebrow" style="margin:0 0 10px">' + items.length + " productos en este pedido</p>" + items.map(function (o) {
      var f = C.img(o.imagen);
      var detalle = [o.talla ? "Talla " + o.talla : null, o.color ? String(o.color).toUpperCase() : null, o.cantidad > 1 ? "×" + o.cantidad : null].filter(Boolean).join(" · ");
      var ei = ESTADO_ITEM[o.estado_item || "pendiente"] || ESTADO_ITEM.pendiente;
      if (estado.orig && (o.estado_item || "pendiente") === "pendiente") ei = { label: "En compra", ok: false };
      else if (estado.orig && o.estado_item === "recibido") ei = { label: "Recibido", ok: true };
      var qc = fotosDe(o.id);
      return '<div class="cta-item" style="align-items:flex-start"><span class="cta-foto">' + (f ? '<img src="' + esc(f) + '" alt="" loading="lazy">' : CAJA) + '</span><div style="min-width:0;flex:1"><b style="display:block;font-weight:600">' + esc(o.marca || "") + '</b><span class="cta-prod" style="margin:0;white-space:normal">' + esc(o.producto || "") + "</span>" +
        (detalle ? '<span class="cta-prod" style="margin:0;color:var(--texto-3)">' + esc(detalle) + "</span>" : "") +
        (enCamino && e.id !== "cancelado" ? '<span class="cta-item-estado' + (ei.ok ? " ok" : "") + '">' + esc(ei.label) + "</span>" : "") +
        (qc.length ? '<span class="cta-prod" style="margin:4px 0 0;color:var(--texto-2);white-space:normal">📷 ' + qc.length + (qc.length === 1 ? " foto" : " fotos") + " de control de calidad abajo</span>" : "") + "</div>" +
        (o.precio_unitario != null ? '<b style="font-weight:500;font-size:13px;white-space:nowrap">' + esc(C.monto(o.precio_unitario * (o.cantidad || 1), p.moneda)) + "</b>" : "") + "</div>";
    }).join("") +
      (enCamino ? '<div class="cta-aviso-juntos">📦 <span>Su pedido tiene ' + items.length + " productos: se envían <b>todos juntos una vez que " + (estado.orig ? "estén todos comprados" : "estén fabricados y revisados") + "</b>. Le avisaremos una vez despachados.</span></div>" : "") : "";
    return '<div class="cta-card cta-pad"><div style="display:flex;gap:16px;align-items:center">' +
      '<span class="cta-foto" style="width:96px;height:96px">' + (foto ? '<img src="' + esc(foto) + '" alt="" loading="lazy">' : CAJA) + "</span>" +
      '<div style="min-width:0;flex:1">' + (items.length > 1
        ? '<b style="display:block;font-weight:600;font-size:15px">' + items.length + ' productos</b><span class="cta-prod" style="margin:0">' + esc(items.map(function (o) { return o.marca || o.producto; }).filter(Boolean).join(", ")) + "</span>"
        : '<b style="display:block;font-weight:600;font-size:15px">' + esc(it.marca || "") + '</b><span class="cta-prod" style="margin:0">' + esc(it.producto || "Su pedido") + "</span>" +
          (det ? '<span class="cta-prod" style="margin:0;color:var(--texto-3)">' + esc(det) + "</span>" : "")) +
      '<span class="cta-prod" style="margin:0;color:var(--texto-3)">Pedido #' + esc(p.codigo) + "</span>" +
      (p.total != null ? '<b style="display:block;font-weight:600;margin-top:2px">' + esc(C.monto(p.total, p.moneda)) + "</b>" : "") +
      '<span class="cta-estado' + (e.id === "cancelado" ? " cancelado" : "") + '" style="background:' + (e.id === "cancelado" ? "var(--rojo-bg)" : "var(--verde-bg)") + ';padding:4px 10px;border-radius:999px"><i></i>' + esc(disponible(p) ? "Disponible para entrega" : etiquetaEtapa(e)) + "</span>" +
      "</div></div>" + (otros ? '<div style="margin-top:12px;border-top:1px solid var(--borde);padding-top:12px">' + otros + "</div>" : "") + "</div>";
  }

  function envioIncluido() { return Boolean(estado.entrega && estado.entrega.costo != null && Number(estado.entrega.costo) === 0); }
  function bloqueEntrega() {
    var p = estado.p, d = estado.elegida, ent = estado.entrega;
    // Envío en 0 = ya viene incluido en el precio (Cargotrans hasta su casa).
    var incluido = envioIncluido(), costo = incluido ? 0 : C.costoDelivery(d, estado.tarifas);
    var html = '<section class="cta-card cta-pad" style="margin-top:12px">' +
      '<div class="cta-listo"><span class="cta-listo-ic">' + CAMION + '</span><div><h2 style="margin:0;font-size:17px;font-weight:600">¡Su pedido ya está disponible!</h2><p class="cta-sub" style="margin-top:4px;font-size:14px">Su pedido ya se encuentra en Nicaragua. Solicite el envío a su dirección registrada.</p></div></div>';
    if (ent && ent.solicitada_at) {
      html += '<div class="cta-nota-ok">✓ <span>Solicitó el envío el ' + esc(C.fecha(ent.solicitada_at)) + (ent.direccion ? " a “" + esc(ent.direccion.nombre) + "”" : "") + ". Le confirmamos la entrega por WhatsApp.</span></div>";
    }
    html += '<p class="cta-eyebrow" style="margin:18px 0 8px">Dirección de entrega</p>';
    if (!d) {
      html += '<div class="cta-dir" style="padding:20px;text-align:center"><p style="margin:0;font-weight:600">Todavía no tiene una dirección guardada</p><p class="cta-nota" style="font-size:13px">Agréguela para ver el costo de delivery y solicitar el envío.</p>' +
        '<a class="cta-btn auto" style="margin-top:14px" href="/cuenta/direccion/?volver=' + encodeURIComponent("/cuenta/pedido/?id=" + p.codigo) + '">Agregar dirección</a></div></section>';
      return html;
    }
    var mapsUrl = d.lat != null && d.lng != null ? "https://www.google.com/maps?q=" + d.lat + "," + d.lng : null;
    html += '<div class="cta-dir"><div style="display:flex;gap:10px;padding:14px">' + PIN + '<div><b style="display:block;font-weight:600">' + esc(d.nombre) + "</b>" +
      C.lineasDireccion(d).map(function (l) { return '<span class="cta-prod" style="margin:0;white-space:normal">' + esc(l) + "</span>"; }).join("") + "</div></div>" +
      '<div style="position:relative"><div id="mapaEntrega"></div>' + (mapsUrl ? '<a class="cta-mapa-btn" href="' + esc(mapsUrl) + '" target="_blank" rel="noopener noreferrer">Ver en mapa</a>' : "") + "</div></div>" +
      '<div class="cta-kv" style="margin-top:12px;border-top:0"><span>' + (incluido ? "Envío por Cargotrans" : "Costo de delivery") + "</span><b>" + esc(incluido ? "Incluido" : costo != null ? C.monto(costo) : "A cotizar por WhatsApp") + "</b></div>" +
      (Number(p.saldo || 0) > 0.01 ? '<div class="cta-kv"><span>Saldo pendiente del pedido</span><b>' + esc(C.monto(p.saldo, p.moneda)) + "</b></div>" : "") +
      '<button type="button" class="cta-btn" id="solicitar" style="margin-top:14px">' + (ent && ent.solicitada_at ? "Volver a solicitar envío" : "Solicitar envío a esta dirección") + "</button>" +
      '<div style="text-align:center;margin-top:18px"><p style="margin:0;font-weight:600;font-size:14px">¿Necesita cambiar su dirección?</p><p class="cta-nota" style="margin-top:2px">Puede actualizarla antes de solicitar el envío.</p>' +
      '<button type="button" class="cta-btn linea" id="cambiar" style="margin-top:12px">Cambiar dirección</button></div></section>';
    return html;
  }

  function pintar() {
    var p = estado.p;
    var e = C.etapa(p.estado_codigo);
    armarGaleria(p);
    var html = '<h1 class="cta-h1" style="font-family:var(--font);font-weight:600;font-size:22px;margin:0 0 14px">Detalle del pedido</h1>' + tarjetaProducto(p) + '<div id="pedTiempos"></div>';

    if (disponible(p)) {
      html += bloqueEntrega() + seccionFotos(p);
    } else {
      if (p.notas_publicas && e.id !== "cancelado") html += '<p class="cta-sub" style="font-size:14px;margin-top:14px">' + esc(p.notas_publicas) + "</p>";
      html += seccionFotos(p);
      html += '<section class="cta-sec"><h2 class="cta-sec-h">Progreso</h2><div class="cta-card cta-pad">' + progreso(p.estado_codigo) + "</div></section>";
      html += seccionOriginal(p);
      // El tracking de Everest (Miami → Nicaragua) no se le muestra al cliente.
      var tray = (p.trayectos || []).filter(function (t) { return t.tracking && !/everest/i.test(String(t.transportista || "")); });
      if (e.id !== "entregado" && e.id !== "cancelado") {
        html += '<section class="cta-sec"><h2 class="cta-sec-h">Envío</h2><div class="cta-card cta-pad"><div class="cta-kv"><span>Entrega estimada</span><b>' + esc(entregaEstimada(p)) + "</b></div>" +
          (tray.length ? tray.map(function (t) {
            var url = linkSeguro(t.url_tracking);
            return '<div class="cta-kv"><span>Tracking' + (t.transportista ? " · " + esc(t.transportista) : "") + "</span><b>" + (url ? '<a class="cta-guia" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(t.tracking) + " ↗</a>" : '<span class="cta-guia">' + esc(t.tracking) + "</span>") + "</b></div>";
          }).join("") : "") + '<p class="cta-nota" style="font-size:12.5px;line-height:1.5;margin:10px 0 0">' + esc(aclaracionTiempos(p)) + "</p></div></section>";
      }
      var hist = (p.historial || []).slice().reverse();
      if (hist.length) {
        html += '<section class="cta-sec"><h2 class="cta-sec-h">Historial</h2><div class="cta-card cta-pad"><ol class="cta-hist">' + hist.map(function (h) {
          return '<li><time datetime="' + esc(h.fecha) + '">' + esc(C.fecha(h.fecha)) + '</time><span><b style="font-weight:600">' + esc(etiquetaEtapa(C.etapa(h.estado_codigo))) + "</b>" + (h.nota ? "<small>" + esc(h.nota) + "</small>" : "") + "</span></li>";
        }).join("") + "</ol></div></section>";
      }
    }
    if (p.total != null) {
      html += '<section class="cta-sec"><h2 class="cta-sec-h">Resumen de pago</h2><div class="cta-card cta-pad">' +
        '<div class="cta-kv"><span>Total del pedido</span><b>' + esc(C.monto(p.total, p.moneda)) + "</b></div>" +
        '<div class="cta-kv"><span>Pagado</span><b>' + esc(C.monto(p.abono, p.moneda)) + "</b></div>" +
        '<div class="cta-kv"><span>Saldo pendiente</span><b>' + esc(C.monto(p.saldo, p.moneda)) + "</b></div></div></section>";
    }
    html += '<section class="cta-sec"><a class="cta-btn linea" href="' + C.linkWhatsApp("Hola, tengo una consulta sobre mi pedido " + p.codigo + ".") + '" target="_blank" rel="noopener noreferrer">¿Dudas? Escríbanos por WhatsApp</a></section>';
    html += seccionCancelacion(p);
    if (e.id === "entregado") {
      var prod = (p.productos || []).filter(function (o) { return o.codigo; })[0];
      html = html.replace('<div id="pedTiempos"></div>', '<div id="pedTiempos"></div><div style="margin-top:12px;display:grid;gap:12px">' +
        C.encuestaEntrega(p.codigo, prod && prod.codigo) +
        (prod ? '<a class="cta-btn linea" href="/p/' + encodeURIComponent(prod.codigo) + '/">Comprar de nuevo</a>' : "") + "</div>");
    }
    main.innerHTML = html;
    if (C.revisarEncuestas) C.revisarEncuestas(main);
    // Preparación aprox. del producto y aviso de demora (se llena cuando llega el catálogo).
    if (C.avisoTiempos) C.avisoTiempos(p).then(function (t) { var c = document.getElementById("pedTiempos"); if (c && t) c.innerHTML = '<div style="margin-top:12px;display:grid;gap:12px">' + t + "</div>"; }).catch(function () {});
    main.querySelectorAll("[data-rb]").forEach(function (b) { b.addEventListener("click", function () { accionReembolso(b.dataset.rb); }); });
    document.title = "Pedido " + p.codigo + " · HAUSLINE";

    var m = document.getElementById("mapaEntrega");
    if (m && estado.elegida) C.mapa(m, { lat: estado.elegida.lat, lng: estado.elegida.lng });
    var bs = document.getElementById("solicitar"); if (bs) bs.addEventListener("click", solicitar);
    var bc = document.getElementById("cambiar"); if (bc) bc.addEventListener("click", cambiarDireccion);
    main.querySelectorAll("[data-foto]").forEach(function (b) {
      b.addEventListener("click", function () { C.visor(estado.galeria, Number(b.dataset.foto)); });
    });
  }

  // Fotos agrupadas por tipo; las de control de calidad, además, por producto (pedidos de varios).
  function seccionFotos(p) {
    var g = estado.galeria || [];
    if (!g.length) return "";
    var items = p.productos || [];
    var boton = function (f) { return '<button type="button" data-foto="' + f.indice + '" aria-label="Ver foto ampliada"><img src="' + esc(f.url) + '" alt="" loading="lazy"></button>'; };
    var html = "";
    TIPOS_FOTO.forEach(function (t) {
      var del = g.filter(function (f) { return f.tipo === t[0]; });
      if (!del.length) return;
      var cuerpo;
      if (t[0] === "control_calidad" && items.length > 1) {
        var porItem = items.map(function (it) {
          var fs = del.filter(function (f) { return f.item === it.id; });
          return fs.length ? '<p style="margin:12px 0 8px;font-size:13px;font-weight:600">' + esc([it.marca, it.producto].filter(Boolean).join(" · ") + (it.talla ? " · Talla " + it.talla : "")) + '</p><div class="cta-fotos">' + fs.map(boton).join("") + "</div>" : "";
        }).join("");
        var generales = del.filter(function (f) { return !f.item || !items.some(function (it) { return it.id === f.item; }); });
        cuerpo = porItem + (generales.length ? '<p style="margin:12px 0 8px;font-size:13px;font-weight:600">Pedido completo</p><div class="cta-fotos">' + generales.map(boton).join("") + "</div>" : "");
      } else {
        cuerpo = '<div class="cta-fotos" style="margin-top:10px">' + del.map(boton).join("") + "</div>";
      }
      html += '<div class="cta-grupo-fotos"><b style="display:block;font-weight:600">' + esc(t[1]) + "</b>" + (t[2] ? '<p class="cta-nota" style="margin:2px 0 0">' + esc(t[2]) + "</p>" : "") + cuerpo + "</div>";
    });
    return '<section class="cta-sec"><h2 class="cta-sec-h">Fotos de su pedido <span class="cta-nota" style="margin:0;font-weight:400">Toque para ampliar</span></h2><div class="cta-card cta-pad">' + html + "</div></section>";
  }

  /* ---------------- Cancelar pedido = SOLICITUD de reembolso ----------------
     El cliente no cancela directo: deja el motivo + la cuenta para el reembolso y HAUSLINE lo
     revisa. Los motivos dependen de la etapa (los da la base, que también los valida): el de
     calidad solo en las 48 h tras las fotos de control de calidad; en tránsito, solo motivos
     comprobables. Si se rechaza, el cliente elige: seguir con el pedido o cancelar sin reembolso. */
  var MOTIVOS = {
    error_pedido: "Elegí por error la talla, el color o el modelo",
    pedido_duplicado: "Hice el mismo pedido dos veces por error",
    demora_preparacion: "La preparación superó el tiempo que me indicaron",
    calidad_no_coincide: "Las fotos de control de calidad muestran otro modelo, talla o color",
    calidad_defecto: "Las fotos de control de calidad muestran un defecto, daño o mancha",
    calidad_expectativas: "La calidad que se ve en las fotos no corresponde a lo ofrecido",
    retraso_excesivo: "El pedido superó ampliamente el tiempo de entrega estimado",
    paquete_perdido: "La paquetería reportó el paquete como perdido o dañado",
    llego_danado: "Las fotos de recibido muestran el producto dañado",
    no_coincide: "El producto recibido no es el que pedí",
    otro: "Otro motivo (escríbalo usted)",
  };
  function introEtapa(rb) {
    if (rb.etapa === "calidad") return "Está dentro de las <b>48 horas</b> para revisar las fotos de control de calidad" + (rb.qc_vence ? " (hasta el " + esc(C.fecha(rb.qc_vence, true)) + ")" : "") + ". Si el producto no es lo que pidió o no cumple sus expectativas, cuéntenos qué vio en las fotos.";
    if (rb.etapa === "transito") return "Su pedido ya pasó el control de calidad y va en camino. En esta etapa solo se aceptan motivos que se puedan <b>comprobar</b>.";
    if (rb.etapa === "disponible") return "Su pedido ya está en Nicaragua. Solo se aceptan motivos que se puedan comprobar con las fotos de recibido.";
    return "Su pedido todavía se está preparando.";
  }
  function avisoRevision(rb) {
    var pagado = Number(rb.monto_pagado || 0) > 0 ? " (" + esc(C.monto(rb.monto_pagado, rb.moneda)) + ")" : "";
    return '<div class="cta-aviso-juntos" style="margin-top:14px;background:#fff7e6;color:#6b4a0c">⚠️ <span>Esto es una <b style="color:inherit">solicitud de reembolso</b>, no una cancelación inmediata. HAUSLINE la revisa y el reembolso <b style="color:inherit">solo se aprueba si el motivo es real y se puede verificar</b> (por ejemplo, con las fotos de control de calidad). Si no se aprueba, va a poder elegir entre <b style="color:inherit">seguir con su pedido</b> o <b style="color:inherit">cancelarlo sin reembolso</b>, perdiendo lo pagado' + pagado + ".</span></div>";
  }

  function seccionCancelacion(p) {
    var rb = estado.rb;
    if (!rb) return "";
    var s = rb.solicitud;
    var tarjeta = function (titulo, cuerpo) { return '<section class="cta-sec"><h2 class="cta-sec-h">Cancelación</h2><div class="cta-card cta-pad"><b style="display:block;font-weight:600;font-size:15px">' + titulo + "</b>" + cuerpo + "</div></section>"; };
    var datos = s ? '<div class="cta-kv" style="margin-top:10px"><span>Motivo</span><b style="white-space:normal;text-align:right">' + esc(s.motivo_label) + "</b></div>" +
      '<div class="cta-kv"><span>Reembolso a</span><b>' + esc(s.banco) + " · ****" + esc(String(s.numero_cuenta || "").slice(-4)) + "</b></div>" : "";
    if (s && s.estado === "pendiente") {
      return tarjeta("Solicitud de cancelación en revisión",
        '<p class="cta-nota" style="font-size:13.5px;margin-top:4px">La envió el ' + esc(C.fecha(s.created_at)) + ". HAUSLINE la está revisando y le avisamos por aquí y por correo. Mientras tanto, su pedido sigue su curso.</p>" + datos +
        '<button type="button" class="cta-btn linea" style="margin-top:14px" data-rb="seguir">Retirar solicitud y seguir con mi pedido</button>');
    }
    if (s && s.estado === "rechazada") {
      return tarjeta("Su solicitud de cancelación no fue aprobada",
        (s.respuesta ? '<p class="cta-sub" style="font-size:14px;margin-top:6px">“' + esc(s.respuesta) + "”</p>" : "") + datos +
        '<p style="margin:16px 0 8px;font-weight:600;font-size:14px">¿Qué desea hacer?</p>' +
        '<div class="cta-botones"><button type="button" class="cta-btn chico" data-rb="seguir">Seguir con mi pedido</button><button type="button" class="cta-btn linea chico" data-rb="perder">Cancelar sin reembolso</button></div>' +
        '<p class="cta-nota" style="font-size:12.5px;margin-top:10px">Si cancela sin reembolso, pierde lo pagado' + (Number(rb.monto_pagado || 0) > 0 ? " (" + esc(C.monto(rb.monto_pagado, rb.moneda)) + ")" : "") + ".</p>" +
        (s.plazo_decision_at ? '<p class="cta-nota" style="font-size:12.5px;margin-top:4px">Tiene hasta el <b>' + esc(C.fecha(s.plazo_decision_at, true)) + "</b> para elegir. Si no elige, su pedido sigue su curso.</p>" : ""));
    }
    if (s && s.estado === "aprobada") {
      return tarjeta("Cancelación aprobada",
        '<p class="cta-nota" style="font-size:13.5px;margin-top:4px">Aprobamos su solicitud' + (s.monto_reembolso != null ? " y le reembolsamos " + esc(C.monto(s.monto_reembolso, rb.moneda)) : "") + " a la cuenta que indicó." + (s.respuesta ? " " + esc(s.respuesta) : "") + "</p>" + datos);
    }
    if (s && s.estado === "cancelada_sin_reembolso") {
      return tarjeta("Eligió cancelar sin reembolso", '<p class="cta-nota" style="font-size:13.5px;margin-top:4px">Registramos su decisión. HAUSLINE cancelará su pedido en breve.</p>');
    }
    var vencio = s && s.estado === "retirada" && s.vencida ? '<div class="cta-nota-ok" style="margin:0 0 12px;text-align:left">✓ <span>Venció el plazo de 48 horas para elegir: su pedido sigue su curso.</span></div>' : "";
    if (rb.etapa === "no_permitida" || !(rb.motivos || []).length || Number(rb.intentos || 0) >= 3) return vencio ? '<section class="cta-sec">' + vencio + "</section>" : "";
    return '<section class="cta-sec" style="text-align:center">' + vencio + '<button type="button" class="cta-link" data-rb="abrir" style="font-size:13.5px">¿Necesita cancelar su pedido?</button>' +
      (rb.etapa === "calidad" && rb.qc_vence ? '<p class="cta-nota" style="font-size:12.5px;margin-top:4px">Tiene hasta el ' + esc(C.fecha(rb.qc_vence, true)) + " para reportar un problema con las fotos de control de calidad.</p>" : "") + "</section>";
  }

  async function accionReembolso(accion) {
    if (accion === "abrir") return formularioCancelacion();
    if (accion === "perder") {
      var h = C.hoja('<p class="cta-sub" style="font-size:14px;margin:0">Va a cancelar su pedido <b>sin reembolso</b>: pierde lo pagado' + (Number(estado.rb.monto_pagado || 0) > 0 ? " (" + esc(C.monto(estado.rb.monto_pagado, estado.rb.moneda)) + ")" : "") + ". Esto no se puede deshacer.</p>" +
        '<div class="cta-botones" style="margin-top:18px"><button type="button" class="cta-btn linea chico" id="rbNo">Volver</button><button type="button" class="cta-btn chico" id="rbSi">Sí, cancelar</button></div>', "¿Cancelar sin reembolso?");
      h.panel.querySelector("#rbNo").addEventListener("click", h.cerrar);
      h.panel.querySelector("#rbSi").addEventListener("click", async function () {
        this.disabled = true;
        try { var r = await C.decidirReembolso(estado.p.codigo, "cancelar_sin_reembolso"); h.cerrar(); C.aviso(r && r.vencido ? "Venció el plazo para elegir: su pedido sigue su curso." : "Registramos su decisión."); await recargarReembolso(); }
        catch (err) { this.disabled = false; C.aviso(C.mensajeError(err), "error"); }
      });
      return;
    }
    if (accion === "seguir") {
      try { await C.decidirReembolso(estado.p.codigo, "seguir"); C.aviso("¡Listo! Su pedido sigue su curso."); await recargarReembolso(); }
      catch (err) { C.aviso(C.mensajeError(err), "error"); }
    }
  }
  async function recargarReembolso() { estado.rb = await C.reembolso(codigo); pintar(); }

  function formularioCancelacion() {
    var rb = estado.rb;
    var elegido = null;
    var html = '<p class="cta-sub" style="font-size:14px;margin:0">' + introEtapa(rb) + "</p>" +
      '<p class="cta-eyebrow" style="margin:18px 0 8px">¿Por qué desea cancelar?</p>' +
      rb.motivos.filter(function (m) { return MOTIVOS[m]; }).map(function (m) { return '<button type="button" class="cta-opcion" data-motivo="' + esc(m) + '"><span class="radio"></span><span>' + esc(MOTIVOS[m]) + "</span></button>"; }).join("") +
      '<label class="cta-field" style="margin-top:16px"><span id="rbDetalleLbl">Cuéntenos qué pasó</span><textarea class="cta-input" id="rbDetalle" rows="3" maxlength="1000" style="resize:vertical" placeholder="Explique con detalle. Si es por las fotos, díganos qué vio."></textarea></label>' +
      '<p class="cta-eyebrow" style="margin:18px 0 0">Cuenta para el reembolso</p>' +
      '<label class="cta-field" style="margin-top:8px"><span>Banco</span><input class="cta-input" id="rbBanco" maxlength="60" placeholder="Ej. LAFISE, BAC, Banpro"></label>' +
      '<label class="cta-field"><span>Número de cuenta</span><input class="cta-input" id="rbNumero" inputmode="numeric" maxlength="40" placeholder="Solo números"></label>' +
      '<label class="cta-field"><span>Nombre del titular de la cuenta</span><input class="cta-input" id="rbTitular" maxlength="120" placeholder="Nombre completo de la persona a quien se le reembolsa" autocomplete="name"></label>' +
      avisoRevision(rb) +
      '<label class="cta-check"><input type="checkbox" id="rbEntiendo"> Entiendo que el reembolso depende de la revisión de HAUSLINE.</label>' +
      '<p class="cta-nota" id="rbError" style="color:#b42318;font-size:13px;margin-top:10px" hidden></p>' +
      '<div class="cta-botones" style="margin-top:16px"><button type="button" class="cta-btn linea chico" id="rbSeguir">Seguir con mi pedido</button><button type="button" class="cta-btn chico" id="rbEnviar">Enviar solicitud</button></div>';
    var h = C.hoja(html, "Cancelar pedido " + estado.p.codigo);
    var q = function (sel) { return h.panel.querySelector(sel); };
    h.panel.querySelectorAll("[data-motivo]").forEach(function (b) {
      b.addEventListener("click", function () {
        elegido = b.dataset.motivo;
        h.panel.querySelectorAll("[data-motivo]").forEach(function (x) { x.classList.toggle("on", x === b); });
        q("#rbDetalleLbl").textContent = elegido === "otro" ? "Escriba su motivo" : "Cuéntenos qué pasó";
        q("#rbDetalle").placeholder = elegido === "otro" ? "Explique con detalle por qué desea cancelar. Revisamos que sea un motivo real y comprobable." : "Explique con detalle. Si es por las fotos, díganos qué vio.";
        if (elegido === "otro") q("#rbDetalle").focus();
      });
    });
    q("#rbSeguir").addEventListener("click", h.cerrar);
    q("#rbEnviar").addEventListener("click", async function () {
      var btn = this, err = q("#rbError");
      var d = { motivo: elegido, detalle: q("#rbDetalle").value.trim(), banco: q("#rbBanco").value.trim(), numero: q("#rbNumero").value.replace(/[^0-9]/g, ""), titular: q("#rbTitular").value.trim() };
      var falta = !d.motivo ? "Elija el motivo." : d.detalle.length < 15 ? "Cuéntenos con más detalle qué pasó (mínimo 15 caracteres)." :
        d.banco.length < 2 ? "Indique el banco." : d.numero.length < 6 ? "Revise el número de cuenta." : d.titular.length < 5 ? "Escriba el nombre completo del titular." :
        !q("#rbEntiendo").checked ? "Marque que entiende que el reembolso depende de la revisión." : "";
      if (falta) { err.textContent = falta; err.hidden = false; return; }
      err.hidden = true; btn.disabled = true; btn.textContent = "Enviando…";
      try {
        await C.solicitarReembolso(estado.p.codigo, d);
        h.panel.innerHTML = '<div style="text-align:center;padding:10px 0"><p style="font-weight:600;font-size:18px;margin:0 0 6px">Solicitud enviada</p><p class="cta-nota" style="font-size:14px;max-width:320px;margin:0 auto">HAUSLINE va a revisar su solicitud y le avisamos por aquí y por correo. Mientras tanto, su pedido sigue su curso.</p>' +
          '<button type="button" class="cta-btn" style="margin-top:18px" id="rbOk">Entendido</button></div>';
        h.panel.querySelector("#rbOk").addEventListener("click", function () { h.cerrar(); });
        await recargarReembolso();
      } catch (e) {
        btn.disabled = false; btn.textContent = "Enviar solicitud";
        err.textContent = C.mensajeError(e); err.hidden = false;
      }
    });
  }

  function cambiarDireccion() {
    var volver = encodeURIComponent("/cuenta/pedido/?id=" + estado.p.codigo);
    var html = estado.dirs.map(function (d) {
      var c = C.costoDelivery(d, estado.tarifas);
      var on = estado.elegida && d.id === estado.elegida.id;
      return '<button type="button" class="cta-opcion' + (on ? " on" : "") + '" data-id="' + esc(d.id) + '"><span class="radio"></span><span style="min-width:0;flex:1"><b style="font-weight:600">' + esc(d.nombre) + "</b>" + (d.predeterminada ? ' <span class="cta-pill">Predeterminada</span>' : "") +
        '<span class="cta-prod" style="margin:2px 0 0">' + esc(d.direccion + ", " + d.ciudad) + '</span><span class="cta-prod" style="margin:0">' + esc(envioIncluido() ? "Envío incluido" : "Delivery: " + (c != null ? C.monto(c) : "a cotizar")) + "</span></span></button>";
    }).join("") +
      '<div class="cta-botones" style="margin-top:14px">' +
      (estado.elegida ? '<a class="cta-btn linea chico" href="/cuenta/direccion/?id=' + encodeURIComponent(estado.elegida.id) + "&volver=" + volver + '">Editar esta</a>' : "<span></span>") +
      '<a class="cta-btn chico" href="/cuenta/direccion/?volver=' + volver + '">Agregar nueva</a></div>';
    var h = C.hoja(html, "Elija la dirección de entrega");
    h.panel.querySelectorAll("[data-id]").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.elegida = estado.dirs.filter(function (d) { return d.id === b.dataset.id; })[0] || estado.elegida;
        h.cerrar(); pintar();
      });
    });
  }

  async function solicitar() {
    var d = estado.elegida, p = estado.p;
    var h = C.hoja('<div style="text-align:center;padding:26px 0"><span class="cta-spin"></span><p style="font-weight:600;font-size:17px;margin:16px 0 4px">Solicitando envío</p><p class="cta-nota">Estamos registrando su solicitud…</p></div>');
    try {
      var inicio = Date.now();
      var incluido = envioIncluido();
      var r = await C.solicitarEntrega(p.codigo, d.id);
      var falta = 700 - (Date.now() - inicio); if (falta > 0) await new Promise(function (ok) { setTimeout(ok, falta); });
      estado.entrega = r;
      var msg = C.mensajeEnvio(p.codigo, d, incluido ? 0 : r && r.costo != null ? Number(r.costo) : C.costoDelivery(d, estado.tarifas));
      h.panel.innerHTML = '<div style="text-align:center"><span class="cta-wa-badge">' + WA + '</span><p style="font-weight:600;font-size:18px;margin:12px 0 4px">Solicitud registrada</p><p class="cta-nota" style="font-size:14px;margin:0 auto;max-width:300px">Será redirigido a WhatsApp para confirmar su entrega con HAUSLINE.</p></div>' +
        '<div class="cta-wa"><div class="cta-wa-h"><span class="cta-wa-av">H</span><span><b>HAUSLINE</b><small>en línea</small></span></div><div class="cta-wa-b"><p class="cta-wa-msg">' + esc(msg) + "<small>✓✓</small></p></div></div>" +
        '<a class="cta-btn cta-btn-wa" style="margin-top:16px" href="' + esc(C.linkWhatsApp(msg)) + '" target="_blank" rel="noopener noreferrer" id="abrirWa">' + WA + " Abrir WhatsApp</a>" +
        '<button type="button" class="cta-link" style="display:block;margin:12px auto 0" id="ahoraNo">Ahora no</button>';
      h.panel.querySelector("#ahoraNo").addEventListener("click", function () { h.cerrar(); pintar(); });
      h.panel.querySelector("#abrirWa").addEventListener("click", function () { setTimeout(function () { h.cerrar(); pintar(); }, 500); });
    } catch (err) {
      h.cerrar();
      C.aviso(C.mensajeError(err), "error");
    }
  }

  // Trae el pedido otra vez y repinta SOLO si cambió (estado, historial, fotos, entrega…).
  async function refrescar() {
    var p2 = await C.pedido(codigo);
    if (!p2) return;
    var ent2 = disponible(p2) ? await C.entrega(codigo) : null;
    var rb2 = await C.reembolso(codigo);
    var orig2 = await cargarOriginal();
    if (JSON.stringify(p2) === JSON.stringify(estado.p) && JSON.stringify(ent2) === JSON.stringify(estado.entrega) && JSON.stringify(rb2) === JSON.stringify(estado.rb) && JSON.stringify(orig2) === JSON.stringify(estado.orig)) return;
    estado.rb = rb2; estado.orig = orig2;
    var fotosAntes = JSON.stringify(estado.p.fotos || []);
    if (disponible(p2) && !disponible(estado.p)) {
      var r = await Promise.all([C.direcciones().catch(function () { return []; }), C.tarifas()]);
      estado.dirs = r[0]; estado.tarifas = r[1];
      estado.elegida = estado.dirs.filter(function (d) { return d.predeterminada; })[0] || estado.dirs[0] || null;
    }
    if (JSON.stringify(p2.fotos || []) !== fotosAntes) {
      estado.urls = await C.urlsFotos((p2.fotos || []).map(function (f) { return f.storage_path; })).catch(function () { return []; });
    }
    estado.p = p2; estado.entrega = ent2;
    pintar();
  }

  async function iniciar() {
    var s = await C.exigirSesion();
    if (!s) return;
    C.navInferior("cuenta");
    if (!/^HS\d{6}$/.test(codigo)) { C.salud.registrar("pedido_no_encontrado", { mensaje: codigo || "(sin código)" }); noEncontrado(); return; }
    try {
      var p = await C.pedido(codigo);
      if (!p) { C.salud.registrar("pedido_no_encontrado", { mensaje: codigo }); noEncontrado(); return; }
      C.salud.registrar("vio_pedido", { mensaje: codigo });
      estado.p = p;
      var extra = await Promise.all([
        C.urlsFotos((p.fotos || []).map(function (f) { return f.storage_path; })).catch(function () { return []; }),
        disponible(p) ? C.direcciones().catch(function () { return []; }) : Promise.resolve([]),
        disponible(p) ? C.tarifas() : Promise.resolve([]),
        disponible(p) ? C.entrega(codigo) : Promise.resolve(null),
        C.reembolso(codigo),
        cargarOriginal(),
      ]);
      estado.rb = extra[4]; estado.orig = extra[5];
      estado.urls = extra[0]; estado.dirs = extra[1]; estado.tarifas = extra[2]; estado.entrega = extra[3];
      var pedida = C.param("direccion");
      var previa = estado.entrega && estado.entrega.direccion ? estado.entrega.direccion.id : null;
      estado.elegida = estado.dirs.filter(function (d) { return d.id === pedida; })[0] || estado.dirs.filter(function (d) { return d.id === previa; })[0] ||
        estado.dirs.filter(function (d) { return d.predeterminada; })[0] || estado.dirs[0] || null;
      pintar();
      C.autoActualizar(refrescar);
    } catch (err) {
      main.innerHTML = '<div class="cta-card cta-vacio"><p style="font-weight:600">No pudimos cargar el pedido</p><p class="cta-nota">' + esc(C.mensajeError(err)) + '</p><button class="cta-btn auto linea" style="margin-top:16px" type="button" id="reintentar">Reintentar</button></div>';
      document.getElementById("reintentar").addEventListener("click", function () { location.reload(); });
    }
  }
  iniciar();
})();
