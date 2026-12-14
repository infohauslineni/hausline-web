// Carrito de compras multi-producto con localStorage.
// Cada línea guarda una variante (código + talla + color).

const CARRITO_KEY = "hausline_carrito";
const WHATSAPP_NUMERO = "50578995116";

function leerCarrito(){
  // Ya no hay "envío rápido": los carritos guardados con él pasan al envío único (sin recargo).
  try{ return (JSON.parse(localStorage.getItem(CARRITO_KEY)) || []).map(i => { if(i && i.envio === "rapido") i.envio = "estandar"; return i; }); }
  catch(e){ return []; }
}

function guardarCarrito(items){
  localStorage.setItem(CARRITO_KEY, JSON.stringify(items));
  actualizarContadorCarrito();
  document.dispatchEvent(new CustomEvent("carrito:cambio"));
}

function claveVariante(codigo, talla, color){
  return [codigo, talla || "", color || ""].join("|");
}

// item: { codigo, nombre, marca, categoria, imagen, talla, color, precioUnitario, envio, envioRapido, entregaInmediata }
// envio: "estandar" | "rapido" (tipo de envío que eligió el cliente para el encargo).
function agregarAlCarrito(item, cantidad){
  cantidad = cantidad || 1;
  const items = leerCarrito();
  const nuevoInmediata = !!item.entregaInmediata;
  // No se pueden mezclar productos de ENTREGA INMEDIATA con productos POR ENCARGO en el mismo
  // carrito: el pago es distinto (los de encargo llevan abono del 50% y van al checkout; los
  // inmediatos se pagan al recibir). Si el carrito ya tiene del otro tipo, se bloquea y se le
  // pide al cliente hacer los pedidos por separado. Devuelve {ok:false, motivo} en ese caso.
  if(items.length && items.some(i => !!i.entregaInmediata !== nuevoInmediata)){
    return { ok:false, motivo: nuevoInmediata
      ? "Este producto es de entrega inmediata y su carrito tiene productos por encargo. Termine ese pedido (o vacíe el carrito) y pida los de entrega inmediata por separado."
      : "Este producto es por encargo y su carrito tiene productos de entrega inmediata. Termine ese pedido (o vacíe el carrito) y encargue por separado." };
  }
  const clave = claveVariante(item.codigo, item.talla, item.color);
  const existente = items.find(i => claveVariante(i.codigo, i.talla, i.color) === clave);

  if(existente){
    existente.cantidad += cantidad;
    // Si vuelve a agregar la misma variante con otro tipo de envío, vale el último elegido.
    if(item.envio) existente.envio = item.envio;
  } else {
    items.push({
      codigo: item.codigo,
      nombre: item.nombre,
      marca: item.marca || "",
      categoria: item.categoria || "",
      imagen: item.imagen || "",
      talla: item.talla || "",
      color: item.color || "",
      precioUnitario: Number(item.precioUnitario) || 0,
      envio: item.envio || "estandar",
      envioRapido: !!item.envioRapido,
      entregaInmediata: !!item.entregaInmediata,
      cantidad: cantidad
    });
  }
  guardarCarrito(items);
  // Meta Pixel: agregó un producto al carrito (señal clave para remarketing).
  if(typeof fbq==="function") fbq("track", "AddToCart", { content_ids:[item.codigo], content_type:"product", content_name:item.nombre||"", value:(typeof precioTarjeta === "function" ? precioTarjeta(item.precioUnitario) : (Number(item.precioUnitario)||0))*cantidad, currency:"USD" });
  return { ok:true };
}

function cambiarCantidad(clave, delta){
  const items = leerCarrito();
  const it = items.find(i => claveVariante(i.codigo, i.talla, i.color) === clave);
  if(!it) return;
  it.cantidad += delta;
  if(it.cantidad <= 0){
    guardarCarrito(items.filter(i => i !== it));
  } else {
    guardarCarrito(items);
  }
}

function eliminarDelCarrito(clave){
  guardarCarrito(leerCarrito().filter(i => claveVariante(i.codigo, i.talla, i.color) !== clave));
}

function vaciarCarrito(){
  guardarCarrito([]);
}

// Pone los precios de HOY a lo que ya estaba en el carrito (lo llama catalogo-remoto.js).
function actualizarPreciosCarrito(){
  if(typeof buscarProducto !== "function" || typeof precioVigente !== "function") return;
  const items = leerCarrito(); let cambio = false;
  items.forEach(i => {
    const p = buscarProducto(i.codigo), v = p ? Number(precioVigente(p, !!i.entregaInmediata)) : 0;
    if(v > 0 && v !== Number(i.precioUnitario)){ i.precioUnitario = v; cambio = true; }
  });
  if(cambio) guardarCarrito(items);
}

// Cargo del envío rápido (solo aplica a pedidos por encargo, una vez por producto).
function recargoEnvioItem(item){
  if(!item || item.entregaInmediata) return 0;
  if(item.envio !== "rapido") return 0;
  return (typeof HAUSLINE_ENVIO !== "undefined" && HAUSLINE_ENVIO.rapido)
    ? HAUSLINE_ENVIO.rapido.recargo : 15;
}

function subtotalItem(item){
  return item.precioUnitario * item.cantidad + recargoEnvioItem(item);
}

// Lo mismo con TARJETA (cada precio con la comisión de Pocket encima; ver precioTarjeta en config.js).
function subtotalItemTarjeta(item){
  const t = (typeof precioTarjeta === "function") ? precioTarjeta : (v => v);
  return t(item.precioUnitario) * item.cantidad + t(recargoEnvioItem(item));
}
function totalCarritoTarjeta(){
  return leerCarrito().reduce((acc, i) => acc + subtotalItemTarjeta(i), 0);
}

function totalCarrito(){
  return leerCarrito().reduce((acc, i) => acc + subtotalItem(i), 0);
}

function contarCarrito(){
  return leerCarrito().reduce((acc, i) => acc + i.cantidad, 0);
}

function actualizarContadorCarrito(){
  const n = contarCarrito();
  document.querySelectorAll("[data-contador-carrito]").forEach(el => {
    el.textContent = n;
    el.classList.toggle("vacio", n === 0);
  });
}

function moneda(n){
  // Usa el formateador central para respetar la moneda elegida (USD o C$).
  return typeof formatearMoneda === "function"
    ? formatearMoneda(n)
    : "$" + Number(n).toLocaleString("en-US");
}

// Construye el mensaje profesional para WhatsApp con todo el pedido.
function mensajeCarritoWhatsApp(){
  const items = leerCarrito();
  if(items.length === 0) return "";

  let msg = "Hola, quiero realizar el siguiente pedido en HAUSLINE:\n\n";

  items.forEach((it, idx) => {
    msg += `${idx + 1}. CÓDIGO: ${it.codigo}\n`;
    msg += `Producto: ${it.nombre}\n`;
    if(it.marca) msg += `Marca: ${it.marca}\n`;
    if(it.talla) msg += `Talla: ${it.talla}\n`;
    if(it.color) msg += `Color: ${it.color}\n`;
    msg += `Cantidad: ${it.cantidad}\n`;
    msg += `Precio unitario: ${precioUSD(it.precioUnitario)}\n`;
    if(!it.entregaInmediata){
      const m = (typeof HAUSLINE_ENVIO !== "undefined") ? HAUSLINE_ENVIO[it.envio || "estandar"] : null;
      if(m){
        const pr = (typeof buscarProducto === "function") ? buscarProducto(it.codigo) : null;
        const dem = (pr && typeof demoraDe === "function") ? demoraDe(pr) : null;
        const prep = (pr && typeof preparacionDe === "function") ? preparacionDe(pr) : null;
        msg += `Entrega estimada: ${(dem || prep) ? diasConDemora(m, dem ? dem.extra : 0, prep) : m.dias}\n`;
        if(dem) msg += `⏳ ${textoAvisoDemora(dem)}\n`;
        const rec = recargoEnvioItem(it);
        if(rec > 0) msg += `Cargo de envío rápido: ${precioUSD(rec)}\n`;
      }
    }
    msg += `Subtotal: ${precioUSD(subtotalItem(it))}\n`;
    if(it.entregaInmediata) msg += `Entrega inmediata: sí\n`;
    msg += `\n`;
  });

  const total = totalCarrito();
  msg += `Total estimado: ${precioUSD(total)} (${precioNIO(total)})\n`;

  // El abono del 50% solo aplica a lo que va por encargo.
  // Los productos de entrega inmediata se pagan al recibir, sin abono.
  const totalEncargo = items
    .filter(i => !i.entregaInmediata)
    .reduce((acc, i) => acc + subtotalItem(i), 0);

  if(totalEncargo > 0){
    const abono = Math.round(totalEncargo * 0.5);
    msg += `Abono para confirmar (50%): ${precioUSD(abono)} (${precioNIO(abono)})\n`;
    if(totalEncargo !== total){
      msg += `(el abono aplica solo a los productos por encargo)\n`;
    }
  }


  msg += totalEncargo > 0
    ? "Quedo atento para confirmar disponibilidad y realizar el abono."
    : "Quedo atento para coordinar la entrega.";

  return msg;
}

function enviarPedidoWhatsApp(){
  const msg = mensajeCarritoWhatsApp();
  if(!msg){
    alert("Su carrito está vacío.");
    return;
  }
  window.open(
    "https://wa.me/" + WHATSAPP_NUMERO + "?text=" + encodeURIComponent(msg),
    "_blank"
  );
}
