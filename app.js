// ============================================================
// HAUSLINE — Lógica de la tienda
// Los datos viven en: productos.js (catálogo) y clientes.js
// El carrito y favoritos viven en: carrito.js y favoritos.js
// ============================================================

const WHATSAPP = "50578995116";

const CATEGORIAS = [
  { id: "Hombre",     etiqueta: "Hombre" },
  { id: "Dama",       etiqueta: "Dama" },
  { id: "Accesorios", etiqueta: "Accesorios" },
  { id: "Decoración", etiqueta: "Decoración" }
];

// Subcategorías internas de cada categoría. Aparecen como filtros arriba
// del listado SOLO cuando hay productos que las usan (las vacías se ocultan
// solas). Para clasificar un producto agrega  subcategoria:"Calzado"  etc.
const SUBCATEGORIAS = {
  "Hombre":     ["Calzado", "Ropa"],
  "Dama":       ["Calzado", "Ropa"],
  "Accesorios": ["Hombre", "Dama"],
  "Decoración": []
};

// Títulos de las colecciones especiales. Se usan en el nav, en el enrutado por
// URL (?coleccion=…) y en el título de cada sección. Antes vivía dentro del
// manejador de clics; se subió aquí para reutilizarlo al leer la URL.
const TITULOS_COLECCION = {
  "tendencia":         "Sneakers en tendencia",
  "populares":         "Más populares",
  "nuevos":            "Nuevo en HAUSLINE",
  "originales":        "100% Originales",
  "ofertas":           "Ofertas",
  "entrega-inmediata": "Entrega inmediata",
  "en-camino": "Llega pronto · Apártelo ya",
  "favoritos":         "Sus favoritos",
  "vistos":            "Vistos recientemente",
  "marcas":            "Marcas"
};

// Subcategoría efectiva de un producto (Hombre/Dama sin marcar son "Calzado").
function subcategoriaDe(producto){
  if(producto.subcategoria) return producto.subcategoria;
  return (producto.categoria === "Hombre" || producto.categoria === "Dama") ? "Calzado" : "";
}

// Compara subcategorías sin importar mayúsculas ni espacios, para que en los
// productos dé igual escribir "Slides", "SLIDES" o "slides ": todas coinciden
// con la etiqueta definida en SUBCATEGORIAS.
function mismaSubcat(a, b){
  return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
}

// Políticas de compra de HAUSLINE (se muestran en el modal del producto).
const POLITICAS = {
  condiciones: [
    "Todos los pedidos son bajo encargo salvo los marcados como entrega inmediata.",
    "Se confirma el pedido con un abono del 50%.",
    "No se permiten cancelaciones una vez confirmado el pedido."
  ],
  entrega: [
    "Envío estándar: 20 a 25 días, sin costo adicional.",
    "Envío rápido: 15 a 20 días por $15 adicionales.",
    "Los días incluyen la preparación (aprox. 4 a 5 días, o lo que indique el producto; es igual en estándar y en rápido); el resto es tránsito, que cuenta desde que el pedido sale en camino. Las fechas son aproximadas: las paqueterías a veces retrasan los envíos.",
    "Los productos de entrega inmediata se entregan sin espera."
  ],
  garantia: [
    "Garantía de 24 horas por defectos de fábrica.",
    "Revise su pedido al momento de recibirlo."
  ]
};

// ---------- Estado ----------
let scrollCatalogo = 0;              // posición del catálogo al abrir un producto, para volver ahí al cerrar
let estadoVista = "inicio";          // "inicio" | "coleccion"
let coleccionActual = null;          // { tipo, valor, titulo }
let paginaActual = 1;
let textoBusqueda = "";
let ordenActual = "recomendados";
let filtroMarca = "";
let filtroPrecio = "";
let filtroSub = "";                  // subcategoría activa ("" = todas)
let filtroTipo = "";                 // modelo/tipo elegido en la barra "Explore" ("" = todos)
const filtrosActivos = new Set();    // "nuevo" | "oferta" | "inmediata" | "rapido"
let contextoBusqueda = null;         // categoría/subcategoría desde donde se inició la búsqueda (null = global)

let productoActual = null;
let modoInmediataActual = false;   // true si se abrió desde "Entrega inmediata"
let modoEnCaminoActual = false;    // true si se abrió desde "En camino · Apártelo ya" (solo las tallas que vienen)
let imagenesActuales = [];
let indiceImagen = 0;
let tallaSeleccionada = "";
let colorSeleccionado = "";
let cantidadSeleccionada = 1;
let envioSeleccionado = "";  // tipo de envío elegido para el encargo (OBLIGATORIO, sin preselección)

// ---------- Utilidades ----------

function $(sel){ return document.querySelector(sel); }
function $$(sel){ return Array.from(document.querySelectorAll(sel)); }

// Miniatura para tarjetas/carrito/favoritos/buscador: imgP/…/1.jpeg → imgM/…/1.webp
// (640px, ~30KB; las genera scripts/gen-miniaturas.mjs). La vista del producto sigue
// con la foto completa. Si la mini no existe, el listener de abajo vuelve a la original.
// Fotos del panel (Supabase Storage, bucket catalogo) → imgM/panel/<ruta>.webp.
const STORAGE_CATALOGO = "https://xgdijumnmaqfirmckugw.supabase.co/storage/v1/object/public/catalogo/";
function miniatura(src){
  const s = String(src || "");
  if(s.startsWith(STORAGE_CATALOGO)){
    const rel = s.slice(STORAGE_CATALOGO.length).split("?")[0];
    return rel && !rel.startsWith("banners/") ? "imgM/panel/" + decodeURIComponent(rel).replace(/\.[^./]+$/, ".webp") : s;
  }
  const r = s.replace(/^\.?\//, "");
  return /^imgP\//.test(r) ? r.replace(/^imgP\//, "imgM/").replace(/\.[^./]+$/, ".webp") : s;
}
function imgMini(src){ const m = miniatura(src); return m !== String(src || "") ? `src="${esc(m)}" data-orig="${esc(src)}"` : `src="${esc(src)}"`; }
// Foto GRANDE de un producto del panel: copia en GitHub (imgG/panel/<ruta>.webp, 1400px) que
// genera scripts/gen-miniaturas.mjs. Antes cada vista bajaba las fotos de Supabase (≈2 MB por
// producto) y agotaba el egress del plan gratis. Si la copia aún no existe, cae a la original.
function grande(src){
  const s = String(src || "");
  if(!s.startsWith(STORAGE_CATALOGO)) return s;
  const rel = s.slice(STORAGE_CATALOGO.length).split("?")[0];
  return rel ? "imgG/panel/" + decodeURIComponent(rel).replace(/\.[^./]+$/, ".webp") : s;
}
// Fotos que no cargan: 1) mini inexistente → foto original; 2) la original también
// falla → la tarjeta muestra el recuadro "sin imagen". (Reemplaza el onerror inline,
// que la CSP del sitio bloquea.)
document.addEventListener("error", function(e){
  const img = e.target;
  if(!img || img.tagName !== "IMG") return;
  // stopPropagation: que los respaldos propios del <img> (ej. logo en los mosaicos de marca)
  // solo actúen si la ORIGINAL también falla, no por la mini.
  if(img.dataset && img.dataset.orig){ const o = img.dataset.orig; delete img.dataset.orig; e.stopPropagation(); img.src = o; return; }
  const caja = img.closest && img.closest(".card-img");
  if(caja) caja.classList.add("sin-imagen");
}, true);

function esc(texto){
  return String(texto == null ? "" : texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Precio con tarjeta (Pocket) y la línea "con transferencia" que va debajo. Los precios del
// catálogo son el precio con TRANSFERENCIA; el que se muestra en grande es con tarjeta.
function conTarjeta(v){ return typeof precioTarjeta === "function" ? precioTarjeta(v) : Number(v) || 0; }
// Aviso general del descuento por transferencia (sin precio): va en la página del producto y en
// el carrito. En las tarjetas de producto no va nada (solo el precio).
function avisoTransferencia(){
  if(typeof HAUSLINE_TARJETA === "undefined" || !HAUSLINE_TARJETA.activo) return "";
  return `<span class="precio-transfer">Pagando con transferencia: ${HAUSLINE_TARJETA.comision} % de descuento</span>`;
}

function formatoPrecio(valor){
  // Usa el formateador central (respeta la moneda elegida: USD o C$).
  return typeof formatearMoneda === "function"
    ? formatearMoneda(valor)
    : "$" + Number(valor || 0).toLocaleString("en-US");
}

function productosPorPagina(){
  const w = window.innerWidth;
  if(w < 640) return 6;
  if(w < 900) return 12;
  if(w < 1200) return 20;
  return 24;
}

let avisoTimer = null;
function mostrarAviso(texto){
  const aviso = $("#aviso");
  $("#avisoTexto").textContent = texto;
  aviso.classList.add("activo");
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => aviso.classList.remove("activo"), 2400);
}

function animarContador(selector){
  $$(selector).forEach(el => {
    el.classList.remove("pulso");
    void el.offsetWidth;
    el.classList.add("pulso");
  });
}

// ============================================================
// TARJETA DE PRODUCTO
// ============================================================

// modoInmediata = la tarjeta se está mostrando dentro de "Entrega inmediata".
// En ese contexto muestra el precio y las tallas que hay físicamente.
// En la tarjeta la marca ya va arriba: si el nombre empieza con ella no se repite
// ("Christian Louboutin Flats" -> "Flats"). La ficha del producto muestra el nombre completo.
function nombreSinMarca(producto){
  const n = String(nombreProducto(producto) || ""), m = String(marcaProducto(producto) || "");
  if(m && n.toLowerCase().startsWith(m.toLowerCase() + " ")){ const r = n.slice(m.length).trim(); if(r.length >= 3) return r; }
  // Si el nombre es igual a la marca ("Christian Louboutin" / "Christian Louboutin") se
  // muestra el modelo o el tipo de producto, para no repetir lo mismo dos veces.
  if(m && n.trim().toLowerCase() === m.trim().toLowerCase()){
    if(producto.modelo && !/^(otros?|varios)$/i.test(String(producto.modelo).trim())) return String(producto.modelo).trim();
    if(producto.tipoPrenda) return String(producto.tipoPrenda);
    const sub = subcategoriaDe(producto);
    return sub === "Calzado" ? "Sneaker" : (sub || "");
  }
  return n;
}

// Las tallas de "Llega pronto" y "Entrega inmediata" vienen UNA POR PAR (2 pares de la 40 =
// "40, 40"): el dato se usa para contar cuántos quedan, pero al cliente se le muestra cada talla una vez.
function tallasUnicas(lista){ return [...new Set((lista || []).map(t => String(t).trim()).filter(Boolean))]; }
// Resumen corto para la tarjeta: "39 a 43" si son seguidas, o "39 · 41 · 43" (+N si son muchas).
function resumenTallas(lista){
  const u = tallasUnicas(lista);
  const nums = u.map(Number);
  if(u.length >= 3 && nums.every(n => Number.isFinite(n))){
    const o = [...nums].sort((a, b) => a - b);
    if(o.every((n, i) => i === 0 || n - o[i - 1] <= 1)) return `${o[0]} a ${o[o.length - 1]}`;
  }
  // Todas las tallas, completas (antes se cortaba en 4 + "+N" y el cliente no veía las demás).
  return u.join(" · ");
}

function crearCard(producto, modoInmediata){
  const enCaminoModo = modoInmediata === "encamino" && producto.enCamino;
  const inmediata = !enCaminoModo && !!modoInmediata && producto.entregaInmediata;
  const oferta = ofertaVigente(producto);
  const precio = precioVigente(producto, inmediata);
  const desc = porcentajeDescuento(producto);
  const fav = typeof esFavorito === "function" && esFavorito(producto.codigo);

  let etiquetas = "";
  if(inmediata) etiquetas += `<span class="etiqueta inmediata">Entrega inmediata</span>`;
  else if(enCaminoModo || (producto.enCamino && !producto.entregaInmediata)) etiquetas += `<span class="etiqueta encamino">Llega pronto</span>`;
  if(oferta) etiquetas += `<span class="etiqueta oferta">-${desc}%</span>`;
  if(esNuevo(producto)) etiquetas += `<span class="etiqueta nuevo">Nuevo</span>`;
  // Etiquetas opcionales que hayas activado en el producto. "100% OG" no va en la columna:
  // sale como cinta roja en diagonal en la esquina de la foto (más limpio).
  const og = producto.og100 === true;
  etiquetasActivas(producto).forEach(e => {
    if(e.propiedad === "og100") return;
    etiquetas += `<span class="etiqueta ${e.color}">${esc(e.texto)}</span>`;
  });

  const cotizar = necesitaCotizar(producto);
  const precioHtml = cotizar
    ? `<span class="precio-consultar">Cotiza el precio</span>`
    : oferta
    ? `<span class="precio-actual">${formatoPrecio(conTarjeta(precio))}</span>
       <span class="precio-antes">${formatoPrecio(conTarjeta(precioBase(producto, inmediata)))}</span>`
    : `<span class="precio-actual">${formatoPrecio(conTarjeta(precio))}</span>`;

  // Solo en el apartado de entrega inmediata se listan las tallas en stock.
  let tallasHtml = "";
  if(enCaminoModo && producto.tallasEnCamino.length){
    tallasHtml = `<div class="card-tallas"><span class="card-talla">${esc(resumenTallas(producto.tallasEnCamino))}</span></div>`;
  } else if(inmediata && producto.tallasEntregaInmediata.length){
    tallasHtml = `<div class="card-tallas"><span class="card-talla">${esc(resumenTallas(producto.tallasEntregaInmediata))}</span></div>`;
  }

  // Por defecto la foto se recorta para que el producto llene la tarjeta.
  // Si el producto trae imagenFit:"contain" se muestra completa.
  const claseAjuste = producto.imagenFit === "contain" ? "ajuste-contain" : "";
  // Ajustes de encuadre por producto (opcionales, ver productos.js):
  //   escalaImagen:1.15        -> acerca un poco más el producto
  //   posicionImagen:"center 80%" -> baja el recorte (útil si el producto
  //                                  está en la parte baja de la foto)
  // Las fotos de catálogo de Golden Goose (GGDB) traen el tenis en la parte
  // baja con espacio en blanco arriba; bajamos el recorte para que el zapato
  // quede centrado en la tarjeta. Se puede sobrescribir con posicionImagen.
  let posicionImg = producto.posicionImagen;
  if(!posicionImg && /GGDB/i.test(producto.nombre || "")) posicionImg = "center 68%";
  const partesEstilo = [];
  if(producto.escalaImagen) partesEstilo.push(`transform:scale(${Number(producto.escalaImagen)})`);
  if(posicionImg) partesEstilo.push(`object-position:${String(posicionImg).replace(/"/g,"")}`);
  const estiloEscala = partesEstilo.length ? ` style="${partesEstilo.join(";")}"` : "";

  return `
    <article class="card" data-codigo="${esc(producto.codigo)}" ${inmediata ? 'data-modo="inmediata"' : enCaminoModo ? 'data-modo="encamino"' : ""}>
      <div class="card-img${og ? " con-og" : ""}">
        <img class="${claseAjuste}" ${imgMini(producto.imagen)} alt="${esc(nombreProducto(producto))}" loading="lazy" decoding="async"${estiloEscala}>
        <div class="etiquetas"><div class="card-rating" data-rating="${esc(producto.codigo)}"></div>${etiquetas}</div>
        <span class="foto-marca" aria-hidden="true">HAUSLINE</span>
        ${og ? `<span class="cinta-og">100% OG</span>` : ""}
        <button class="btn-fav ${fav ? "activo" : ""}" type="button"
                data-fav="${esc(producto.codigo)}"
                aria-label="${fav ? "Quitar de favoritos" : "Guardar en favoritos"}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>
        </button>
      </div>
      <div class="card-info">
        <div class="card-marca">${esc(marcaProducto(producto))}</div>
        <h3 class="card-nombre">${esc(nombreSinMarca(producto))}</h3>
        <div class="card-meta">
          <div class="card-precio">${precioHtml}</div>
        </div>
        <span class="card-codigo">${esc(producto.codigo)}</span>
        ${tallasHtml}
        <div class="card-acciones">
          ${cotizar
            ? `<button class="card-btn card-btn-cotizar" type="button" data-cotizar="${esc(producto.codigo)}" aria-label="Cotizar por WhatsApp">Cotizar por WhatsApp</button>`
            : `<button class="card-btn card-btn-order" type="button" data-encargar="${esc(producto.codigo)}" aria-label="Encargar por WhatsApp">Encargar</button>
          <button class="card-btn card-btn-cart" type="button" data-agregar="${esc(producto.codigo)}" aria-label="Añadir al carrito">Añadir</button>`}
        </div>
      </div>
    </article>
  `;
}

function pintarFila(idSelector, lista, modoInmediata){
  const cont = $(idSelector);
  if(!cont) return;
  cont.innerHTML = lista.map(p => crearCard(p, modoInmediata)).join("");
}

// Construye la línea de carrito a partir de un producto (sin talla; se elige luego).
function itemCarritoDesde(producto){
  return {
    codigo: producto.codigo,
    nombre: nombreProducto(producto),
    marca: marcaProducto(producto),
    categoria: producto.categoria || "",
    imagen: producto.imagen || "",
    precioUnitario: precioVigente(producto, false),
    envio: "estandar",
    envioRapido: false,
    entregaInmediata: !!producto.entregaInmediata
  };
}

// Abre WhatsApp con el pedido de un solo producto (botón "Encargar" de la tarjeta).
function encargarProductoWhatsApp(producto){
  const precio = precioVigente(producto, false);
  const fmt = typeof precioUSD === "function" ? precioUSD(precio) : formatoPrecio(precio);
  let msg = "Hola, quiero encargar este producto de HAUSLINE:\n\n";
  msg += `CÓDIGO: ${producto.codigo}\n`;
  msg += `Producto: ${nombreProducto(producto)}\n`;
  const marca = marcaProducto(producto);
  if(marca) msg += `Marca: ${marca}\n`;
  msg += `Precio: ${fmt}\n\n`;
  msg += "¿Me confirmas disponibilidad, por favor?";
  const numero = typeof WHATSAPP_NUMERO !== "undefined" ? WHATSAPP_NUMERO : "50578995116";
  window.open("https://wa.me/" + numero + "?text=" + encodeURIComponent(msg), "_blank");
}

// Abre WhatsApp pidiendo el precio de un producto "a consultar" (botón "Cotizar").
function cotizarProductoWhatsApp(producto){
  let msg = "Hola HAUSLINE 👋, me interesa este producto y quisiera saber el precio:\n\n";
  msg += `CÓDIGO: ${producto.codigo}\n`;
  msg += `Producto: ${nombreProducto(producto)}\n`;
  const marca = marcaProducto(producto);
  if(marca && marca !== "HAUSLINE") msg += `Marca: ${marca}\n`;
  msg += `\n¿Me pasas el precio y la disponibilidad, por favor?`;
  const numero = typeof WHATSAPP_NUMERO !== "undefined" ? WHATSAPP_NUMERO : "50578995116";
  window.open("https://wa.me/" + numero + "?text=" + encodeURIComponent(msg), "_blank");
}

// ============================================================
// SELECCIONES DE PRODUCTOS PARA CADA SECCIÓN
// Nada de datos inventados: si no marcas "destacado", se usa
// simplemente el orden del catálogo.
// ============================================================

// Reparte los productos entre las secciones sin repetir ninguno.
// Cada sección toma de lo que quedó libre, así un mismo modelo nunca
// aparece dos veces en la página de inicio.
let usadosEnInicio = new Set();

function tomar(lista, limite){
  const salida = [];
  for(const p of lista){
    if(salida.length >= limite) break;
    if(usadosEnInicio.has(p.codigo)) continue;
    usadosEnInicio.add(p.codigo);
    salida.push(p);
  }
  return salida;
}

// Índice de día (UTC): cambia cada 24 h. Sirve para ROTAR los destacados de
// la portada, así no salen siempre los mismos productos (antes se mostraban
// fijos los primeros de cada categoría, p. ej. 12 Louboutin seguidos).
function diaRotacion(){
  return Math.floor(Date.now() / 86400000);
}

// Rota la lista un desplazamiento que cambia cada día. `paso` separa cada
// sección para que no arranquen todas en el mismo punto.
function rotarDiario(lista, paso){
  if(lista.length <= 1) return lista.slice();
  const off = (((diaRotacion() * 7 + (paso || 0)) % lista.length) + lista.length) % lista.length;
  return lista.slice(off).concat(lista.slice(0, off));
}

// Reparte las marcas (round-robin) para que no salgan muchos productos
// seguidos de la misma marca. Conserva el orden interno de cada marca.
function diversificarMarcas(lista){
  const grupos = new Map();
  for(const p of lista){
    const clave = p.marca || p.nombre || "";
    if(!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(p);
  }
  const colas = [...grupos.values()];
  const salida = [];
  let quedan = true;
  while(quedan){
    quedan = false;
    for(const cola of colas){
      if(cola.length){ salida.push(cola.shift()); quedan = true; }
    }
  }
  return salida;
}

// Destacados de una sección: usa los marcados con destacado:true si existen;
// si no, toma toda la categoría, la diversifica por marca y la rota cada día.
function seleccionDestacados(lista, limite, paso){
  const marcados = lista.filter(p => p.destacado);
  if(marcados.length) return tomar(marcados, limite);
  return tomar(rotarDiario(diversificarMarcas(lista), paso), limite);
}

// Clave de "tipo" de un producto: el modelo si lo tiene (Super-Star, Flats, Stilettos…);
// si no, el tipo de prenda o la subcategoría. Sirve para mezclar resultados con variedad.
function tipoProducto(p){
  if(p.modelo && !/^(otros?|varios|otro modelo)$/i.test(String(p.modelo).trim())) return String(p.modelo).trim();
  if(p.tipoPrenda) return String(p.tipoPrenda).trim();
  return subcategoriaDe(p) || "Otros";
}

// Orden "Recomendados" con VARIEDAD: primero lo que está en Entrega inmediata, y luego se
// reparten marca + modelo por turnos (así una búsqueda de "louboutin" no muestra 40
// sneakers seguidos: va alternando sneakers, stilettos, flats…) y se intercalan ofertas.
// Es determinístico (no cambia al pasar de página).
function mezclarVariedad(lista){
  if(lista.length < 3) return lista.slice();
  const inmediata = lista.filter(p => p.entregaInmediata);
  const resto = lista.filter(p => !p.entregaInmediata);
  const grupos = new Map();
  for(const p of resto){
    const k = normMarca(p.marca || "") + "|" + String(tipoProducto(p)).toLowerCase();
    if(!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(p);
  }
  // Dentro de cada grupo: las ofertas primero.
  const colas = [...grupos.values()].map(g => g.filter(ofertaVigente).concat(g.filter(p => !ofertaVigente(p))));
  // Los grupos grandes arrancan primero, pero todos tienen turno.
  colas.sort((a, b) => b.length - a.length);
  const salida = inmediata.slice();
  let quedan = true;
  while(quedan){
    quedan = false;
    for(const c of colas){ if(c.length){ salida.push(c.shift()); quedan = true; } }
  }
  return salida;
}

// "Nuevo en HAUSLINE": los productos marcados con destacadoNuevo:true.
// Para que un producto salga aquí (y lleve la etiqueta "Nuevo"), ponle
// destacadoNuevo:true en productos.js. Rota entre los más nuevos cada día.
function productosNuevos(limite){
  return tomar(rotarDiario(ordenarNuevos(productos.filter(esNuevo)), 4), limite || 12);
}

function productosTendencia(limite){
  return seleccionDestacados(productos.filter(p => p.categoria === "Hombre" && subcategoriaDe(p) === "Calzado"), limite || 12, 0);
}

function productosPopulares(limite){
  // Muestra equilibrada de todas las categorías, sin repetir lo ya mostrado.
  const mezcla = [];
  const porCategoria = CATEGORIAS.map(c => productos.filter(p => p.categoria === c.id));
  const maxLen = Math.max(0, ...porCategoria.map(g => g.length));
  for(let i = 0; i < maxLen; i++){
    porCategoria.forEach(grupo => { if(grupo[i]) mezcla.push(grupo[i]); });
  }
  return tomar(rotarDiario(mezcla, 3), limite || 12);
}

function productosOferta(){
  return productos.filter(ofertaVigente);
}

function productosInmediata(){
  return productos.filter(p => p.entregaInmediata);
}

function productosEnCamino(){
  return productos.filter(p => p.enCamino);
}

function productosVistos(){
  return leerVistos().map(buscarProducto).filter(Boolean);
}

function productosFavoritos(){
  return leerFavoritos().map(buscarProducto).filter(Boolean);
}

// ============================================================
// BANDA DE MENSAJES
// ============================================================

function renderBanda(){
  const track = $("#bandaTrack");
  if(!track || typeof mensajesBanda === "undefined") return;
  const items = mensajesBanda.map(m => `<span class="banda-item">${esc(m)}</span>`).join("");
  // Se duplica para que el desplazamiento sea continuo y sin salto.
  track.innerHTML = items + items;
}

// ============================================================
// BANNERS
// ============================================================

let bannerIndice = 0;
let bannerTimer = null;

function renderBanners(){
  const track = $("#bannersTrack");
  const puntos = $("#bannerPuntos");
  if(!track || typeof banners === "undefined") return;

  const activos = banners.filter(b => b.activo);
  if(!activos.length){ $("#banners").hidden = true; return; }

  track.innerHTML = activos.map((b, i) => {
    // La primera foto carga con prioridad (evita que el banner aparezca vacio);
    // las demas cargan al vuelo. decoding async = no bloquea el render.
    const carga = i === 0 ? 'fetchpriority="high"' : 'loading="lazy"';
    const img = b.imagen
      ? `<img class="banner-img" src="${esc(b.imagen)}" alt="${esc(b.titulo || "")}" ${carga} decoding="async">`
      : "";
    // La foto se muestra completa (estilo campaña). Toda la tarjeta es clicable.
    return `
      <div class="banner" role="button" tabindex="0"
           data-banner-codigo="${esc(b.codigoProducto || "")}"
           data-banner-enlace="${esc(b.enlace || "")}"
           aria-label="${esc(b.titulo || "Ver")}">
        <div class="banner-marco">${img}</div>
      </div>`;
  }).join("");

  puntos.innerHTML = activos.map((_, i) =>
    `<button class="banner-punto ${i === 0 ? "activo" : ""}" type="button"
             data-banner-punto="${i}" aria-label="Banner ${i + 1}"></button>`
  ).join("");

  bannerIndice = 0;
  ajustarBanners();
  iniciarBannerAuto(activos.length);
}

// Ajusta el ancho de cada tarjeta segun el viewport (deja asomar las vecinas)
// y vuelve a centrar la activa.
function ajustarBanners(){
  const vp = $("#bannersViewport");
  const track = $("#bannersTrack");
  if(!vp || !track || !track.children.length) return;
  // La tarjeta ocupa el 80% del viewport; el 20% restante deja asomar las vecinas.
  const w = Math.round(vp.clientWidth * 0.8);
  Array.from(track.children).forEach(s => { s.style.width = w + "px"; });
  moverBanner(bannerIndice);
}
window.addEventListener("resize", ajustarBanners);

function moverBanner(indice){
  const track = $("#bannersTrack");
  const vp = $("#bannersViewport");
  if(!track || !vp) return;
  const total = track.children.length;
  if(!total) return;
  bannerIndice = (indice + total) % total;
  // Peek carousel: centra la tarjeta activa y deja asomar las vecinas.
  const slide = track.children[bannerIndice];
  const offset = slide.offsetLeft - (vp.clientWidth - slide.offsetWidth) / 2;
  track.style.transform = `translateX(${-offset}px)`;
  Array.from(track.children).forEach((s, i) =>
    s.classList.toggle("activo", i === bannerIndice)
  );
  // Fondo a pantalla completa con la foto activa difuminada.
  const fondo = $("#bannersFondo");
  const imgActiva = slide.querySelector(".banner-img");
  if(fondo && imgActiva){
    fondo.style.backgroundImage = `url("${imgActiva.currentSrc || imgActiva.src}")`;
  }
  $$("[data-banner-punto]").forEach((p, i) =>
    p.classList.toggle("activo", i === bannerIndice)
  );
}

function iniciarBannerAuto(total){
  clearInterval(bannerTimer);
  if(typeof total !== "number"){
    const track = $("#bannersTrack");
    total = track ? track.children.length : 0;
  }
  if(total <= 1) return;
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  bannerTimer = setInterval(() => moverBanner(bannerIndice + 1), 4000);
}

// Cambia de banner por interacción manual (punto o swipe) y reinicia el autoplay.
function moverBannerManual(indice){
  moverBanner(indice);
  iniciarBannerAuto();
}

// Deslizamiento táctil de los banners
(function habilitarSwipeBanners(){
  const cont = $("#banners");
  if(!cont) return;
  let x0 = null;
  cont.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive:true });
  cont.addEventListener("touchend", e => {
    if(x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if(Math.abs(dx) > 45) moverBannerManual(bannerIndice + (dx < 0 ? 1 : -1));
    x0 = null;
  }, { passive:true });
})();

// ============================================================
// CHIPS Y CATEGORÍAS VISUALES
// ============================================================

function renderChips(){
  const cont = $("#chipsCategorias");
  if(!cont) return;
  // El acceso a "Ofertas" solo aparece si hay alguna promoción vigente.
  const hayOfertas = productosOferta().length > 0;
  const hayInmediata = productosInmediata().length > 0;
  // Orden pensado para el cliente: Hombre/Dama primero, luego lo que más vende (Ofertas y
  // Entrega inmediata) y al final el resto de categorías.
  const chipCat = id => { const c = CATEGORIAS.find(x => x.id === id); return c ? `<button class="chip" type="button" data-categoria="${esc(c.id)}">${esc(c.etiqueta)}</button>` : ""; };
  cont.innerHTML = `
    <button class="chip activo" type="button" data-ir-inicio>Inicio</button>
    ${chipCat("Hombre")}${chipCat("Dama")}
    ${hayOfertas ? `<button class="chip chip-oferta" type="button" data-coleccion="ofertas">Ofertas</button>` : ""}
    ${hayInmediata ? `<button class="chip chip-inm" type="button" data-coleccion="entrega-inmediata">Entrega inmediata</button>` : ""}
    ${CATEGORIAS.filter(c => c.id !== "Hombre" && c.id !== "Dama").map(c => chipCat(c.id)).join("")}
    <button class="chip" type="button" data-coleccion="marcas">Marcas</button>
  `;
}

// Oculta todos los enlaces a "Ofertas" (menú, footer, barra superior)
// cuando no hay ninguna promoción activa.
function actualizarAccesosOfertas(){
  const hayOfertas = productosOferta().length > 0;
  $$('[data-coleccion="ofertas"]').forEach(el => {
    el.hidden = !hayOfertas;
    el.style.display = hayOfertas ? "" : "none";
  });
}

// Una página que quedó ABIERTA (p. ej. en el teléfono desde ayer) no se enteraba de que una
// oferta venció: seguía mostrando el precio rebajado. Cada minuto, y al volver a la pestaña,
// se revisa qué productos están en oferta; si cambió (venció o empezó una), se repinta todo.
(function vigilarOfertas(){
  let firma = null;
  function revisar(){
    try{
      const ahora = productosOferta().map(p => p.codigo + ":" + precioVigente(p, false)).join("|");
      if(firma === null || ahora === firma){ firma = ahora; return; }
      firma = ahora;
      if(typeof renderInicio === "function") renderInicio();
      actualizarAccesosOfertas();
      if(typeof coleccionActual !== "undefined" && coleccionActual && typeof abrirColeccion === "function"){
        abrirColeccion(coleccionActual.tipo, coleccionActual.valor, coleccionActual.titulo, true);
      }
      if(document.body.classList.contains("en-producto") && typeof repintarPrecios === "function") repintarPrecios();
    }catch(e){}
  }
  setTimeout(revisar, 8000);
  setInterval(revisar, 60000);
  document.addEventListener("visibilitychange", () => { if(!document.hidden) revisar(); });
})();

function renderCategoriasVisuales(){
  const cont = $("#filaCategorias");
  if(!cont) return;
  cont.innerHTML = CATEGORIAS.map(c => {
    const p = productos.find(x => x.categoria === c.id);
    const img = p ? p.imagen : "";
    return `
      <button class="card-categoria" type="button" data-categoria="${esc(c.id)}">
        ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}
        <span>${esc(c.etiqueta)}</span>
      </button>`;
  }).join("");
}

// ============================================================
// MARCAS
// ============================================================

function renderMarcas(limite){
  const cont = $("#filaMarcas");
  if(!cont) return;
  const lista = limite ? marcasCatalogo.slice(0, limite) : marcasCatalogo;
  cont.innerHTML = lista.map(m => {
    // Si la marca tiene su tarjeta en imgP/marcas/ se usa completa.
    // Si no, se arma con una foto de producto atenuada y el nombre encima.
    // El onerror cubre el caso de que el archivo no exista todavía.
    const imagenMarca = m.tarjeta || m.logo;
    const contenido = imagenMarca
      ? `<img class="marca-imagen ${m.tarjeta ? "marca-imagen-destacada" : ""}" src="${esc(imagenMarca)}" alt="${esc(m.nombre)}" loading="lazy"
              onerror="this.classList.remove('marca-imagen'); this.classList.add('marca-portada'); this.src='${esc(m.portada)}'; this.insertAdjacentHTML('afterend','<span class=&quot;marca-texto&quot;>'+this.alt+'</span>');">`
      : `${m.portada ? `<img class="marca-portada" src="${esc(m.portada)}" alt="" loading="lazy">` : ""}
         <span class="marca-texto">${esc(m.nombre)}</span>`;
    return `
      <button class="card-marca-tarjeta" type="button" data-marca="${esc(m.nombre)}" aria-label="Ver productos de ${esc(m.nombre)}">
        ${contenido}
      </button>`;
  }).join("");
}

// ============================================================
// COMPRAR POR MODELO
// ============================================================
// Agrupa el calzado publicado por marca + modelo (campo "modelo" que trae el panel). Los
// productos viejos sin ese campo entran si su nombre menciona el modelo (ej. "Super-Star").
// Solo salen modelos con 2 o más productos; "Otros" no cuenta como modelo.
const MIN_POR_MODELO = 2;
const MAX_MODELOS_INICIO = 12;
function normTxt(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,""); }
function modeloValido(m){ return !!m && !/^(otros?|varios|otro modelo)$/i.test(String(m).trim()); }
function calzadoPublico(){ return productos.filter(p => !p.ventaLibre && subcategoriaDe(p) === "Calzado"); }

function modelosCatalogo(){
  const base = calzadoPublico();
  const grupos = new Map();
  base.forEach(p => {
    if(!modeloValido(p.modelo)) return;
    const clave = normMarca(p.marca) + "|" + normTxt(p.modelo);
    if(!grupos.has(clave)) grupos.set(clave, { marca:p.marca, modelo:String(p.modelo).trim(), items:[] });
    grupos.get(clave).items.push(p);
  });
  base.forEach(p => {
    if(p.modelo) return;
    const g = grupoPorNombre(p, grupos);
    if(g) g.items.push(p);
  });
  return [...grupos.values()].filter(g => g.items.length >= MIN_POR_MODELO).sort((a, b) => b.items.length - a.items.length);
}
// Producto viejo sin modelo: busca un modelo de su misma marca que aparezca en el nombre.
function grupoPorNombre(p, grupos){
  const nombre = normTxt((p.nombreReal || "") + " " + (p.nombre || ""));
  for(const g of grupos.values()){
    const m = normTxt(g.modelo);
    if(m.length >= 5 && normMarca(g.marca) === normMarca(p.marca) && nombre.includes(m)) return g;
  }
  return null;
}
function productosDeModelo(valor){
  const [marca, modelo] = String(valor || "").split("|");
  const g = modelosCatalogo().find(x => normMarca(x.marca) === normMarca(marca) && normTxt(x.modelo) === normTxt(modelo));
  return g ? g.items : [];
}
function tituloModelo(valor){ const [marca, modelo] = String(valor || "").split("|"); return modelo ? `${modelo} · ${marca}` : "Catálogo"; }

function renderModelos(){
  const sec = $("#comprarModelo"), cont = $("#filaModelos");
  if(!sec || !cont) return;
  const lista = modelosCatalogo().slice(0, MAX_MODELOS_INICIO);
  sec.hidden = !lista.length;
  cont.innerHTML = lista.map(g => {
    // Portada: el primer producto con modelo del panel (sus fotos vienen de perfil).
    const p = g.items.find(x => x.modelo) || g.items[0];
    const img = p.imagen || "";
    const n = g.items.length;
    return `
      <button class="hl-modelo" type="button" data-modelo="${esc(g.marca + "|" + g.modelo)}">
        <span class="hl-modelo-foto">${img ? `<img ${imgMini(img)} alt="${esc(g.modelo)}" loading="lazy">` : ""}</span>
        <span class="hl-modelo-txt">
          <span class="hl-modelo-marca">${esc(g.marca)}</span>
          <strong class="hl-modelo-nombre">${esc(g.modelo)}</strong>
          <span class="hl-modelo-cant">${n} ${n === 1 ? "estilo" : "estilos"}</span>
        </span>
      </button>`;
  }).join("");
  cont.querySelectorAll(".hl-modelo-foto img").forEach(img => {
    img.addEventListener("error", function(){
      const o = this.getAttribute("data-orig");
      if(o && this.src.indexOf(o) < 0){ this.removeAttribute("data-orig"); this.src = o; } else { this.style.display = "none"; }
    });
  });
}

// Tira de marcas del hero (arriba, bajo el título). Antes eran 12 marcas fijas
// en el HTML; ahora se arma con TODAS las marcas del catálogo (marcasCatalogo),
// así aparecen todas y se mantienen al día solas. El HTML deja 12 como respaldo
// por si el JS no corre.
function renderHeroMarcas(){
  const cont = $("#heroMarcas");
  if(!cont || typeof marcasCatalogo === "undefined" || !marcasCatalogo.length) return;
  cont.innerHTML = marcasCatalogo.map(m => {
    const img = m.portada || m.logo || m.tarjeta || "";
    // data-fb = logo de respaldo si la foto del producto falla (ej. Louis Vuitton con imagen rota).
    const fb = (m.logo && m.logo !== img) ? esc(m.logo) : "";
    return `
      <button class="hl-marca" type="button" data-marca="${esc(m.nombre)}">
        <span class="hl-marca-foto">${img ? `<img ${imgMini(img)} alt="${esc(m.nombre)}" loading="lazy"${fb ? ` data-fb="${fb}"` : ""}>` : ""}</span>
        <span class="hl-marca-nombre">${esc(m.nombre)}</span>
      </button>`;
  }).join("");
  // Fallback de imagen por JS (NO inline: la CSP bloquea onerror="..."). Si la foto falla,
  // cae al logo; si el logo también falla, se oculta el <img> (queda el tile con el nombre,
  // nunca el ícono de imagen rota).
  cont.querySelectorAll(".hl-marca-foto img").forEach(img => {
    img.addEventListener("error", function(){
      const fb = this.getAttribute("data-fb");
      if(fb){ this.removeAttribute("data-fb"); this.src = fb; }
      else { this.style.display = "none"; }
    });
  });
}

// ============================================================
// EDITORIAL
// ============================================================

// Carrusel infinito de marcas (solo imágenes, sin enlaces ni clics).
// Usa las mismas imágenes de imgP/marcas/. Se duplica para que el
// desplazamiento sea continuo y sin saltos.
function renderMarcasMarquee(){
  const cont = $("#marcasMarquee");
  if(!cont) return;
  const conLogo = marcasCatalogo.filter(m => m.logo);
  if(!conLogo.length){ cont.style.display = "none"; return; }

  const tiles = conLogo.map(m =>
    `<div class="marca-tile"><img src="${esc(m.logo)}" alt="${esc(m.nombre)}" loading="lazy"></div>`
  ).join("");

  cont.innerHTML = `<div class="marcas-marquee-track">${tiles}${tiles}</div>`;
}

// Banner grande con varias fotos de un mismo estilo + botón a la marca.
function renderLookbook(){
  const cont = $("#lookbook");
  if(!cont || typeof lookbook === "undefined") return;

  if(!lookbook.activo || !lookbook.imagenes || !lookbook.imagenes.length){
    cont.innerHTML = "";
    return;
  }

  const fotos = lookbook.imagenes.map((src, i) => `
    <div class="lookbook-foto">
      <img src="${esc(src)}" alt="${esc(lookbook.titulo)} ${i + 1}" loading="lazy"
           onerror="this.closest('.lookbook-foto').style.display='none'">
    </div>`).join("");

  cont.innerHTML = `
    <div class="lookbook">
      <div class="lookbook-info">
        <h2>${esc(lookbook.titulo)}</h2>
        <p>${esc(lookbook.subtitulo)}</p>
        <button class="btn-verde" type="button" data-marca="${esc(lookbook.marca)}">
          ${esc(lookbook.textoBoton)}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </div>
      <div class="lookbook-fotos">${fotos}</div>
    </div>`;
}

function renderEditorial(){
  const cont = $("#filaEditorial");
  if(!cont) return;

  const activos = (typeof editoriales !== "undefined" ? editoriales : [])
    .filter(e => e && e.activo && e.imagen);

  if(!activos.length){
    // Espacio preparado: se explica dónde agregar las fotos.
    cont.innerHTML = `
      <div class="editorial-vacio">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
        Espacio listo para sus fotos publicitarias.
        <code>clientes.js → editoriales</code>
      </div>`;
    return;
  }

  cont.innerHTML = activos.map(e => {
    const producto = e.codigoProducto ? buscarProducto(e.codigoProducto) : null;
    const boton = producto
      ? `<button class="btn-verde" type="button" data-codigo="${esc(producto.codigo)}">${esc(e.textoBoton || "Ver producto")}</button>`
      : "";
    return `
      <div class="card-editorial">
        <img src="${esc(e.imagen)}" alt="${esc(e.titulo || "")}" loading="lazy">
        <div class="editorial-info">
          <h3>${esc(e.titulo || "")}</h3>
          <p>${esc(e.subtitulo || "")}</p>
          ${boton}
        </div>
      </div>`;
  }).join("");
}

// ============================================================
// CLIENTES
// ============================================================

function renderClientes(){
  const cont = $("#filaClientes");
  if(!cont || typeof clientes === "undefined") return;

  cont.innerHTML = clientes.map(c => {
    const img = `<img ${imgMini(c.imagen)} alt="${esc(c.alt || "Entrega a cliente HAUSLINE")}" loading="lazy">`;
    // Solo se vuelve enlace si realmente hay URL de Instagram.
    if(c.instagramUrl){
      return `
        <a class="cliente" href="${esc(c.instagramUrl)}" target="_blank" rel="noopener noreferrer"
           aria-label="Ver publicación en Instagram">
          ${img}
          <span class="cliente-ig">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/></svg>
          </span>
        </a>`;
    }
    return `<div class="cliente">${img}</div>`;
  }).join("");
}

// ============================================================
// INSTAGRAM
// ============================================================
function renderInstagram(){
  const sec = $("#seccionInstagram");
  const cont = $("#filaInstagram");
  if(!sec || !cont) return;
  const posts = (typeof instagramPosts !== "undefined" ? instagramPosts : []).filter(p => p && p.imagen);
  if(!posts.length){ sec.hidden = true; return; }
  sec.hidden = false;
  cont.innerHTML = posts.map(p => `
    <a class="social-card" href="${esc(p.url || HAUSLINE_INSTAGRAM)}" target="_blank" rel="noopener noreferrer"
       aria-label="Ver publicación en Instagram">
      <img src="${esc(p.imagen)}" alt="Publicación de HAUSLINE en Instagram" loading="lazy">
      <span class="social-ic">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/></svg>
      </span>
    </a>`).join("");
}

// ============================================================
// TIKTOK
// ============================================================
function renderTiktok(){
  const sec = $("#seccionTiktok");
  const cont = $("#filaTiktok");
  if(!sec || !cont) return;
  const vids = (typeof tiktokVideos !== "undefined" ? tiktokVideos : []).filter(v => v && v.portada);
  if(!vids.length){ sec.hidden = true; return; }
  sec.hidden = false;
  cont.innerHTML = vids.map(v => `
    <a class="social-card vertical" href="${esc(v.url || HAUSLINE_TIKTOK)}" target="_blank" rel="noopener noreferrer"
       aria-label="Ver video en TikTok">
      <img src="${esc(v.portada)}" alt="Video de HAUSLINE en TikTok" loading="lazy">
      <span class="social-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/></svg></span>
    </a>`).join("");
}

// ============================================================
// TENDENCIAS (más vistos, contador REAL de Supabase)
// ============================================================
function renderTendencias(){
  const sec = $("#seccionTendencias");
  const cont = $("#filaTendencias");
  if(!sec || !cont) return;

  // Sin Supabase configurado, o sin vistas aún: la sección se oculta.
  const top = (typeof hlTopVistos === "function") ? hlTopVistos(productos, 12) : [];
  // Recién activado hay pocas vistas: con menos de 4 productos la fila se vería vacía.
  if(top.length < 4){ sec.hidden = true; return; }
  sec.hidden = false;
  cont.innerHTML = top.map(crearCard).join("");
}

// ============================================================
// MÁS VENDIDOS ESTA SEMANA (datos reales; estado vacío elegante)
// ============================================================
async function renderMasVendidos(){
  const sec = $("#seccionVendidos");
  const cont = $("#filaVendidos");
  if(!sec || !cont) return;

  const data = (typeof hlMasVendidosSemana === "function") ? await hlMasVendidosSemana() : null;

  // null = Supabase no configurado → ocultar sección por completo.
  if(data === null){ sec.hidden = true; return; }

  const items = data
    .map(r => ({ p: buscarProducto(r.codigo), total: r.total }))
    .filter(x => x.p && !x.p.ventaLibre);

  sec.hidden = false;

  // Configurado pero sin ventas registradas → estado vacío elegante.
  if(!items.length){
    cont.innerHTML = `
      <div class="estado-vacio">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 14l3-3 3 3 5-6"/></svg>
        <p>Aún no hay suficientes datos de ventas.</p>
        <small>Esta sección se llenará sola cuando se registren pedidos.</small>
      </div>`;
    return;
  }
  cont.innerHTML = items.map(x => crearCard(x.p)).join("");
}

// ============================================================
// FECHA ESTIMADA DE ENTREGA (según el tipo de envío elegido, automática)
// ============================================================
function textoEntregaEstimada(metodo){
  metodo = metodo || (typeof HAUSLINE_ENVIO !== "undefined"
    ? HAUSLINE_ENVIO[envioSeleccionado] || HAUSLINE_ENVIO.estandar
    : { etiqueta:"Envío estándar", dias:"20 a 25 días", diasMin:20, diasMax:25 });
  const meses = ["enero","febrero","marzo","abril","mayo","junio",
                 "julio","agosto","septiembre","octubre","noviembre","diciembre"];
  // Producto con demora extendida (proveedor que tarda más) o con preparación propia:
  // corre la entrega según sus días.
  const dem = (typeof demoraDe === "function") ? demoraDe(productoActual) : null;
  const extra = dem ? dem.extra : 0;
  const prep = (typeof preparacionDe === "function") ? preparacionDe(productoActual) : null;
  const r = (typeof rangoEntrega === "function" && metodo.diasMin != null) ? rangoEntrega(metodo, extra, prep) : { min: metodo.diasMin + extra, max: metodo.diasMax + extra };
  const hoy = new Date();
  const desde = new Date(hoy); desde.setDate(desde.getDate() + r.min);
  const hasta = new Date(hoy); hasta.setDate(hasta.getDate() + r.max);
  const fmt = f => `${f.getDate()} de ${meses[f.getMonth()]}`;
  return `Con ${metodo.etiqueta.toLowerCase()} (${(extra || prep) ? diasConDemora(metodo, extra, prep) : metodo.dias}), encargando hoy recibiría aproximadamente entre el <strong>${fmt(desde)}</strong> y el <strong>${fmt(hasta)}</strong>.`;
}

// Días de entrega del método para ESE producto (demora extendida + preparación propia).
function diasProducto(metodo, producto){
  const dem = (typeof demoraDe === "function") ? demoraDe(producto) : null;
  const prep = (typeof preparacionDe === "function") ? preparacionDe(producto) : null;
  return (dem || prep) ? diasConDemora(metodo, dem ? dem.extra : 0, prep) : metodo.dias;
}

// Pinta el selector de tipo de envío (solo para pedidos por encargo con precio).
function renderSelectorEnvio(producto){
  const sel = $("#selectorEnvio");
  if(!sel) return;
  const cont = $("#opcionesEnvio");
  if(modoInmediataActual || modoEnCaminoActual || necesitaCotizar(producto) || typeof HAUSLINE_ENVIO === "undefined"){
    sel.hidden = true;
    if(cont) cont.innerHTML = "";
    return;
  }
  sel.hidden = false;
  if(cont){
    const iconos = {
      estandar: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4" width="14" height="12" rx="1.5"/><path d="M15 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18" cy="18.5" r="2"/></svg>`,
      rapido:   `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 10-13h-8l1-7z"/></svg>`
    };
    // Los que solo se apartan con monto fijo van solo con envío estándar (ya elegido).
    const soloEstandar = soloApartar(producto);
    if(soloEstandar) envioSeleccionado = "estandar";
    cont.innerHTML = (soloEstandar ? ["estandar"] : ["estandar","rapido"]).map(id => {
      const m = HAUSLINE_ENVIO[id];
      if(!m) return "";
      const precio = m.recargo > 0
        ? `<span class="envio-precio recargo">+${formatoPrecio(m.recargo)}</span>`
        : `<span class="envio-precio">Incluido</span>`;
      const badge = m.recargo > 0 ? `<span class="envio-badge">Más rápido</span>` : "";
      return `<button class="opcion opcion-envio ${id === envioSeleccionado ? "activa" : ""}" type="button" data-envio="${esc(id)}" aria-pressed="${id === envioSeleccionado}">
        <span class="envio-icono">${iconos[id] || ""}</span>
        <span class="envio-txt">
          <span class="envio-nombre">${esc(m.etiqueta)}${badge}</span>
          <span class="envio-detalle">${esc(diasProducto(m, producto))}</span>
        </span>
        <span class="envio-derecha">${precio}<span class="envio-radio"></span></span>
      </button>`;
    }).join("");
  }
}

// Pinta el precio grande del modal sumando el recargo del envío elegido
// (envío rápido suma su cargo al total; el estándar no cambia nada).
function pintarPrecioModal(producto, enOferta){
  const el = $("#modalPrecio");
  if(!el) return;
  if(necesitaCotizar(producto)){
    el.innerHTML = `<span class="precio-consultar">Cotiza el precio</span>`;
    return;
  }
  const precio = precioVigente(producto, modoInmediataActual);
  const metodo = (!modoInmediataActual && typeof HAUSLINE_ENVIO !== "undefined")
    ? (HAUSLINE_ENVIO[envioSeleccionado] || HAUSLINE_ENVIO.estandar) : null;
  const recargo = metodo ? (metodo.recargo || 0) : 0;
  const total = precio + recargo;
  // En grande: con tarjeta. Debajo: el precio con transferencia (el del catálogo) y cuánto ahorra.
  el.innerHTML = (enOferta
    ? `<span class="actual">${formatoPrecio(conTarjeta(precio) + conTarjeta(recargo))}</span>
       <span class="antes">${formatoPrecio(conTarjeta(precioBase(producto, modoInmediataActual)) + conTarjeta(recargo))}</span>
       <span class="desc">-${porcentajeDescuento(producto)}%</span>`
    : `<span class="actual">${formatoPrecio(conTarjeta(precio) + conTarjeta(recargo))}</span>`)
    + avisoTransferencia();
}

// Texto del abono en el producto: si tiene "Apartar con $X" (panel) se aparta con ese monto;
// si no, el 50 % de siempre. `base` = precio (+ envío rápido si lo eligió).
function textoAbono(producto, base){
  const fijo = Number(producto && producto.anticipo) || 0;
  if(fijo > 0 && fijo < base) return `Apártelo con: <strong>${formatoPrecio(fijo)}</strong> · el resto (${formatoPrecio(base - fijo)}) lo paga cuando el producto esté en Nicaragua`;
  return `Abono para confirmar: <strong>${formatoPrecio(Math.round(base * 0.5))}</strong> (50%) con transferencia`;
}
function textoApartar(producto){
  const fijo = Number(producto && producto.anticipo) || 0;
  return fijo > 0 ? "con " + formatoPrecio(fijo) : "con el 50%";
}
// Producto que SOLO se aparta con su monto fijo (p. ej. originales): sin pagar todo, sin 50 %,
// sin envío rápido y sin carrito. Entrega inmediata se sigue pagando completo como siempre.
function soloApartar(producto){
  return Number(producto && producto.anticipo) > 0 && !modoInmediataActual && !necesitaCotizar(producto);
}

// Refresca el estimado de entrega y el abono según el envío elegido.
// "En camino": la entrega sale de la COMPRA que viene en camino (RPC en_camino_llegada del panel),
// no del tiempo de un encargo nuevo. Se guarda por código para no pedirla cada vez.
const llegadasEnCamino = {};
function fechaCorta(iso){ try{ return new Date(iso + "T12:00:00").toLocaleDateString("es-NI", { day:"numeric", month:"long" }); }catch(e){ return iso; } }
function textoLlegada(l){ return l ? (l.desde === l.hasta ? "Llega aprox. el " + fechaCorta(l.desde) : "Llega aprox. entre el " + fechaCorta(l.desde) + " y el " + fechaCorta(l.hasta)) : ""; }
function cargarLlegadaEnCamino(codigo){
  if(codigo in llegadasEnCamino) return Promise.resolve(llegadasEnCamino[codigo]);
  if(typeof SUPABASE_URL !== "string" || !SUPABASE_URL) return Promise.resolve(null);
  return fetch(SUPABASE_URL + "rpc/en_camino_llegada", { method:"POST", headers:{ "Content-Type":"application/json", apikey:SUPABASE_ANON_KEY, Authorization:"Bearer " + SUPABASE_ANON_KEY }, body: JSON.stringify({ p_codigo: codigo }) })
    .then(r => r.ok ? r.json() : null).catch(() => null)
    .then(l => { llegadasEnCamino[codigo] = l && l.desde ? l : null; return llegadasEnCamino[codigo]; });
}

function actualizarEnvioUI(){
  const entrega = $("#modalEntrega");
  if(modoInmediataActual){
    if(entrega) entrega.innerHTML = "";
    return;
  }
  if(modoEnCaminoActual){
    const cod = productoActual && productoActual.codigo;
    const pintarLlegada = (l) => {
      if(!entrega || !productoActual || productoActual.codigo !== cod || !modoEnCaminoActual) return;
      entrega.innerHTML = '<div class="entrega-estim"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="1.6"/><circle cx="17" cy="17" r="1.6"/></svg>' +
        "<span>" + (l ? esc(textoLlegada(l)) : "Ya viene en camino: llega antes que un encargo nuevo") +
        '<small class="entrega-aclara">Este producto ya fue comprado y viene en camino. Las fechas son aproximadas: a veces la paquetería se retrasa unos días.</small></span></div>';
    };
    pintarLlegada(llegadasEnCamino[cod] || null);
    if(cod) cargarLlegadaEnCamino(cod).then(pintarLlegada);
    return;
  }
  const metodo = (typeof HAUSLINE_ENVIO !== "undefined")
    ? (HAUSLINE_ENVIO[envioSeleccionado] || HAUSLINE_ENVIO.estandar) : null;
  // El marco verde (.activa) solo cuando el cliente ya eligió; sin preselección visual.
  $$("#opcionesEnvio .opcion").forEach(b => {
    const on = !!envioSeleccionado && b.dataset.envio === envioSeleccionado;
    b.classList.toggle("activa", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });

  if(entrega){
    entrega.innerHTML = `<div class="entrega-estim">
         <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/></svg>
         <span>${textoEntregaEstimada(metodo)}${typeof textoTiemposEnvio === "function" ? `<small class="entrega-aclara">${esc(textoTiemposEnvio(metodo, typeof preparacionDe === "function" ? preparacionDe(productoActual) : null))}</small>` : ""}</span>
       </div>${(typeof demoraDe === "function" && demoraDe(productoActual)) ? `<div class="entrega-demora" role="note">
         <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
         <span>${esc(textoAvisoDemora(demoraDe(productoActual)))}</span>
       </div>` : ""}`;
  }

  // El precio grande y el abono (50%) incluyen el cargo del envío rápido.
  if(productoActual && !necesitaCotizar(productoActual)){
    const precio = precioVigente(productoActual, false);
    const base = precio + (metodo ? (metodo.recargo || 0) : 0);
    pintarPrecioModal(productoActual, !!ofertaVigente(productoActual));
    const abono = $("#modalAbono");
    if(abono) abono.innerHTML = textoAbono(productoActual, base);
  }
}

// ============================================================
// SECCIONES DE INICIO
// ============================================================

function renderInicio(){
  // Se reinicia el control de repetidos en cada render.
  usadosEnInicio = new Set();

  // Entrega inmediata va primero: tiene prioridad sobre el resto de secciones.
  const inmediata = productosInmediata();
  const contInmediata = $("#filaInmediata");
  const secInmediata = document.getElementById("entrega-inmediata");
  if(inmediata.length){
    if(secInmediata) secInmediata.hidden = false;
    // Variedad: se reparten por marca para que no salgan seguidos de la misma.
    pintarFila("#filaInmediata", tomar(diversificarMarcas(inmediata), 12), true);
    const conteo = document.getElementById("eiConteo");
    if(conteo) conteo.textContent = inmediata.length === 1 ? "Ver 1 disponible" : `Ver los ${inmediata.length}`;
    if(typeof pistaFila === "function") pistaFila("#filaInmediata", "#eiPista");
  } else {
    // Sin productos de entrega inmediata: se OCULTA la sección entera (no muestra caja vacía).
    if(secInmediata) secInmediata.hidden = true;
    if(contInmediata) contInmediata.innerHTML = "";
  }

  // En camino · Apártelo ya: la sección se oculta sola si no hay nada en camino.
  const enCamino = productosEnCamino();
  const secEnCamino = document.getElementById("en-camino");
  const contEnCamino = document.getElementById("filaEnCamino");
  if(secEnCamino && contEnCamino){
    // Sin tomar(): un producto en camino puede estar también en Entrega inmediata (que se pinta
    // antes) y entonces la fila quedaba vacía con el título visible. Aquí sale siempre.
    const filaEnCamino = enCamino.slice(0, 12);
    filaEnCamino.forEach(p => usadosEnInicio.add(p.codigo));
    secEnCamino.hidden = !filaEnCamino.length;
    if(filaEnCamino.length) pintarFila("#filaEnCamino", filaEnCamino, "encamino");
    else contEnCamino.innerHTML = "";
  }

  // Ofertas: la sección se oculta sola si no hay promociones vigentes.
  const ofertas = productosOferta();
  const secOfertas = $("#seccionOfertas");
  if(ofertas.length && secOfertas){
    secOfertas.hidden = false;
    // Cuadrícula de 6 (8 en computadora) con marcas y modelos variados, rotando cada día;
    // primero los descuentos más fuertes de cada grupo.
    const fuertes = ofertas.slice().sort((a, b) => porcentajeDescuento(b) - porcentajeDescuento(a));
    const enGrid = $("#filaOfertas") && $("#filaOfertas").classList.contains("of-grid");
    pintarFila("#filaOfertas", tomar(diversificarMarcas(rotarDiario(mezclarVariedad(fuertes), 5)), enGrid ? 8 : 12));
    const max = Math.max(...ofertas.map(porcentajeDescuento));
    const resumen = $("#ofertasResumen");
    if(resumen) resumen.innerHTML = `<b>Hasta -${max}%</b> · ${ofertas.length} productos rebajados`;
    const mas = $("#ofertasMas");
    if(mas) mas.textContent = `Ver las ${ofertas.length} ofertas`;
    const cm = $("#ofertasMarcas");
    if(cm){
      const porMarca = new Map();
      ofertas.forEach(p => { if(!p.marca) return; const g = porMarca.get(p.marca) || { n:0, max:0 }; g.n++; g.max = Math.max(g.max, porcentajeDescuento(p)); porMarca.set(p.marca, g); });
      cm.innerHTML = [...porMarca.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10).map(([m, g]) =>
        `<button type="button" data-oferta-marca="${esc(m)}">${esc(m)}<small>-${g.max}%</small></button>`).join("");
    }
  } else if(secOfertas){
    secOfertas.hidden = true;
    // Se limpia la fila para no dejar productos viejos ocultos en el DOM
    // (si no, un producto podía quedar "repetido" en esta fila oculta).
    const contOfertas = $("#filaOfertas");
    if(contOfertas) contOfertas.innerHTML = "";
  }

  pintarFila("#filaTendencia", productosTendencia(12));
  pintarFila("#filaPopulares", productosPopulares(12));
  pintarFila("#filaRopa", seleccionDestacados(productos.filter(p => p.categoria === "Hombre" && subcategoriaDe(p) === "Ropa"), 12, 1));
  pintarFila("#filaAccesorios", seleccionDestacados(productos.filter(p => p.categoria === "Accesorios"), 12, 2));
  pintarFila("#filaNuevos", productosNuevos(12));

  // 100% Originales: sale solo si hay productos con la etiqueta "100% OG".
  const originales = productos.filter(p => p.og100 === true && !p.ventaLibre);
  const secOriginales = $("#seccionOriginales");
  document.querySelectorAll("[data-menu-originales]").forEach(b => { b.hidden = !originales.length; });
  if(secOriginales){
    secOriginales.hidden = !originales.length;
    if(originales.length) pintarFila("#filaOriginales", originales.slice(0, 12));
    else { const c = $("#filaOriginales"); if(c) c.innerHTML = ""; }
  }

  renderHeroMarcas();
  renderModelos();
  // Vitrina animada de marcas (arriba) y "Compre por marca" (vitrina.js).
  if(typeof renderVitrinaMarcas === "function") renderVitrinaMarcas();
  // "Compre para" Hombre / Dama (inicio-secciones.js).
  if(typeof renderComprarPara === "function") renderComprarPara();
  renderMarcas(10);
  renderLookbook();
  renderClientes();
  renderVistos();

  activarRevelado();
}

// Hace que las secciones aparezcan suavemente al ir bajando.
// Respeta "reducir movimiento" del dispositivo.
let observadorRevelado = null;
function activarRevelado(){
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if(!("IntersectionObserver" in window)) return;

  if(!observadorRevelado){
    observadorRevelado = new IntersectionObserver(entradas => {
      entradas.forEach(e => {
        if(e.isIntersecting){
          e.target.classList.add("revelado");
          observadorRevelado.unobserve(e.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
  }

  document.querySelectorAll(".vista-inicio .seccion, .vista-inicio .banners")
    .forEach(el => {
      if(!el.classList.contains("revelado")){
        el.classList.add("por-revelar");
        observadorRevelado.observe(el);
      }
    });
}

function renderVistos(){
  const vistos = productosVistos();
  const sec = $("#seccionVistos");
  if(!sec) return;
  if(vistos.length){
    sec.hidden = false;
    pintarFila("#filaVistos", vistos);
  } else {
    sec.hidden = true;
  }
}

// ============================================================
// VISTA DE COLECCIÓN ("Ver todo")
// ============================================================

// Pinta en verde (clase "activo") el botón que corresponde a la vista abierta,
// en los tres lugares donde aparece el nav: la barra de arriba (.menu-desktop),
// las pastillas de categorías (#chipsCategorias) y el menú lateral (.menu-link).
// Sin un destino válido no deja ninguno marcado.
function marcarNav(tipo, valor){
  document
    .querySelectorAll(".menu-desktop button, #chipsCategorias .chip, .menu-link")
    .forEach(b => b.classList.remove("activo"));

  let attr = "";
  if(tipo === "inicio")         attr = "[data-ir-inicio]";
  else if(tipo === "categoria") attr = `[data-categoria="${valor}"]`;
  else if(tipo === "coleccion") attr = `[data-coleccion="${valor}"]`;
  if(!attr) return;

  document
    .querySelectorAll(`.menu-desktop ${attr}, #chipsCategorias ${attr}, .menu-link${attr}`)
    .forEach(b => b.classList.add("activo"));
}

// Arma la URL que representa la vista abierta, para que sea un link compartible
// (?categoria=Ropa, ?coleccion=ofertas, ?marca=Nike). Devuelve null si la vista
// no tiene link propio (ej. búsqueda).
function urlColeccion(tipo, valor){
  // Absolutas (con "/" al inicio): si venimos de la ruta de un producto
  // (/p/CODIGO/) la URL de la colección NO debe colgar de esa ruta.
  if(tipo === "categoria") return "/?categoria=" + encodeURIComponent(valor);
  if(tipo === "seccion")   return "/?coleccion=" + encodeURIComponent(valor);
  // La marca usa su propia ruta /m/<slug>/ (indexable + con preview propio al
  // compartir en WhatsApp/Facebook, generada por scripts/gen-og-marcas.mjs).
  if(tipo === "marca")     return "/m/" + slugMarca(valor) + "/";
  if(tipo === "busqueda")  return "/?buscar="    + encodeURIComponent(valor);
  if(tipo === "modelo")    return "/?modelo="    + encodeURIComponent(valor);
  return null;
}

function abrirColeccion(tipo, valor, titulo, sinHistorial){
  // Si venimos de la vista de producto, la cerramos para mostrar el catálogo.
  cerrarModal(true);
  // Entrar a una categoría/marca/sección "de verdad" descarta el contexto de una
  // búsqueda previa (solo la propia vista de búsqueda lo conserva).
  if(tipo !== "busqueda") contextoBusqueda = null;
  coleccionActual = { tipo, valor, titulo };
  estadoVista = "coleccion";
  paginaActual = 1;
  filtroMarca = "";
  filtroPrecio = "";
  filtroSub = "";
  filtroTipo = "";
  filtrosActivos.clear();

  document.body.classList.add("en-coleccion");
  $("#coleccionTitulo").textContent = titulo;
  $("#selectOrden").value = ordenActual;
  $("#selectPrecio").value = "";
  $$("#filtrosBarra .chip").forEach(c => c.classList.remove("activo"));

  poblarSelectMarcas();
  renderSubcategorias();
  renderColeccion();

  // Marca el botón activo del nav según la vista.
  if(tipo === "categoria")    marcarNav("categoria", valor);
  else if(tipo === "seccion") marcarNav("coleccion", valor);
  else                        marcarNav(null);

  // Refleja la vista en la URL (link compartible + botón atrás del navegador).
  // sinHistorial = true cuando el cambio VIENE de la URL (carga directa o popstate),
  // para no duplicar entradas en el historial.
  if(!sinHistorial){
    const url = urlColeccion(tipo, valor);
    if(url){ try{ history.pushState({ coleccion: { tipo, valor } }, "", url); }catch(e){} }
  }

  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

function irInicio(sinHistorial){
  // Si venimos de la vista de producto, la cerramos para mostrar el inicio.
  cerrarModal(true);
  estadoVista = "inicio";
  coleccionActual = null;
  contextoBusqueda = null;
  textoBusqueda = "";
  document.body.classList.remove("en-coleccion");
  marcarNav("inicio");
  // Al volver al inicio se borra lo que había en la barra de búsqueda.
  ["#buscador", "#buscadorMovil"].forEach(s => { if($(s)) $(s).value = ""; });
  document.querySelectorAll(".buscador-x").forEach(b => { b.hidden = true; });
  const suge = document.getElementById("sugeBox"); if(suge) suge.hidden = true;
  // Vuelve la URL a la raíz, ya sea que viniera de ?categoria=... o de la ruta de
  // un producto (/p/CODIGO/). Antes solo limpiaba las que tenían "?".
  if(!sinHistorial && (location.search || location.pathname !== "/")){
    try{ history.pushState({}, "", "/"); }catch(e){}
  }
  window.scrollTo({ top: 0 });
}

// Normaliza una marca para comparar: sin mayúsculas, espacios ni símbolos.
function normMarca(s){ return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,""); }

// Slug "bonito" y legible de una marca para la URL compartible (/m/<slug>/):
// minúsculas, sin acentos, espacios y símbolos → guiones. "Golden Goose" → "golden-goose",
// "Dolce & Gabbana" → "dolce-gabbana", "Off-White" → "off-white".
function slugMarca(nombre){
  return String(nombre||"")
    .normalize("NFD").replace(/[̀-ͯ]/g,"")   // quita acentos
    .toLowerCase()
    .replace(/&/g," ")                                   // "&" → espacio (se colapsa a guión)
    .replace(/[^a-z0-9]+/g,"-")                          // no alfanumérico → guión
    .replace(/^-+|-+$/g,"");                             // sin guiones al inicio/fin
}
// Busca la marca real del catálogo a partir de un slug de la URL. Compara sin
// símbolos (normMarca) para que "golden-goose" case con "Golden Goose".
function marcaPorSlug(slug){
  const objetivo = normMarca(slug);
  if(!objetivo) return null;
  const m = (typeof marcasCatalogo !== "undefined" ? marcasCatalogo : []).find(x => normMarca(x.nombre) === objetivo);
  if(m) return m.nombre;
  const p = productos.find(x => x.marca && normMarca(x.marca) === objetivo);
  return p ? p.marca : null;
}
// Lista base para una búsqueda, respetando el contexto (categoría/subcategoría o
// marca) desde el que el cliente empezó a buscar. Así, si estaba viendo "Ropa" y
// busca, no se le cruza el calzado. Sin contexto la búsqueda es sobre todo el catálogo.
function baseParaBusqueda(ctx){
  if(ctx === undefined) ctx = contextoBusqueda;
  if(!ctx) return productos;
  if(ctx.marca) return productos.filter(p => normMarca(p.marca) === normMarca(ctx.marca));
  let base;
  if(ctx.categoria === "Hombre")    base = productos.filter(p => p.categoria === "Hombre" || p.categoria === "Unisex");
  else if(ctx.categoria === "Dama") base = productos.filter(p => p.categoria === "Dama"   || p.categoria === "Unisex");
  else if(ctx.categoria)            base = productos.filter(p => p.categoria === ctx.categoria);
  else                              base = productos;
  if(ctx.sub) base = base.filter(p => mismaSubcat(subcategoriaDe(p), ctx.sub));
  return base;
}

// Captura el contexto de navegación actual (categoría/subcategoría o marca) para
// acotar una búsqueda que empieza AHORA. Se llama justo antes de entrar a la vista
// de resultados, cuando coleccionActual todavía apunta a la categoría/marca previa.
function capturarContextoBusqueda(){
  if(coleccionActual && coleccionActual.tipo === "categoria"){
    contextoBusqueda = { categoria: coleccionActual.valor, sub: filtroSub || "" };
  } else if(coleccionActual && coleccionActual.tipo === "marca"){
    contextoBusqueda = { marca: coleccionActual.valor };
  } else {
    contextoBusqueda = null;
  }
}

// Contexto de búsqueda derivado de la vista actual (sin mutar estado). Sirve para
// que el desplegable de sugerencias acote igual que la vista de resultados.
function contextoBusquedaActual(){
  if(contextoBusqueda) return contextoBusqueda;
  if(coleccionActual && coleccionActual.tipo === "categoria") return { categoria: coleccionActual.valor, sub: filtroSub || "" };
  if(coleccionActual && coleccionActual.tipo === "marca")     return { marca: coleccionActual.valor };
  return null;
}

// Hasta `limite` productos que coinciden con el texto, acotados al contexto actual.
// Alimenta el desplegable de sugerencias del buscador.
function sugerenciasBusqueda(texto, limite){
  limite = limite || 6;
  const t = String(texto == null ? "" : texto).trim().toLowerCase();
  if(!t) return [];
  const base = baseParaBusqueda(contextoBusquedaActual());
  return base.filter(p => coincideBusqueda(p, t)).slice(0, limite);
}

// Título de la vista de resultados, indicando el contexto si la búsqueda está acotada.
function tituloBusqueda(valor){
  let t = `Resultados para "${valor}"`;
  if(contextoBusqueda){
    if(contextoBusqueda.marca) t += ` en ${contextoBusqueda.marca}`;
    else if(contextoBusqueda.categoria){
      t += ` en ${contextoBusqueda.categoria}`;
      if(contextoBusqueda.sub) t += ` · ${contextoBusqueda.sub}`;
    }
  }
  return t;
}

// Devuelve la lista base de la colección abierta, antes de filtros.
function baseColeccion(){
  if(!coleccionActual) return productos;
  const { tipo, valor } = coleccionActual;

  // Los productos "Unisex" salen tanto en Hombre como en Dama.
  if(tipo === "categoria"){
    if(valor === "Hombre") return productos.filter(p => p.categoria === "Hombre" || p.categoria === "Unisex");
    if(valor === "Dama")   return productos.filter(p => p.categoria === "Dama"   || p.categoria === "Unisex");
    return productos.filter(p => p.categoria === valor);
  }
  // Marca sin distinguir mayúsculas, espacios ni símbolos (así "DOLCE & GABANNA" = "DOLCE&GABANNA").
  if(tipo === "marca")     return productos.filter(p => normMarca(p.marca) === normMarca(valor));
  if(tipo === "modelo")    return productosDeModelo(valor);
  // Búsqueda: si el cliente ya estaba dentro de una categoría/subcategoría (p. ej.
  // Ropa) al buscar, los resultados se quedan DENTRO de ese contexto para que no
  // se crucen calzado y ropa. Sin contexto (búsqueda desde el inicio) es global.
  if(tipo === "busqueda")  return baseParaBusqueda();

  switch(valor){
    case "tendencia":         return productos.filter(p => p.categoria === "Hombre" && subcategoriaDe(p) === "Calzado");
    case "populares":         return productos;
    case "nuevos":            return ordenarNuevos(productos.filter(esNuevo)).slice(0, CANTIDAD_NUEVOS);
    // Originales: los que tienen la etiqueta "100% OG" (se marca en Productos del panel).
    case "originales":        return productos.filter(p => p.og100 === true);
    case "ofertas":           return productosOferta();
    case "entrega-inmediata": return productosInmediata();
    case "en-camino":         return productosEnCamino();
    case "favoritos":         return productosFavoritos();
    case "vistos":            return productosVistos();
    default:                  return productos;
  }
}

// Sinónimos comunes en Nicaragua → término real del catálogo, para que buscar
// "camisa", "tenis", "chancla", etc. encuentre el producto aunque se llame distinto.
const SINONIMOS_BUSQUEDA = {
  "camisa":"camiseta", "camisas":"camiseta", "playera":"camiseta", "playeras":"camiseta", "polo":"camiseta", "polos":"camiseta",
  "tenis":"calzado", "zapato":"calzado", "zapatos":"calzado", "zapatilla":"calzado", "zapatillas":"calzado", "sneaker":"calzado", "sneakers":"calzado",
  "sandalia":"slides", "sandalias":"slides", "chinela":"slides", "chinelas":"slides", "chancla":"slides", "chanclas":"slides",
  "chaqueta":"jacket", "chaquetas":"jacket", "chamarra":"jacket", "abrigo":"jacket",
  "pantaloneta":"short", "pantalonetas":"short", "calzoneta":"short", "shorts":"short",
  "bolsos":"bolso", "carteras":"cartera", "gorras":"gorra", "accesorio":"accesorios"
};

// Texto donde se busca: nombre, código, marca, categoría, SUBCATEGORÍA (Ropa,
// Calzado, Short, Camisetas…), tipo de prenda y descripción. Así se puede buscar
// por tipo/categoría, no solo por nombre.
function textoBuscableProducto(p){
  return [
    nombreProducto(p), p.codigo, p.marca, p.categoria,
    subcategoriaDe(p), p.tipoPrenda, p.genero, descripcionProducto(p)
  ].filter(Boolean).join(" ").toLowerCase();
}

// ¿El producto coincide con la consulta? Cada palabra debe estar (como texto o
// como sinónimo), así "camisa amiri" encuentra las camisetas de Amiri.
function coincideBusqueda(p, consulta){
  const texto = textoBuscableProducto(p);
  const palabras = String(consulta || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!palabras.length) return false;
  return palabras.every(w => {
    if(texto.includes(w)) return true;
    const syn = SINONIMOS_BUSQUEDA[w];
    return syn ? texto.includes(syn) : false;
  });
}

function aplicarBusqueda(lista){
  const t = textoBusqueda.trim().toLowerCase();
  if(!t) return lista;
  return lista.filter(p => coincideBusqueda(p, t));
}

function aplicarFiltros(lista){
  let out = lista;

  if(filtroMarca) out = out.filter(p => normMarca(p.marca) === normMarca(filtroMarca));

  if(filtroPrecio){
    const [min, max] = filtroPrecio.split("-").map(Number);
    out = out.filter(p => {
      const v = precioVigente(p);
      return v >= min && v <= max;
    });
  }

  if(filtroSub) out = out.filter(p => mismaSubcat(subcategoriaDe(p), filtroSub));
  if(filtroTipo) out = out.filter(p => String(tipoProducto(p)).toLowerCase() === filtroTipo.toLowerCase());

  if(filtrosActivos.has("nuevo"))     out = out.filter(esNuevo);
  if(filtrosActivos.has("oferta"))    out = out.filter(ofertaVigente);
  if(filtrosActivos.has("inmediata")) out = out.filter(p => p.entregaInmediata);
  if(filtrosActivos.has("rapido"))    out = out.filter(p => p.envioRapido);

  return out;
}

function aplicarOrden(lista){
  const copia = [...lista];
  switch(ordenActual){
    case "precio-asc":  return copia.sort((a,b) => precioVigente(a) - precioVigente(b));
    case "precio-desc": return copia.sort((a,b) => precioVigente(b) - precioVigente(a));
    case "nombre":      return copia.sort((a,b) => nombreProducto(a).localeCompare(nombreProducto(b)));
    case "recientes":   return copia.reverse();
    default:
      // "Nuevos" y "Vistos" conservan su orden propio; el resto se mezcla con variedad.
      if(coleccionActual && coleccionActual.tipo === "seccion" && /^(nuevos|vistos|favoritos)$/.test(coleccionActual.valor)) return copia;
      return mezclarVariedad(copia);
  }
}

function poblarSelectMarcas(){
  const sel = $("#selectMarca");
  if(!sel) return;
  const disponibles = [...new Set(baseColeccion().map(p => p.marca).filter(Boolean))].sort();
  sel.innerHTML = `<option value="">Todas las marcas</option>` +
    disponibles.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("");
  sel.value = filtroMarca;
}

// Barra de subcategorías (Calzado/Casual/Slides en Zapatos, Zapatos/Ropa en
// Dama). Solo muestra las que tienen productos; si queda una o ninguna, se
// oculta la barra entera para no llenar de botones vacíos.
function renderSubcategorias(){
  const cont = $("#subcatsBarra");
  if(!cont) return;

  const esCategoria = coleccionActual && coleccionActual.tipo === "categoria";
  const definidas = esCategoria ? SUBCATEGORIAS[coleccionActual.valor] : null;

  if(!definidas){
    cont.innerHTML = "";
    cont.hidden = true;
    return;
  }

  const base = baseColeccion();
  const conProductos = definidas.filter(sub => base.some(p => mismaSubcat(subcategoriaDe(p), sub)));

  if(conProductos.length < 2){
    cont.innerHTML = "";
    cont.hidden = true;
    return;
  }

  const chip = (valor, texto, activo) =>
    `<button class="subchip${activo ? " activo" : ""}" type="button" role="tab"
       aria-selected="${activo}" data-subcat="${esc(valor)}">${esc(texto)}</button>`;

  cont.innerHTML =
    chip("", "Todo", filtroSub === "") +
    conProductos.map(sub => chip(sub, sub, filtroSub === sub)).join("");
  cont.hidden = false;
}

// Barra "Explore": muestra la VARIEDAD que hay dentro de la vista (marcas y modelos con su
// foto y cantidad, más accesos a Ofertas y Entrega inmediata). Tocar uno filtra al instante.
function renderVariedad(){
  const cont = $("#variedadBarra");
  if(!cont) return;
  let base = aplicarBusqueda(baseColeccion());
  if(filtroSub) base = base.filter(p => mismaSubcat(subcategoriaDe(p), filtroSub));
  const esSeccionFija = coleccionActual && coleccionActual.tipo === "seccion" && /^(favoritos|vistos)$/.test(coleccionActual.valor);
  if(base.length < 6 || esSeccionFija){ cont.innerHTML = ""; cont.hidden = true; return; }

  const chips = [];
  // Los números de cada pastilla respetan lo que ya está elegido (marca / modelo).
  const porMarca = l => filtroMarca ? l.filter(p => normMarca(p.marca) === normMarca(filtroMarca)) : l;
  const porTipo = l => filtroTipo ? l.filter(p => String(tipoProducto(p)).toLowerCase() === filtroTipo.toLowerCase()) : l;
  const elegidos = porTipo(porMarca(base));
  const nOferta = elegidos.filter(ofertaVigente).length;
  const nInm = elegidos.filter(p => p.entregaInmediata).length;
  const enOfertas = coleccionActual && coleccionActual.valor === "ofertas";
  const enInm = coleccionActual && coleccionActual.valor === "entrega-inmediata";
  if(nOferta && !enOfertas && nOferta < elegidos.length){
    const max = Math.max(...elegidos.filter(ofertaVigente).map(porcentajeDescuento));
    chips.push(`<button type="button" class="vb-chip vb-oferta${filtrosActivos.has("oferta") ? " activo" : ""}" data-var-filtro="oferta"><b>Ofertas</b><small>hasta -${max}% · ${nOferta}</small></button>`);
  }
  if(nInm && !enInm && nInm < elegidos.length){
    chips.push(`<button type="button" class="vb-chip vb-inm${filtrosActivos.has("inmediata") ? " activo" : ""}" data-var-filtro="inmediata"><b>Entrega inmediata</b><small>${nInm} ya en Nicaragua</small></button>`);
  }

  const contar = (lista, clave) => {
    const m = new Map();
    lista.forEach(p => {
      const k = clave(p); if(!k) return;
      if(!m.has(k)) m.set(k, { nombre:k, n:0, img:"" });
      const g = m.get(k); g.n++; if(!g.img && p.imagen) g.img = p.imagen;
    });
    return [...m.values()].sort((a, b) => b.n - a.n);
  };
  const chipFoto = (attr, valor, nombre, n, img, activo) =>
    `<button type="button" class="vb-chip vb-foto${activo ? " activo" : ""}" ${attr}="${esc(valor)}">` +
      (img ? `<img ${imgMini(img)} alt="" loading="lazy" decoding="async">` : "") +
      `<b>${esc(nombre)}</b><small>${n}</small></button>`;

  // Marcas (solo si la vista no es ya de una marca y hay más de una).
  if(!(coleccionActual && coleccionActual.tipo === "marca")){
    const marcas = contar(porTipo(base), p => p.marca);
    if(marcas.length > 1){
      marcas.slice(0, 10).forEach(m => chips.push(chipFoto("data-var-marca", m.nombre, m.nombre, m.n, m.img, normMarca(filtroMarca) === normMarca(m.nombre))));
    }
  }
  // Modelos / tipos dentro de lo que se ve (Super-Star, Flats, Stilettos, Camiseta…).
  const tipos = contar(porMarca(base), tipoProducto).filter(t => t.n >= 2 && !/^(otros|calzado|ropa)$/i.test(t.nombre));
  if(tipos.length > 1){
    tipos.slice(0, 10).forEach(t => chips.push(chipFoto("data-var-tipo", t.nombre, t.nombre, t.n, t.img, filtroTipo.toLowerCase() === t.nombre.toLowerCase())));
  }

  if(!chips.length){ cont.innerHTML = ""; cont.hidden = true; return; }
  const hayFiltro = filtroMarca || filtroTipo || filtrosActivos.has("oferta") || filtrosActivos.has("inmediata");
  cont.innerHTML = `<div class="vb-titulo"><span>Explore</span>${hayFiltro ? `<button type="button" class="vb-limpiar" data-var-limpiar>Ver todo</button>` : ""}</div>
    <div class="vb-fila">${chips.join("")}</div>`;
  cont.hidden = false;
}

function renderColeccion(){
  const grid = $("#gridColeccion");
  if(!grid) return;
  try{ renderVariedad(); }catch(e){ console.error("variedad", e); }

  const filtrados = aplicarOrden(aplicarFiltros(aplicarBusqueda(baseColeccion())));
  const porPagina = productosPorPagina();
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  if(paginaActual > totalPaginas) paginaActual = totalPaginas;

  const inicio = (paginaActual - 1) * porPagina;
  const pagina = filtrados.slice(inicio, inicio + porPagina);

  $("#coleccionConteo").textContent =
    filtrados.length === 1 ? "1 producto" : `${filtrados.length} productos`;

  if(!pagina.length){
    grid.innerHTML = `
      <div class="sin-resultados">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
        <p>No encontramos productos</p>
        <small>Prueba con otra búsqueda o quita algún filtro.</small>
      </div>`;
    $("#paginacion").innerHTML = "";
    return;
  }

  // En la colección "Entrega inmediata" las tarjetas usan ese modo.
  const modo = coleccionActual &&
    coleccionActual.tipo === "seccion" &&
    coleccionActual.valor === "entrega-inmediata";

  grid.innerHTML = pagina.map(p => crearCard(p, modo)).join("");
  renderPaginacion(totalPaginas);
}

function renderPaginacion(totalPaginas){
  const cont = $("#paginacion");
  if(!cont) return;
  if(totalPaginas <= 1){ cont.innerHTML = ""; return; }

  let html = `<button type="button" data-pagina="${paginaActual - 1}" ${paginaActual === 1 ? "disabled" : ""}>Anterior</button>`;

  let desde = Math.max(1, paginaActual - 2);
  let hasta = Math.min(totalPaginas, desde + 4);
  desde = Math.max(1, hasta - 4);

  for(let i = desde; i <= hasta; i++){
    html += `<button type="button" class="${i === paginaActual ? "activo" : ""}" data-pagina="${i}">${i}</button>`;
  }

  html += `<button type="button" data-pagina="${paginaActual + 1}" ${paginaActual === totalPaginas ? "disabled" : ""}>Siguiente</button>`;
  cont.innerHTML = html;
}

function cambiarPagina(n){
  paginaActual = n;
  renderColeccion();
  const destino = $("#gridColeccion");
  if(destino) destino.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ============================================================
// MODAL DE PRODUCTO
// ============================================================

// modoInmediata = se abrió desde el apartado "Entrega inmediata".
// Ahí solo se ofrecen las tallas y colores que hay físicamente.
// Desde el resto del catálogo se ofrecen todas las opciones por encargo.
// sinHistorial = true cuando se abre desde el enlace directo o el botón atrás,
// para no volver a empujar la URL (evita duplicados en el historial).
function abrirProducto(codigo, modoInmediata, sinHistorial){
  const producto = buscarProducto(codigo);
  if(!producto) return;

  // ¿Ya había un producto abierto? Si sí, estamos SALTANDO de un producto a otro
  // (sugerencia del buscador, "relacionados", etc.): se reemplaza la entrada del
  // historial en vez de apilar, para que la "X" vuelva al catálogo y no vaya
  // recorriendo uno por uno todos los productos que se miraron encima.
  const yaHabiaProducto = document.body.classList.contains("en-producto");

  productoActual = producto;
  modoEnCaminoActual = modoInmediata === "encamino" && producto.enCamino && producto.tallasEnCamino.length > 0;
  modoInmediataActual = !modoEnCaminoActual && modoInmediata !== "encamino" && !!modoInmediata && producto.entregaInmediata;
  imagenesActuales = producto.imagenes.length ? producto.imagenes : [producto.imagen];
  indiceImagen = 0;
  tallaSeleccionada = "";
  colorSeleccionado = "";
  cantidadSeleccionada = 1;
  envioSeleccionado = "";

  const oferta = ofertaVigente(producto);
  const precio = precioVigente(producto, modoInmediataActual);
  const cotizar = necesitaCotizar(producto);

  // Meta Pixel: registra la vista de ficha de producto (para remarketing y campañas).
  if(typeof fbq==="function") fbq("track", "ViewContent", { content_ids:[producto.codigo], content_type:"product", content_name: nombreProducto(producto), value: cotizar ? 0 : conTarjeta(precio), currency:"USD" }); // mismo precio que el catálogo (con tarjeta)

  $("#modalMarca").textContent = marcaProducto(producto);
  $("#modalNombre").textContent = nombreProducto(producto);
  $("#modalCodigo").textContent = "Código: " + producto.codigo;

  // Si hay promoción se muestra el precio anterior tachado y el descuento.
  // Al vencer la fecha vuelve solo al precio normal.
  const enOferta = oferta;
  pintarPrecioModal(producto, enOferta);

  const promo = enOferta ? nombrePromocion(producto) : "";
  $("#modalPromocion").innerHTML = promo
    ? `<div class="promo-activa">
         <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 13.4L12 22l-9-9V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor"/></svg>
         ${esc(promo)}
       </div>`
    : "";

  // El abono del 50% solo aplica a pedidos por encargo.
  // En entrega inmediata se paga completo al recibir, sin abono previo.
  // Si el producto está "a consultar" no hay abono todavía: primero el precio.
  $("#modalAbono").innerHTML = cotizar
    ? `Escríbanos por WhatsApp y le pasamos el precio.`
    : modoInmediataActual
    ? `Disponible ahora, sin abono previo.`
    : textoAbono(producto, precio);

  // Botón principal y "Agregar al carrito" cambian en modo cotización:
  // no tiene sentido pagar/agregar algo sin precio, así que solo se cotiza.
  const btnWa = $("#btnWhatsappProducto");
  if(btnWa && btnWa.lastChild){
    const apartar = modoEnCaminoActual || soloApartar(producto);
    // Dos formas de pago: el botón principal es transferencia y el de abajo tarjeta (Pocket).
    const conTarjetaOk = typeof HAUSLINE_TARJETA !== "undefined" && HAUSLINE_TARJETA.activo;
    btnWa.lastChild.textContent = cotizar ? " Cotizar" : apartar ? " Apartar con transferencia" : conTarjetaOk ? " Pagar con transferencia" : " Comprar";
    const btnTj = $("#btnPagarTarjeta");
    if(btnTj){
      btnTj.hidden = cotizar || !conTarjetaOk;
      // Con tarjeta siempre se paga el total (nunca apartado ni 50 %).
      const tx = btnTj.querySelector("span"); if(tx) tx.textContent = "Pagar con tarjeta";
    }
  }
  const btnCart = $("#btnAgregarCarrito");
  if(btnCart) btnCart.hidden = cotizar || soloApartar(producto);

  // Disponibilidad según el contexto
  $("#modalDisponibilidad").innerHTML = modoEnCaminoActual
    ? `<div class="disponibilidad encargo">Llega pronto · Apártelo ya</div>`
    : modoInmediataActual
    ? `<div class="disponibilidad inmediata">Entrega inmediata</div>`
    : `<div class="disponibilidad encargo">Disponible por encargo</div>`;

  // Selector de tipo de envío + fecha estimada (solo pedidos por encargo).
  renderSelectorEnvio(producto);
  actualizarEnvioUI();

  // Vistas (se llena cuando Supabase responde)
  $("#modalVistas").textContent = "";

  // Etiquetas
  let etiquetas = "";
  if(esNuevo(producto)) etiquetas += `<span class="etiqueta nuevo">Nuevo</span>`;
  etiquetasActivas(producto).forEach(e => {
    etiquetas += `<span class="etiqueta ${e.color}">${esc(e.texto)}</span>`;
  });
  if(modoInmediataActual && producto.cantidadDisponible)
    etiquetas += `<span class="etiqueta inmediata">${producto.cantidadDisponible} disponibles</span>`;
  $("#modalEtiquetas").innerHTML = etiquetas;

  // Si el producto tiene stock pero se abrió desde el catálogo, se avisa
  // que hay unidades listas, con acceso directo al apartado.
  $("#modalAvisoInmediata").innerHTML =
    (!modoInmediataActual && producto.entregaInmediata)
      ? `<button class="aviso-inmediata" type="button" data-ver-inmediata="${esc(producto.codigo)}">
           <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
           <span>Hay unidades listas para entrega inmediata en
           ${esc(tallasUnicas(producto.tallasEntregaInmediata).join(", "))}${
             producto.coloresEntregaInmediata.length
               ? " · " + esc(producto.coloresEntregaInmediata.join(", ")) : ""
           }. Verlas</span>
         </button>`
      : "";
  // Viene en camino: se puede apartar ya (se encarga normal con el 50%).
  if(producto.enCamino){
    $("#modalAvisoInmediata").innerHTML +=
      `<div class="aviso-encamino">
         <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17" r="1.6"/><circle cx="17" cy="17" r="1.6"/></svg>
         <span><b>Llega pronto</b>${producto.tallasEnCamino.length ? " · talla " + esc(tallasUnicas(producto.tallasEnCamino).join(", ")) : ""}. Ya viene en camino: apártelo ya ${textoApartar(producto)} y se lo entregamos apenas llegue.</span>
       </div>`;
  }

  renderGaleria(true);
  renderSelectores(producto);
  renderAcordeon(producto);
  if(typeof window.renderResenasProducto === "function") window.renderResenasProducto(producto.codigo);
  if(typeof window.renderCalidadProducto === "function") window.renderCalidadProducto(producto.codigo);
  actualizarFavModal();
  $("#cantidadValor").textContent = "1";

  pintarFila("#filaRelacionados", relacionados(producto));

  // Guarda dónde estaba el catálogo (solo al abrir desde el catálogo, no al
  // reabrir por enlace/atrás ni al saltar entre relacionados) para regresar a
  // esa posición al cerrar, en vez de al tope.
  if(!sinHistorial && !document.body.classList.contains("en-producto")){
    scrollCatalogo = window.scrollY;
  }

  $("#modal").classList.add("activo");
  document.body.classList.add("en-producto");
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });

  // Cambia la URL a la RUTA del producto (/p/CODIGO), la misma mini-página que
  // WhatsApp/Facebook leen con la foto en Open Graph. Así, si el usuario copia
  // la barra de direcciones, el enlace ya muestra la foto del producto (antes
  // quedaba en ?producto= y salía la imagen genérica del sitio).
  // Ej: hauslineshopni.es/p/KAW002
  if(!sinHistorial){
    const url = "/p/" + encodeURIComponent(producto.codigo) + "/";
    try{
      if(yaHabiaProducto) history.replaceState({ producto: producto.codigo }, "", url);
      else                history.pushState({ producto: producto.codigo }, "", url);
    }catch(e){}
  }

  registrarVisto(producto.codigo);
  renderVistos();

  // Registra la visualización REAL (Supabase) y muestra el total.
  mostrarVistas(producto.codigo);
}

// Muestra "👁 N visualizaciones" y registra la vista al abrir.
function mostrarVistas(codigo){
  const cont = $("#modalVistas");
  if(!cont) return;
  cont.textContent = "";
  if(typeof hlRegistrarVista !== "function") return;
  // Abierto por link directo (/p/CODIGO): el producto se abre antes de que cargue el
  // contador. Esperamos a que esté listo y contamos si sigue abierto ese producto.
  if(!HL_VIEWS.activo){
    document.addEventListener("vistas:listas", () => {
      if(productoActual && productoActual.codigo === codigo) mostrarVistas(codigo);
    }, { once: true });
    return;
  }
  hlRegistrarVista(codigo).then(total => {
    if(total != null && productoActual && productoActual.codigo === codigo){
      cont.innerHTML = `<span class="ojo">👁</span> ${Number(total).toLocaleString("en-US")} visualizaciones`;
    }
  });
}

function relacionados(producto){
  const mismaMarca = productos.filter(p =>
    p.codigo !== producto.codigo && p.marca && p.marca === producto.marca);
  const mismaCategoria = productos.filter(p =>
    p.codigo !== producto.codigo && p.categoria === producto.categoria);
  const juntos = [...mismaMarca, ...mismaCategoria];
  const unicos = [];
  const vistos = new Set();
  juntos.forEach(p => {
    if(!vistos.has(p.codigo)){ vistos.add(p.codigo); unicos.push(p); }
  });
  return unicos.slice(0, 12);
}

// Regla clave para que la foto SIEMPRE aparezca y no parpadee:
// - Al ABRIR (inmediata) se pone la primera foto de una vez.
// - Al CAMBIAR de foto NO se borra la actual: se precarga la nueva y solo se
//   cambia cuando ya está lista. Así nunca queda un hueco en blanco.
// Se compara con dataset.src (ruta relativa) porque img.src es absoluta y
// codificada y no coincidía nunca.
function renderGaleria(inmediata){
  const img = $("#modalImg");
  const claseBase = productoActual.imagenFit === "contain" ? "ajuste-contain" : "";
  const nuevaSrc = imagenesActuales[indiceImagen];

  if(img.dataset.src !== nuevaSrc){
    img.dataset.src = nuevaSrc;
    const g = grande(nuevaSrc);
    const aplicar = () => {
      if(img.dataset.src !== nuevaSrc) return;   // el usuario ya cambió otra vez
      // Copia de GitHub; si no existe, el listener de error vuelve a la original (data-orig).
      if(g !== nuevaSrc) img.dataset.orig = nuevaSrc; else delete img.dataset.orig;
      img.src = g;
      img.className = claseBase;
      img.style.opacity = "1";
    };
    if(inmediata || !img.getAttribute("src")){
      // Abrir producto: mostrar la primera foto directamente.
      aplicar();
    } else {
      // Cambiar de foto: mantener la actual hasta que la nueva cargue.
      const pre = new Image();
      pre.onload = aplicar;
      pre.onerror = aplicar;
      pre.src = g;
      if(pre.complete && pre.naturalWidth) aplicar();
    }
  } else {
    img.className = claseBase;
    img.style.opacity = "1";
  }
  img.alt = nombreProducto(productoActual);

  // Encuadre por producto (elegido en el panel): posición y zoom de la foto.
  img.style.objectPosition = productoActual.posicionImagen || "";
  img.style.transform = productoActual.escalaImagen ? `scale(${Number(productoActual.escalaImagen)})` : "";

  const varias = imagenesActuales.length > 1;
  $("#galeriaPrev").style.display = varias ? "flex" : "none";
  $("#galeriaNext").style.display = varias ? "flex" : "none";
  $("#galeriaContador").textContent = varias
    ? `${indiceImagen + 1} / ${imagenesActuales.length}` : "";

  // Miniaturas: la versión chica (imgM, ~30 KB) en vez de la foto completa; antes esta tira
  // bajaba TODAS las fotos grandes de una vez aunque el cliente mirara solo la primera.
  $("#miniaturas").innerHTML = varias
    ? imagenesActuales.map((src, i) => `
        <button class="miniatura ${i === indiceImagen ? "activa" : ""}" type="button"
                data-miniatura="${i}" aria-label="Ver imagen ${i + 1}">
          <img ${imgMini(src)} alt="" decoding="async">
        </button>`).join("")
    : "";
}

function cambiarImagen(delta){
  if(imagenesActuales.length <= 1) return;
  indiceImagen = (indiceImagen + delta + imagenesActuales.length) % imagenesActuales.length;
  renderGaleria();
}

function renderSelectores(producto){
  // Tallas: en el apartado de entrega inmediata solo las que hay en stock;
  // en el catálogo normal todas, porque se piden por encargo.
  const tallas = tallasUnicas(modoEnCaminoActual ? producto.tallasEnCamino : tallasDisponibles(producto, modoInmediataActual));
  const selTallas = $("#selectorTallas");
  if(tallas.length){
    selTallas.hidden = false;
    selTallas.classList.remove("error");
    $("#opcionesTallas").innerHTML = tallas
      .map(t => `<button class="opcion" type="button" data-talla="${esc(t)}">${esc(t)}</button>`).join("");
    $("#tallasNota").textContent = modoEnCaminoActual
      ? "Esta talla ya viene en camino · apártela con el 50%"
      : modoInmediataActual
      ? "Disponibles ahora, listas para entrega"
      : "Bajo encargo · elija el tipo de envío abajo";
  } else {
    selTallas.hidden = true;
    $("#opcionesTallas").innerHTML = "";
  }

  // Colores — solo si el producto realmente tiene colores.
  const colores = coloresDisponibles(producto, modoInmediataActual);
  const selColores = $("#selectorColores");
  if(colores.length){
    selColores.hidden = false;
    selColores.classList.remove("error");
    $("#opcionesColores").innerHTML = colores
      .map(c => `<button class="opcion" type="button" data-color="${esc(c)}">${esc(c)}</button>`).join("");
  } else {
    selColores.hidden = true;
    $("#opcionesColores").innerHTML = "";
  }
}

function renderAcordeon(producto){
  const secciones = [];
  const descripcion = descripcionProducto(producto);

  if(descripcion){
    secciones.push({ titulo: "Descripción", cuerpo: `<p>${esc(descripcion)}</p>` });
  }

  const detalles = [];
  detalles.push(`Código: ${esc(producto.codigo)}`);
  if(producto.marca) detalles.push(`Marca: ${esc(producto.marca)}`);
  detalles.push(`Categoría: ${esc(producto.categoria)}`);
  detalles.push(modoInmediataActual ? "Entrega inmediata" : "Disponible por encargo");
  if(producto.envioRapido) detalles.push("Envío rápido");
  secciones.push({ titulo: "Detalles", cuerpo: `<ul>${detalles.map(d => `<li>${d}</li>`).join("")}</ul>` });

  const tallas = tallasUnicas(modoEnCaminoActual ? producto.tallasEnCamino : tallasDisponibles(producto, modoInmediataActual));
  if(tallas.length){
    secciones.push({
      titulo: "Tallas disponibles",
      cuerpo: `<p>${tallas.map(esc).join(" · ")}</p>` +
        (modoInmediataActual
          ? `<p>Estas son las tallas que hay físicamente ahora mismo.</p>`
          : (producto.entregaInmediata
              ? `<p>Todas se piden por encargo. Algunas tallas están disponibles para entrega inmediata.</p>`
              : ""))
    });
  }

  secciones.push({ titulo: "Condiciones de compra", cuerpo: `<ul>${POLITICAS.condiciones.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` });
  secciones.push({ titulo: "Tiempo de entrega",     cuerpo: `<ul>${POLITICAS.entrega.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` });
  secciones.push({ titulo: "Garantía",              cuerpo: `<ul>${POLITICAS.garantia.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` });

  $("#acordeon").innerHTML = secciones.map((s, i) => `
    <div class="acordeon-item ${i === 0 ? "abierto" : ""}">
      <button class="acordeon-btn" type="button">
        ${esc(s.titulo)}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </button>
      <div class="acordeon-cuerpo">${s.cuerpo}</div>
    </div>`).join("");
}

// ============================================================
// GUÍA DE TALLAS
// ============================================================

function abrirGuiaTallas(){
  if(!productoActual) return;
  const guia = guiaParaProducto(productoActual);
  if(!guia) return;

  $("#guiaTitulo").textContent = guia.titulo;
  $("#guiaNota").textContent = guia.nota;

  const guiaAviso = $("#guiaAviso");
  if(guia.aviso){
    guiaAviso.textContent = guia.aviso;
    guiaAviso.hidden = false;
  } else {
    guiaAviso.hidden = true;
  }

  const guiaImagen = $("#guiaImagen");
  if(guia.imagen){
    $("#guiaImagenFoto").src = guia.imagen.src;
    $("#guiaImagenFoto").alt = guia.imagen.alt;
    $("#guiaImagenPie").textContent = guia.imagen.pie;
    guiaImagen.hidden = false;
  } else {
    guiaImagen.hidden = true;
  }

  // Se resalta la talla que el cliente tenga seleccionada.
  const filas = guia.filas.map(fila => {
    const coincide = tallaSeleccionada &&
      fila.some(celda => String(celda).trim() === String(tallaSeleccionada).trim());
    return `<tr class="${coincide ? "destacada" : ""}">
      ${fila.map(c => `<td>${esc(c)}</td>`).join("")}
    </tr>`;
  }).join("");

  $("#guiaTabla").innerHTML = `
    <thead><tr>${guia.columnas.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${filas}</tbody>`;

  $("#guiaFondo").classList.add("activo");
}

function cerrarGuiaTallas(){
  $("#guiaFondo").classList.remove("activo");
}

$("#btnGuiaTallas").addEventListener("click", abrirGuiaTallas);
$("#guiaCerrar").addEventListener("click", cerrarGuiaTallas);
$("#guiaFondo").addEventListener("click", e => {
  if(e.target.id === "guiaFondo") cerrarGuiaTallas();
});

// ¿La URL actual corresponde a un producto? (ruta /p/CODIGO o ?producto=CODIGO).
// Si es así hubo navegación real, así que al volver usamos history.back().
function urlEsProducto(){
  return /^\/p\//.test(location.pathname) || location.search.includes("producto=");
}

function cerrarModal(sinHistorial){
  $("#modal").classList.remove("activo");
  document.body.classList.remove("en-producto");
  productoActual = null;
  // Quita el producto de la URL al cerrar (ruta /p/CODIGO o ?producto=CODIGO).
  if(!sinHistorial && (/^\/p\//.test(location.pathname) || location.search.includes("producto="))){
    try{ history.pushState({}, "", "/"); }catch(e){}
  }
}

// Botón atrás/adelante del teléfono o navegador: sincroniza la vista con la URL.
// Prioridad: producto (modal) > categoría/colección/marca > inicio.
window.addEventListener("popstate", () => {
  const p = new URLSearchParams(location.search);

  // El producto puede venir por ruta (/p/CODIGO) o, por compatibilidad, por
  // query (?producto=CODIGO).
  let codigo = p.get("producto");
  if(!codigo){
    const m = location.pathname.match(/^\/p\/([^\/]+)\/?$/);
    if(m) codigo = decodeURIComponent(m[1]);
  }
  if(codigo && buscarProducto(codigo)){
    abrirProducto(codigo, false, true);
    return;
  }
  const cerrandoProducto = $("#modal").classList.contains("activo");

  const categoria = p.get("categoria");
  const coleccion = p.get("coleccion");
  let   marca     = p.get("marca");
  const buscar    = p.get("buscar");
  const modelo    = p.get("modelo");
  // La marca puede venir por su ruta propia (/m/<slug>/), no solo por ?marca=.
  if(!marca){
    const mm = location.pathname.match(/^\/m\/([^\/]+)\/?$/);
    if(mm) marca = marcaPorSlug(decodeURIComponent(mm[1]));
  }

  // Descriptor del destino según la URL.
  let destino;
  if(categoria && CATEGORIAS.some(c => c.id === categoria)) destino = { tipo:"categoria", valor:categoria, titulo:categoria };
  else if(coleccion) destino = { tipo:"seccion", valor:coleccion, titulo:TITULOS_COLECCION[coleccion] || "Catálogo" };
  else if(marca)     destino = { tipo:"marca", valor:marca, titulo:marca };
  else if(buscar)    destino = { tipo:"busqueda", valor:buscar, titulo:`Resultados para "${buscar}"` };
  else if(modelo)    destino = { tipo:"modelo", valor:modelo, titulo:tituloModelo(modelo) };
  else               destino = { tipo:"inicio" };

  // ¿El destino es la MISMA vista que ya está montada debajo del producto?
  // Si sí, al cerrar el producto NO re-renderizamos: solo lo ocultamos y
  // restauramos la posición. Así se conserva la página, los filtros y la
  // subcategoría exactamente donde estabas (antes le devolvía a la página 1).
  const mismaVista =
    (destino.tipo === "inicio" && estadoVista === "inicio") ||
    (destino.tipo !== "inicio" && coleccionActual &&
     coleccionActual.tipo === destino.tipo && coleccionActual.valor === destino.valor);

  if(cerrandoProducto && mismaVista){
    cerrarModal(true);
    window.scrollTo({ top: scrollCatalogo, behavior: "instant" in window ? "instant" : "auto" });
    return;
  }

  if(cerrandoProducto) cerrarModal(true);

  if(destino.tipo === "categoria")   abrirColeccion("categoria", destino.valor, destino.titulo, true);
  else if(destino.tipo === "seccion") abrirColeccion("seccion", destino.valor, destino.titulo, true);
  else if(destino.tipo === "marca")   abrirColeccion("marca", destino.valor, destino.titulo, true);
  else if(destino.tipo === "modelo")  abrirColeccion("modelo", destino.valor, destino.titulo, true);
  else if(destino.tipo === "busqueda"){
    textoBusqueda = destino.valor;
    ["#buscador", "#buscadorMovil"].forEach(s => { if($(s)) $(s).value = destino.valor; });
    abrirColeccion("busqueda", destino.valor, destino.titulo, true);
  }
  else                                irInicio(true);

  // Si estábamos cerrando un producto (destino distinto), al menos restauramos
  // la posición guardada del catálogo.
  if(cerrandoProducto){
    window.scrollTo({ top: scrollCatalogo, behavior: "instant" in window ? "instant" : "auto" });
  }
});

// Enlace directo del producto actual.
// Apunta a /p/<CODIGO>, una mini-página (generada por scripts/gen-og.mjs) que lleva
// la foto del producto en sus etiquetas Open Graph para que WhatsApp/Facebook la
// muestren en el preview. Esa página redirige al instante al catálogo normal.
function urlProducto(codigo){
  // Barra final: es la URL que carga con 200 directo (sin 301). Así el enlace que
  // se comparte coincide con la canónica y no pasa por una redirección.
  return location.origin + "/p/" + encodeURIComponent(codigo) + "/";
}

// Abre el panel de compartir (WhatsApp, Facebook, Telegram, copiar, sistema).
async function compartirProducto(){
  if(!productoActual) return;
  const url = urlProducto(productoActual.codigo);
  const titulo = nombreProducto(productoActual) + " · HAUSLINE";

  // En celular: menú nativo del teléfono (WhatsApp, Instagram, etc.)
  if(navigator.share){
    try{ await navigator.share({ title: titulo, text: titulo, url }); return; }
    catch(e){ if(e && e.name === "AbortError") return; }
  }
  // En computadora / sin menú nativo: panel con opciones.
  abrirPanelCompartir(titulo, url);
}

function abrirPanelCompartir(titulo, url){
  const texto = encodeURIComponent(titulo + " ");
  const u = encodeURIComponent(url);
  $("#compartirOpciones").innerHTML = `
    <a class="compartir-op" href="https://wa.me/?text=${texto}${u}" target="_blank" rel="noopener noreferrer">
      <span class="ic wa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.1A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg></span>
      WhatsApp
    </a>
    <a class="compartir-op" href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener noreferrer">
      <span class="ic fb"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 8h2V5h-2a3 3 0 0 0-3 3v2H9v3h2v6h3v-6h2l1-3h-3V8a1 1 0 0 1 1-1z" fill="currentColor" stroke="none"/></svg></span>
      Facebook
    </a>
    <a class="compartir-op" href="https://t.me/share/url?url=${u}&text=${texto}" target="_blank" rel="noopener noreferrer">
      <span class="ic tg"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 4L3 11l5 2 2 6 3-4 4 3z"/></svg></span>
      Telegram
    </a>
    <button class="compartir-op" type="button" data-copiar="${esc(url)}">
      <span class="ic cp"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></span>
      Copiar enlace
    </button>`;
  $("#compartirFondo").classList.add("activo");
}

function cerrarPanelCompartir(){
  $("#compartirFondo").classList.remove("activo");
}

function actualizarFavModal(){
  if(!productoActual) return;
  const activo = typeof esFavorito === "function" && esFavorito(productoActual.codigo);
  const btn = $("#btnFavModal");
  btn.classList.toggle("activo", activo);
  btn.setAttribute("aria-label", activo ? "Quitar de favoritos" : "Guardar en favoritos");
}

// Valida talla y color antes de agregar al carrito o pedir por WhatsApp.
function validarSeleccion(){
  let ok = true;

  const selTallas = $("#selectorTallas");
  if(!selTallas.hidden && !tallaSeleccionada){
    selTallas.classList.add("error");
    ok = false;
  }

  const selColores = $("#selectorColores");
  if(!selColores.hidden && !colorSeleccionado){
    selColores.classList.add("error");
    ok = false;
  }

  // El tipo de envío es OBLIGATORIO en encargo (igual que la talla).
  const selEnvio = $("#selectorEnvio");
  if(selEnvio && !selEnvio.hidden && !envioSeleccionado){
    selEnvio.classList.add("error");
    ok = false;
  }

  if(!ok) mostrarAviso("Falta seleccionar una opción (talla o tipo de envío)");
  return ok;
}

function itemDesdeProducto(){
  return {
    codigo: productoActual.codigo,
    nombre: nombreProducto(productoActual),
    marca: productoActual.marca || "",
    categoria: productoActual.categoria,
    imagen: productoActual.imagen,
    talla: tallaSeleccionada,
    color: colorSeleccionado,
    precioUnitario: precioVigente(productoActual, modoInmediataActual),
    // Tipo de envío elegido (solo aplica a encargo; en inmediata se ignora).
    envio: modoInmediataActual ? "estandar" : envioSeleccionado,
    envioRapido: productoActual.envioRapido,
    // Solo cuenta como entrega inmediata si se pidió desde ese apartado.
    entregaInmediata: modoInmediataActual
  };
}

// Mensaje de WhatsApp para un solo producto (botón individual).
function pedirProductoWhatsApp(metodoPago){
  if(!productoActual) return;
  const formaPago = metodoPago === "tarjeta" ? "tarjeta" : "transferencia";

  // Producto "a consultar": se pide el precio, sin exigir talla ni abono.
  if(necesitaCotizar(productoActual)){
    let msg = "Hola HAUSLINE 👋, me interesa este producto y quisiera saber el precio:\n\n";
    msg += `CÓDIGO: ${productoActual.codigo}\n`;
    msg += `Producto: ${nombreProducto(productoActual)}\n`;
    if(productoActual.marca) msg += `Marca: ${productoActual.marca}\n`;
    if(tallaSeleccionada) msg += `Talla: ${tallaSeleccionada}\n`;
    if(colorSeleccionado) msg += `Color: ${colorSeleccionado}\n`;
    msg += `\n¿Me pasas el precio y la disponibilidad, por favor?`;
    window.open("https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg), "_blank");
    return;
  }

  if(!validarSeleccion()) return;

  // Pedido por ENCARGO: abre el formulario que crea la solicitud en el tracking
  // (con datos del cliente + cuentas de pago). La entrega inmediata sigue por WhatsApp.
  if(!modoInmediataActual && typeof abrirEncargo==="function"){
    abrirEncargo(productoActual, { talla: tallaSeleccionada, color: colorSeleccionado, cantidad: cantidadSeleccionada, envio: modoEnCaminoActual ? "estandar" : envioSeleccionado,
      enCamino: modoEnCaminoActual, llegada: modoEnCaminoActual ? (llegadasEnCamino[productoActual.codigo] || null) : null, metodo: formaPago });
    return;
  }

  // ENTREGA INMEDIATA: también al checkout (el mismo del link de pago del panel: toma el precio
  // de Entrega inmediata del catálogo), con la forma de pago elegida.
  if(modoInmediataActual){
    location.href = "/checkout/?inmediata=" + encodeURIComponent(productoActual.codigo)
      + (tallaSeleccionada ? "&talla=" + encodeURIComponent(tallaSeleccionada) : "")
      + "&cantidad=" + encodeURIComponent(cantidadSeleccionada || 1) + "&metodo=" + formaPago;
    return;
  }

  const metodo = modoInmediataActual
    ? null
    : (typeof HAUSLINE_ENVIO !== "undefined"
        ? (HAUSLINE_ENVIO[envioSeleccionado] || HAUSLINE_ENVIO.estandar) : null);
  const recargo = metodo ? (metodo.recargo || 0) : 0;
  const precio = precioVigente(productoActual, modoInmediataActual);
  const subtotal = precio * cantidadSeleccionada + recargo;

  // El encabezado y el cierre cambian según sea entrega inmediata o encargo.
  let msg = modoInmediataActual
    ? "Hola, quiero este producto de entrega inmediata en HAUSLINE:\n\n"
    : "Hola, quiero encargar este producto en HAUSLINE:\n\n";
  msg += `CÓDIGO: ${productoActual.codigo}\n`;
  msg += `Producto: ${nombreProducto(productoActual)}\n`;
  if(productoActual.marca) msg += `Marca: ${productoActual.marca}\n`;
  if(tallaSeleccionada) msg += `Talla: ${tallaSeleccionada}\n`;
  if(colorSeleccionado) msg += `Color: ${colorSeleccionado}\n`;
  msg += `Cantidad: ${cantidadSeleccionada}\n`;
  msg += `Precio unitario: ${precioUSD(precio)}\n`;
  if(metodo){
    msg += `Tipo de envío: ${metodo.etiqueta} (${metodo.dias})\n`;
    if(recargo > 0) msg += `Cargo de envío rápido: ${precioUSD(recargo)}\n`;
  }
  msg += `Subtotal: ${precioUSD(subtotal)} (${precioNIO(subtotal)})\n`;
  msg += modoInmediataActual ? "Entrega inmediata: sí\n" : "Disponible por encargo\n";

  // El abono del 50% solo se pide en los pedidos por encargo.
  if(modoInmediataActual){
    msg += `\nQuedo atento para coordinar la entrega.`;
  } else {
    const abono = Math.round(subtotal * 0.5);
    msg += `\nAbono para confirmar (50%): ${precioUSD(abono)} (${precioNIO(abono)})\n\n`;
    msg += "Quedo atento para confirmar disponibilidad y realizar el abono.";
  }

  window.open("https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg), "_blank");
}

// ============================================================
// PANELES (carrito / favoritos)
// ============================================================

// Al agregar algo se abre el carrito: el cliente ve lo que lleva y cuánto le falta para el descuento.
function verCarritoAlAgregar(){ setTimeout(() => { renderCarrito(); abrirPanel("#panelCarrito"); }, 250); }

function abrirPanel(id){
  $("#panelFondo").classList.add("activo");
  const panel = $(id);
  panel.classList.add("activo");
  panel.setAttribute("aria-hidden", "false");
  document.body.classList.add("sin-scroll");
}

function cerrarPaneles(){
  $("#panelFondo").classList.remove("activo");
  $$(".panel").forEach(p => {
    p.classList.remove("activo");
    p.setAttribute("aria-hidden", "true");
  });
  if(!$("#modal").classList.contains("activo")){
    document.body.classList.remove("sin-scroll");
  }
}

// Promociones automáticas por cantidad (de la base). Se piden una vez; al llegar se repinta el carrito.
let promosCarrito = null;
function cargarPromosCarrito(){
  if(promosCarrito !== null || typeof SUPABASE_URL === "undefined") return;
  promosCarrito = [];
  fetch(SUPABASE_URL + "rpc/promociones_activas", { method:"POST", headers:{ "Content-Type":"application/json", apikey:SUPABASE_ANON_KEY, Authorization:"Bearer " + SUPABASE_ANON_KEY }, body:"{}" })
    .then(r => r.ok ? r.json() : []).then(d => { promosCarrito = Array.isArray(d) ? d.filter(p => p.condicion_tipo === "cantidad") : []; if(promosCarrito.length) renderCarrito(); })
    .catch(() => {});
}
// La mejor promo que ya cumple el carrito y la próxima que le falta (por cantidad de productos).
function promoCarrito(unidades){
  const lista = (promosCarrito || []).slice().sort((a, b) => Number(a.condicion_valor) - Number(b.condicion_valor));
  const ok = lista.filter(p => unidades >= Number(p.condicion_valor)).pop() || null;
  const proxima = lista.find(p => unidades < Number(p.condicion_valor)) || null;
  return { ok, proxima };
}
function textoPromo(p){ return p.tipo === "porcentaje" ? `${Number(p.valor)}% OFF` : `${formatoPrecio(Number(p.valor))} de descuento`; }

function renderCarrito(){
  const items = leerCarrito();
  const cuerpo = $("#carritoCuerpo");
  const pie = $("#carritoPie");

  if(!items.length){
    cuerpo.innerHTML = `
      <div class="panel-vacio">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
        Su carrito está vacío
      </div>`;
    pie.hidden = true;
    return;
  }

  cuerpo.innerHTML = items.map(it => {
    const clave = claveVariante(it.codigo, it.talla, it.color);
    const envioTxt = (!it.entregaInmediata && it.envio === "rapido")
      ? "Envío rápido +" + formatoPrecio(recargoEnvioItem(it)) : "";
    const meta = [it.codigo, it.talla && `Talla ${it.talla}`, it.color, envioTxt]
      .filter(Boolean).join(" · ");
    return `
      <div class="linea">
        <div class="linea-img"><img ${imgMini(it.imagen)} alt="" loading="lazy"></div>
        <div class="linea-info">
          <div class="linea-nombre">${esc(it.nombre)}</div>
          <div class="linea-meta">${esc(meta)}</div>
          <div class="linea-pie">
            <div class="cantidad">
              <button type="button" data-cantidad="${esc(clave)}" data-delta="-1" aria-label="Reducir cantidad">−</button>
              <span>${it.cantidad}</span>
              <button type="button" data-cantidad="${esc(clave)}" data-delta="1" aria-label="Aumentar cantidad">+</button>
            </div>
            <span class="linea-subtotal">${formatoPrecio(subtotalItemTarjeta(it))}</span>
          </div>
          <button class="btn-quitar" type="button" data-quitar="${esc(clave)}">Eliminar</button>
        </div>
      </div>`;
  }).join("");

  // Total con tarjeta y, debajo, cuánto queda pagando con transferencia.
  cargarPromosCarrito();
  const unidades = items.reduce((n, i) => n + (Number(i.cantidad) || 1), 0);
  const { ok: promo, proxima } = promoCarrito(unidades);
  const bruto = totalCarritoTarjeta();
  const desc = promo ? (promo.tipo === "porcentaje" ? Math.round(bruto * Number(promo.valor)) / 100 : Math.min(Number(promo.valor), bruto)) : 0;
  // Total (con tarjeta) ya con la promo; debajo, el aviso del descuento por transferencia.
  $("#carritoTotal").innerHTML = (desc > 0 ? `<s class="total-antes">${formatoPrecio(bruto)}</s> ` : "") + formatoPrecio(Math.max(0, bruto - desc)) + avisoTransferencia().replace("precio-transfer", "precio-transfer en-total");
  const promoBox = $("#carritoPromo");
  if(promoBox){
    promoBox.hidden = !promo && !proxima;
    // Barrita: cuánto lleva de lo que pide la promo (llena = ya tiene el descuento).
    const meta = Number((promo || proxima || {}).condicion_valor) || 1;
    const pct = promo ? 100 : Math.max(6, Math.min(100, Math.round(unidades / meta * 100)));
    const falta = proxima ? Number(proxima.condicion_valor) - unidades : 0;
    if(promo || proxima) promoBox.innerHTML = (promo
        ? `<p class="cpr-txt">🎉 <b>${textoPromo(promo)}</b> aplicado · ahorra ${formatoPrecio(desc)}</p>`
        : proxima ? `<p class="cpr-txt">Le falta${falta === 1 ? "" : "n"} <b>${falta} producto${falta === 1 ? "" : "s"}</b> para el <b>${textoPromo(proxima)}</b></p>` : "")
      + `<div class="cpr-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${meta}" aria-valuenow="${Math.min(unidades, meta)}"><span style="width:${pct}%"></span></div>`
      + `<p class="cpr-pie"><span>${Math.min(unidades, meta)} de ${meta} productos</span><span>${textoPromo(promo || proxima)}</span></p>`;
    promoBox.classList.toggle("activa", !!promo);
  }

  // La nota del abono se adapta a lo que haya en el carrito.
  const hayEncargo = items.some(i => !i.entregaInmediata);
  const hayInmediata = items.some(i => i.entregaInmediata);
  let nota;
  if(hayEncargo && hayInmediata){
    nota = "El abono del 50% aplica solo a los productos por encargo. Los de entrega inmediata se pagan al recibir.";
  } else if(hayEncargo){
    nota = "Se confirma con un abono del 50%. El total puede variar según disponibilidad.";
  } else {
    nota = "Productos disponibles ahora. Se pagan al momento de la entrega, sin abono previo.";
  }
  // Varios productos por encargo: se envían JUNTOS cuando todos estén listos.
  const unidadesEncargo = items.filter(i => !i.entregaInmediata).reduce((s, i) => s + (Number(i.cantidad) || 1), 0);
  if(unidadesEncargo > 1) nota += " Al pedir varios productos, se envían todos juntos una vez que estén fabricados y revisados.";
  $("#carritoNota").textContent = nota;
  pie.hidden = false;
}

function renderFavoritos(){
  const favs = productosFavoritos();
  const cuerpo = $("#favoritosCuerpo");

  if(!favs.length){
    cuerpo.innerHTML = `
      <div class="panel-vacio">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>
        Todavía no tiene favoritos
      </div>`;
    return;
  }

  cuerpo.innerHTML = favs.map(p => `
    <div class="linea">
      <div class="linea-img"><img ${imgMini(p.imagen)} alt="" loading="lazy"></div>
      <div class="linea-info">
        <div class="linea-nombre">${esc(nombreProducto(p))}</div>
        <div class="linea-meta">${esc(p.codigo)} · ${esc(marcaProducto(p))}</div>
        <div class="linea-pie">
          <button class="btn-secundario" style="height:34px;margin:0;width:auto;padding:0 14px;"
                  type="button" data-codigo="${esc(p.codigo)}">Ver producto</button>
          <span class="linea-subtotal">${formatoPrecio(precioVigente(p))}</span>
        </div>
        <button class="btn-quitar" type="button" data-fav="${esc(p.codigo)}">Quitar de favoritos</button>
      </div>
    </div>`).join("");
}

// ============================================================
// EVENTOS
// ============================================================

// --- Delegación general de clics ---
document.addEventListener("click", e => {

  // Enlaces vacíos (href="#", p. ej. los productos de la vitrina de marcas): NUNCA navegan.
  // Con <base href="/">, "#" apunta a la portada: abría el producto y enseguida el enlace
  // llevaba de vuelta al inicio, así que parecía que no se abría nada.
  const enlaceVacio = e.target.closest && e.target.closest('a[href="#"]');
  if(enlaceVacio) e.preventDefault();

  // Añadir al carrito desde la tarjeta (no abre el producto).
  const btnAgregar = e.target.closest("[data-agregar]");
  if(btnAgregar){
    e.stopPropagation();
    const p = buscarProducto(btnAgregar.dataset.agregar);
    if(p){
      const r = agregarAlCarrito(itemCarritoDesde(p), 1);
      if(r && r.ok === false){
        mostrarAviso(r.motivo);
      } else {
        mostrarAviso("Agregado al carrito");
        animarContador("[data-contador-carrito]");
        btnAgregar.classList.add("ok");
        setTimeout(() => btnAgregar.classList.remove("ok"), 900);
        verCarritoAlAgregar();
      }
    }
    return;
  }

  // Encargar desde la tarjeta: abre el formulario de encargo (crea la solicitud en el tracking).
  const btnEncargar = e.target.closest("[data-encargar]");
  if(btnEncargar){
    e.stopPropagation();
    // Abre el producto para que elija talla y tipo de envío (ambos obligatorios)
    // antes de llenar el formulario de encargo.
    abrirProducto(btnEncargar.dataset.encargar);
    return;
  }

  // Cotizar por WhatsApp desde la tarjeta (producto sin precio definido).
  const btnCotizarCard = e.target.closest("[data-cotizar]");
  if(btnCotizarCard){
    e.stopPropagation();
    const p = buscarProducto(btnCotizarCard.dataset.cotizar);
    if(p) cotizarProductoWhatsApp(p);
    return;
  }

  // Abrir producto desde una tarjeta.
  // Si la tarjeta viene del apartado de entrega inmediata se abre en ese modo.
  const card = e.target.closest(".card");
  if(card && !e.target.closest("[data-fav]")){
    abrirProducto(card.dataset.codigo, card.dataset.modo === "inmediata" ? true : card.dataset.modo === "encamino" ? "encamino" : false);
    return;
  }

  // Desde el catálogo, ir a ver las unidades en entrega inmediata
  const verInmediata = e.target.closest("[data-ver-inmediata]");
  if(verInmediata){
    abrirProducto(verInmediata.dataset.verInmediata, true);
    return;
  }

  // Botón "Ver producto" (favoritos, editorial, banners)
  const verProducto = e.target.closest("[data-codigo]");
  if(verProducto && !verProducto.closest(".card")){
    cerrarPaneles();
    abrirProducto(verProducto.dataset.codigo);
    return;
  }

  // Favorito
  const fav = e.target.closest("[data-fav]");
  if(fav){
    e.stopPropagation();
    const activo = alternarFavorito(fav.dataset.fav);
    fav.classList.toggle("activo", activo);
    fav.classList.add("late");
    setTimeout(() => fav.classList.remove("late"), 360);
    mostrarAviso(activo ? "Guardado en favoritos" : "Quitado de favoritos");
    animarContador("[data-contador-favoritos]");
    if($("#panelFavoritos").classList.contains("activo")) renderFavoritos();
    if(productoActual) actualizarFavModal();
    return;
  }

  // Ir al inicio
  if(e.target.closest("[data-ir-inicio]")){
    e.preventDefault();
    irInicio();
    cerrarMenu();
    return;
  }

  // Abrir colección por categoría
  const cat = e.target.closest("[data-categoria]");
  if(cat){
    e.preventDefault();
    abrirColeccion("categoria", cat.dataset.categoria, cat.dataset.categoria);
    cerrarMenu();
    return;
  }

  // Abrir colección de un modelo (Comprar por modelo)
  const mod = e.target.closest("[data-modelo]");
  if(mod){
    e.preventDefault();
    abrirColeccion("modelo", mod.dataset.modelo, tituloModelo(mod.dataset.modelo));
    cerrarMenu();
    return;
  }

  // Abrir colección por marca
  const marca = e.target.closest("[data-marca]");
  if(marca){
    e.preventDefault();
    abrirColeccion("marca", marca.dataset.marca, marca.dataset.marca);
    cerrarMenu();
    return;
  }

  // Colecciones especiales
  const col = e.target.closest("[data-coleccion]");
  if(col){
    e.preventDefault();
    const valor = col.dataset.coleccion;
    if(valor === "marcas"){
      irInicio();
      marcarNav("coleccion", "marcas");
      const cm = $("#comprarMarca");
      const hm = cm && !cm.hidden ? cm : $("#heroMarcas");
      if(hm) hm.scrollIntoView({ behavior:"smooth", block:cm && !cm.hidden ? "start" : "center" });
      cerrarMenu();
      return;
    }
    abrirColeccion("seccion", valor, TITULOS_COLECCION[valor] || "Catálogo");
    cerrarMenu();
    cerrarPaneles();
    return;
  }

  // Paginación
  const pag = e.target.closest("[data-pagina]");
  if(pag && !pag.disabled){
    cambiarPagina(Number(pag.dataset.pagina));
    return;
  }

  // Subcategorías (Calzado/Casual/Slides, Zapatos/Ropa de Dama)
  const sub = e.target.closest("[data-subcat]");
  if(sub){
    filtroSub = sub.dataset.subcat || "";
    $$("#subcatsBarra .subchip").forEach(c => {
      const activo = (c.dataset.subcat || "") === filtroSub;
      c.classList.toggle("activo", activo);
      c.setAttribute("aria-selected", activo);
    });
    paginaActual = 1;
    renderColeccion();
    return;
  }

  // Chips de marca dentro de "Ofertas" (inicio): abre Ofertas filtrado por esa marca.
  const ofMarca = e.target.closest("[data-oferta-marca]");
  if(ofMarca){
    abrirColeccion("seccion", "ofertas", TITULOS_COLECCION.ofertas);
    filtroMarca = ofMarca.dataset.ofertaMarca;
    const sel = $("#selectMarca"); if(sel) sel.value = filtroMarca;
    renderColeccion();
    return;
  }

  // Barra "Explore" (variedad): marca, modelo/tipo, ofertas o entrega inmediata.
  const vMarca = e.target.closest("[data-var-marca]");
  const vTipo = e.target.closest("[data-var-tipo]");
  const vFiltro = e.target.closest("[data-var-filtro]");
  const vLimpiar = e.target.closest("[data-var-limpiar]");
  if(vMarca || vTipo || vFiltro || vLimpiar){
    if(vLimpiar){ filtroMarca = ""; filtroTipo = ""; filtrosActivos.clear(); }
    if(vMarca){
      const m = vMarca.dataset.varMarca;
      filtroMarca = normMarca(filtroMarca) === normMarca(m) ? "" : m;
      filtroTipo = "";
    }
    if(vTipo){ const t = vTipo.dataset.varTipo; filtroTipo = filtroTipo.toLowerCase() === t.toLowerCase() ? "" : t; }
    if(vFiltro){
      const f = vFiltro.dataset.varFiltro, ya = filtrosActivos.has(f);
      filtrosActivos.clear(); if(!ya) filtrosActivos.add(f);
    }
    const sel = $("#selectMarca"); if(sel) sel.value = filtroMarca;
    $$("[data-filtro]").forEach(c => c.classList.toggle("activo", filtrosActivos.has(c.dataset.filtro)));
    paginaActual = 1;
    renderColeccion();
    return;
  }

  // Filtros rápidos: SOLO UNO a la vez. Tocar otro cambia la selección;
  // tocar el que ya está activo lo apaga.
  const filtro = e.target.closest("[data-filtro]");
  if(filtro){
    const f = filtro.dataset.filtro;
    const yaActivo = filtrosActivos.has(f);
    filtrosActivos.clear();
    if(!yaActivo) filtrosActivos.add(f);
    // Refresca el verde de todos los chips de filtro según el estado real.
    $$("[data-filtro]").forEach(c =>
      c.classList.toggle("activo", filtrosActivos.has(c.dataset.filtro))
    );
    paginaActual = 1;
    renderColeccion();
    return;
  }

  // Banners
  const punto = e.target.closest("[data-banner-punto]");
  if(punto){ moverBannerManual(Number(punto.dataset.bannerPunto)); return; }

  const btnBanner = e.target.closest("[data-banner-codigo]");
  if(btnBanner){
    const codigo = btnBanner.dataset.bannerCodigo;
    const producto = codigo ? buscarProducto(codigo) : null;
    if(producto){ abrirProducto(producto.codigo); return; }
    const enlace = btnBanner.dataset.bannerEnlace;
    if(enlace === "#entrega-inmediata"){
      abrirColeccion("seccion", "entrega-inmediata", "Entrega inmediata");
    } else {
      abrirColeccion("categoria", "Hombre", "Hombre");
    }
    return;
  }

  // Miniaturas de la galería
  const mini = e.target.closest("[data-miniatura]");
  if(mini){
    indiceImagen = Number(mini.dataset.miniatura);
    renderGaleria();
    return;
  }

  // Tallas
  const talla = e.target.closest("[data-talla]");
  if(talla){
    $$("#opcionesTallas .opcion").forEach(b => b.classList.remove("activa"));
    talla.classList.add("activa");
    tallaSeleccionada = talla.dataset.talla;
    $("#selectorTallas").classList.remove("error");
    return;
  }

  // Colores
  const color = e.target.closest("[data-color]");
  if(color){
    $$("#opcionesColores .opcion").forEach(b => b.classList.remove("activa"));
    color.classList.add("activa");
    colorSeleccionado = color.dataset.color;
    $("#selectorColores").classList.remove("error");
    return;
  }

  // Tipo de envío (solo pedidos por encargo)
  const envio = e.target.closest("[data-envio]");
  if(envio){
    envioSeleccionado = envio.dataset.envio;
    $("#selectorEnvio").classList.remove("error");
    actualizarEnvioUI();
    return;
  }

  // Acordeón
  const acordeon = e.target.closest(".acordeon-btn");
  if(acordeon){
    acordeon.parentElement.classList.toggle("abierto");
    return;
  }

  // Cantidad en el carrito
  const btnCant = e.target.closest("[data-cantidad]");
  if(btnCant){
    cambiarCantidad(btnCant.dataset.cantidad, Number(btnCant.dataset.delta));
    renderCarrito();
    return;
  }

  // Quitar del carrito
  const quitar = e.target.closest("[data-quitar]");
  if(quitar){
    eliminarDelCarrito(quitar.dataset.quitar);
    renderCarrito();
    mostrarAviso("Producto eliminado");
    return;
  }

  // Cerrar paneles
  if(e.target.closest("[data-cerrar-panel]") || e.target.id === "panelFondo"){
    cerrarPaneles();
    return;
  }

  // Copiar enlace (panel de compartir)
  const copiar = e.target.closest("[data-copiar]");
  if(copiar){
    const url = copiar.dataset.copiar;
    (async () => {
      try{ await navigator.clipboard.writeText(url); mostrarAviso("Enlace copiado"); }
      catch(err){ prompt("Copia el enlace:", url); }
    })();
    cerrarPanelCompartir();
    return;
  }

  // Enlaces informativos del footer
  const info = e.target.closest("[data-info]");
  if(info){
    e.preventDefault();
    const clave = info.dataset.info;
    const titulos = { condiciones:"Condiciones de compra", entrega:"Tiempo de entrega", garantia:"Garantía" };
    alert(titulos[clave] + "\n\n• " + POLITICAS[clave].join("\n• "));
    return;
  }
});

// --- Menú lateral ---
function abrirMenu(){
  $("#menuLateral").classList.add("activo");
  $("#menuFondo").classList.add("activo");
  $("#menuToggle").setAttribute("aria-expanded", "true");
  document.body.classList.add("sin-scroll");
  $("#menuCerrar").focus();
}

function cerrarMenu(){
  $("#menuLateral").classList.remove("activo");
  $("#menuFondo").classList.remove("activo");
  $("#menuToggle").setAttribute("aria-expanded", "false");
  if(!$("#modal").classList.contains("activo")) document.body.classList.remove("sin-scroll");
}

$("#menuToggle").addEventListener("click", abrirMenu);
$("#menuCerrar").addEventListener("click", cerrarMenu);
$("#menuFondo").addEventListener("click", cerrarMenu);

// --- Cabecera: carrito y favoritos ---
$("#btnCarrito").addEventListener("click", () => { renderCarrito(); abrirPanel("#panelCarrito"); });
$("#btnFavoritos").addEventListener("click", () => { renderFavoritos(); abrirPanel("#panelFavoritos"); });
$("#navCarrito").addEventListener("click", () => { renderCarrito(); abrirPanel("#panelCarrito"); });
$("#navFavoritos").addEventListener("click", () => { renderFavoritos(); abrirPanel("#panelFavoritos"); });
$("#navCategorias").addEventListener("click", abrirMenu);

// --- Vista de producto ---
// "X" flotante para volver: si llegamos navegando (la URL trae ?producto=),
// usamos el historial real para regresar a donde estaba el catálogo; si se
// abrió por enlace directo, simplemente cerramos la vista.
$("#prodCerrar").addEventListener("click", () => {
  if(urlEsProducto()) history.back();
  else cerrarModal();
});
$("#galeriaPrev").addEventListener("click", () => cambiarImagen(-1));
$("#galeriaNext").addEventListener("click", () => cambiarImagen(1));

// Deslizamiento táctil en la galería
(function swipeGaleria(){
  const zona = $("#galeriaPrincipal");
  let x0 = null;
  zona.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive:true });
  zona.addEventListener("touchend", e => {
    if(x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if(Math.abs(dx) > 45) cambiarImagen(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive:true });
})();

// Cantidad en el modal
$("#cantidadMenos").addEventListener("click", () => {
  cantidadSeleccionada = Math.max(1, cantidadSeleccionada - 1);
  $("#cantidadValor").textContent = cantidadSeleccionada;
});
$("#cantidadMas").addEventListener("click", () => {
  cantidadSeleccionada++;
  $("#cantidadValor").textContent = cantidadSeleccionada;
});

// Agregar al carrito
$("#btnAgregarCarrito").addEventListener("click", () => {
  if(!productoActual || !validarSeleccion()) return;
  const r = agregarAlCarrito(itemDesdeProducto(), cantidadSeleccionada);
  if(r && r.ok === false){
    mostrarAviso(r.motivo);
  } else {
    animarContador("[data-contador-carrito]");
    mostrarAviso("Agregado al carrito");
    verCarritoAlAgregar();
  }
});

// Encargar por WhatsApp (producto individual)
$("#btnWhatsappProducto").addEventListener("click", () => pedirProductoWhatsApp("transferencia"));
{ const b = $("#btnPagarTarjeta"); if(b) b.addEventListener("click", () => pedirProductoWhatsApp("tarjeta")); }

// Favorito en el modal
$("#btnFavModal").addEventListener("click", () => {
  if(!productoActual) return;
  const activo = alternarFavorito(productoActual.codigo);
  actualizarFavModal();
  animarContador("[data-contador-favoritos]");
  mostrarAviso(activo ? "Guardado en favoritos" : "Quitado de favoritos");
  // Refresca el corazón de la tarjeta correspondiente
  $$(`[data-fav="${productoActual.codigo}"]`).forEach(b => b.classList.toggle("activo", activo));
});

// Compartir producto (enlace directo)
$("#btnCompartir").addEventListener("click", compartirProducto);

// --- Carrito: acciones del pie ---
$("#btnEnviarPedido").addEventListener("click", () => {
  // Crea un encargo (SOL) por cada ítem del carrito. Si algo falla, cae al WhatsApp normal.
  if(typeof abrirEncargoCarrito === "function") abrirEncargoCarrito(leerCarrito());
  else enviarPedidoWhatsApp();
});
$("#btnVaciarCarrito").addEventListener("click", () => {
  vaciarCarrito();
  renderCarrito();
  mostrarAviso("Carrito vaciado");
});

// ============================================================
// CONVERSOR DE MONEDA (USD ⇄ C$)
// ============================================================
function actualizarBotonesMoneda(){
  $$("[data-moneda]").forEach(b => b.classList.toggle("activo", b.dataset.moneda === (typeof monedaActual === "undefined" ? "USD" : monedaActual)));
}

// Vuelve a pintar todo lo que muestra precios, para que cambie la moneda.
function repintarPrecios(){
  renderInicio();
  actualizarAccesosOfertas();
  renderTendencias();
  if(estadoVista === "coleccion") renderColeccion();

  // Si hay un producto abierto, reabrirlo pero CONSERVANDO la selección.
  if(productoActual){
    const t = tallaSeleccionada, c = colorSeleccionado, cant = cantidadSeleccionada, env = envioSeleccionado;
    const codigo = productoActual.codigo, modo = modoEnCaminoActual ? "encamino" : modoInmediataActual;
    abrirProducto(codigo, modo, true);
    tallaSeleccionada = t; colorSeleccionado = c; cantidadSeleccionada = cant; envioSeleccionado = env;
    $("#cantidadValor").textContent = cant;
    if(t) $$("#opcionesTallas .opcion").forEach(b => b.classList.toggle("activa", b.dataset.talla === t));
    if(c) $$("#opcionesColores .opcion").forEach(b => b.classList.toggle("activa", b.dataset.color === c));
    actualizarEnvioUI();
  }

  if($("#panelCarrito").classList.contains("activo")) renderCarrito();
}

function cambiarMoneda(m){
  if(m !== "USD" && m !== "NIO") return;
  monedaActual = m;
  try{ localStorage.setItem("hausline_moneda", m); }catch(e){}
  actualizarBotonesMoneda();
  repintarPrecios();
}

$$("[data-moneda]").forEach(b => b.addEventListener("click", () => cambiarMoneda(b.dataset.moneda)));
actualizarBotonesMoneda();
// Llegó el tipo de cambio del panel (config.js): si se ven córdobas, se repintan con el nuevo.
document.addEventListener("hausline:tipo-cambio", () => { if(typeof monedaActual !== "undefined" && monedaActual === "NIO") repintarPrecios(); });

// ============================================================
// COMPARTIR (panel de escritorio) + COPIAR
// ============================================================
$("#compartirFondo")?.addEventListener("click", e => {
  if(e.target.id === "compartirFondo" || e.target.closest("[data-cerrar-compartir]")) cerrarPanelCompartir();
});

// ============================================================
// BOTÓN VOLVER ARRIBA
// ============================================================
(function volverArriba(){
  const btn = $("#volverArriba");
  if(!btn) return;
  let visible = false;
  window.addEventListener("scroll", () => {
    const debe = window.scrollY > 600;
    if(debe !== visible){
      visible = debe;
      btn.classList.toggle("visible", debe);
    }
  }, { passive:true });
  btn.addEventListener("click", () => window.scrollTo({ top:0, behavior:"smooth" }));
})();

// ============================================================
// SOLICITAR COTIZACIÓN (por WhatsApp)
// ============================================================
$("#btnCotizar")?.addEventListener("click", () => {
  const prod = ($("#cotProducto")?.value || "").trim();
  const marca = ($("#cotMarca")?.value || "").trim();
  const talla = ($("#cotTalla")?.value || "").trim();
  const cant = ($("#cotCantidad")?.value || "").trim();

  let msg = "Hola Hausline 👋\n\nQuiero solicitar una cotización.\n\n";
  msg += `Producto: ${prod}\n`;
  msg += `Marca: ${marca}\n`;
  msg += `Talla: ${talla}\n`;
  msg += `Cantidad: ${cant}\n\n`;
  msg += "Adjuntaré la fotografía o el enlace del producto en este chat.";

  window.open("https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent(msg), "_blank");
});

// --- Búsqueda ---
function manejarBusqueda(valor){
  textoBusqueda = valor;
  paginaActual = 1;
  if(!valor.trim()){
    if(coleccionActual && coleccionActual.tipo === "busqueda") irInicio();
    return;
  }
  // Si el cliente estaba viendo un producto y empieza a buscar, lo sacamos del
  // detalle y lo llevamos a los resultados (aunque debajo ya hubiera una búsqueda).
  if(document.body.classList.contains("en-producto")) cerrarModal(true);
  if(estadoVista !== "coleccion" || (coleccionActual && coleccionActual.tipo !== "busqueda")){
    // Primera búsqueda: recuerda desde qué categoría/subcategoría se está buscando
    // (para no cruzar calzado con ropa) ANTES de cambiar de vista, porque
    // abrirColeccion reinicia coleccionActual y filtroSub.
    capturarContextoBusqueda();
    // Crea UNA entrada en el historial (?buscar=...) para que, al abrir un producto
    // y cerrarlo, el "atrás" vuelva a los resultados y no al inicio.
    abrirColeccion("busqueda", valor, tituloBusqueda(valor));
  } else {
    // Ya estamos en resultados: solo actualizamos el término en la URL (sin nueva
    // entrada de historial) para que quede fresco si se comparte o se recarga.
    coleccionActual.valor = valor;
    $("#coleccionTitulo").textContent = tituloBusqueda(valor);
    renderColeccion();
    try{ history.replaceState({ coleccion:{ tipo:"busqueda", valor } }, "", "/?buscar=" + encodeURIComponent(valor)); }catch(e){}
  }
}

let busquedaTimer = null;
["#buscador", "#buscadorMovil"].forEach(sel => {
  const input = $(sel);
  if(!input) return;
  input.addEventListener("input", e => {
    const valor = e.target.value;
    // Mantiene ambos buscadores sincronizados
    ["#buscador", "#buscadorMovil"].forEach(otro => {
      if(otro !== sel && $(otro)) $(otro).value = valor;
    });
    clearTimeout(busquedaTimer);
    busquedaTimer = setTimeout(() => manejarBusqueda(valor), 220);
  });
});

// --- Filtros de la colección ---
$("#selectOrden").addEventListener("change", e => {
  ordenActual = e.target.value;
  paginaActual = 1;
  renderColeccion();
});
$("#selectMarca").addEventListener("change", e => {
  filtroMarca = e.target.value;
  filtroTipo = "";
  paginaActual = 1;
  renderColeccion();
});
$("#selectPrecio").addEventListener("change", e => {
  filtroPrecio = e.target.value;
  paginaActual = 1;
  renderColeccion();
});

// --- Teclado ---
document.addEventListener("keydown", e => {
  if(e.key === "Escape"){
    if($("#compartirFondo").classList.contains("activo")) cerrarPanelCompartir();
    else if($("#guiaFondo").classList.contains("activo")) cerrarGuiaTallas();
    else if($("#modal").classList.contains("activo")){
      if(urlEsProducto()) history.back(); else cerrarModal();
    }
    else if($$(".panel.activo").length) cerrarPaneles();
    else if($("#menuLateral").classList.contains("activo")) cerrarMenu();
  }
  if($("#modal").classList.contains("activo")){
    if(e.key === "ArrowLeft") cambiarImagen(-1);
    if(e.key === "ArrowRight") cambiarImagen(1);
  }
});

// --- Reajuste de paginación al cambiar el tamaño ---
let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if(estadoVista === "coleccion") renderColeccion();
  }, 200);
});

// --- Sincronía entre pestañas / cambios de estado ---
document.addEventListener("carrito:cambio", () => {
  if($("#panelCarrito").classList.contains("activo")) renderCarrito();
});

// ============================================================
// ARRANQUE
// ============================================================

// Ejecuta `alListo` si la función global `nombre` existe; si no (su archivo no cargó por mala
// señal), vuelve a pedir ese archivo UNA vez y la ejecuta cuando llegue. Nunca tira error.
function conScript(nombre, archivo, alListo){
  if(typeof window[nombre] === "function"){ try{ alListo(); }catch(e){} return; }
  pedirScript(archivo, function(){ if(typeof window[nombre] === "function"){ try{ alListo(); }catch(e){} } });
}
// Vuelve a pedir un archivo .js (misma versión + marca para saltar la caché rota). Llama a
// `listo` cuando llega o cuando vuelve a fallar, para que nada se quede esperando.
function pedirScript(archivo, listo){
  var previo = [].slice.call(document.scripts).find(function(s){ return (s.getAttribute("src") || "").indexOf(archivo) >= 0; });
  var src = previo ? previo.getAttribute("src") : archivo;
  var s = document.createElement("script");
  s.src = src + (src.indexOf("?") >= 0 ? "&" : "?") + "r=" + Date.now();
  s.onload = s.onerror = function(){ s.onload = s.onerror = null; listo(); };
  document.head.appendChild(s);
}

// Franja negra de arriba (todas las páginas de la tienda): el descuento por pagar con
// transferencia. Reemplaza la franja de Navidad.
// Aviso de temporada alta (retrasos por Navidad), arriba de todo. Fechas en hora de Nicaragua.
function renderAvisoTemporada(){
  const hoy = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
  if(hoy < "2026-12-07" || hoy > "2027-01-15" || document.querySelector(".aviso-temporada")) return;
  const div = document.createElement("div");
  div.className = "aviso-temporada"; div.setAttribute("role", "note");
  div.innerHTML = "<b>Temporada alta navideña:</b> algunos pedidos presentan retrasos. Gracias por su paciencia.";
  document.body.insertBefore(div, document.body.firstChild);
}
function renderFranjaPromo(){
  renderAvisoTemporada();
  if(document.querySelector(".promo-strip") || typeof HAUSLINE_TARJETA === "undefined" || !HAUSLINE_TARJETA.activo) return;
  const div = document.createElement("div");
  div.className = "promo-strip"; div.setAttribute("role", "note");
  div.innerHTML = `<b>${HAUSLINE_TARJETA.comision}% OFF</b> al pagar con transferencia`;
  document.body.insertBefore(div, document.body.firstChild);
}

function iniciar(){
  $("#anioActual").textContent = new Date().getFullYear();
  renderFranjaPromo();

  renderBanda();
  renderBanners();
  renderChips();
  renderCategoriasVisuales();
  renderInicio();
  actualizarAccesosOfertas();

  // Si carrito.js / favoritos.js no llegaron a cargar (señal mala), antes esto tiraba un error y
  // la tienda no terminaba de arrancar. Ahora arranca igual y se vuelven a pedir una vez.
  conScript("actualizarContadorCarrito", "carrito.js", function(){ actualizarContadorCarrito(); });
  conScript("actualizarContadorFavoritos", "favoritos.js", function(){ actualizarContadorFavoritos(); });

  // Ruta real del producto (/p/CODIGO): es una página indexable propia, así que
  // se abre SIEMPRE (también al recargar) manteniendo la URL /p/CODIGO. Dejamos
  // "/" (inicio) como base en el historial para que la "X" vuelva al catálogo y
  // no se salga del sitio ni del navegador de WhatsApp.
  const rutaProd = location.pathname.match(/^\/p\/([^\/]+)\/?$/);
  const codRuta = rutaProd ? decodeURIComponent(rutaProd[1]) : null;
  if(codRuta && buscarProducto(codRuta)){
    try{
      history.replaceState({}, "", "/");
      history.pushState({ producto: codRuta }, "", "/p/" + encodeURIComponent(codRuta) + "/");
    }catch(e){}
    abrirProducto(codRuta, false, true);
  } else {
    // Compatibilidad: enlace directo con ?producto=CODIGO (links viejos).
    // PERO si es una RECARGA (F5), no lo reabre: limpia la URL y muestra el inicio.
    const directo = new URLSearchParams(location.search).get("producto");
    if(directo && buscarProducto(directo)){
      let esRecarga = false;
      try{
        const nav = performance.getEntriesByType("navigation")[0];
        if(nav) esRecarga = nav.type === "reload";
        else if(performance.navigation) esRecarga = performance.navigation.type === 1;
      }catch(e){}

      if(esRecarga){
        try{ history.replaceState({}, "", location.pathname); }catch(e){}
      } else {
        const productoURL = location.pathname + location.search;
        try{
          history.replaceState({}, "", "/");
          history.pushState({}, "", productoURL);
        }catch(e){}
        abrirProducto(directo, false, true);
      }
    }
  }

  // Enlace directo a una categoría / colección / marca (?categoria=Ropa, etc.).
  // A diferencia de ?producto=, aquí SÍ se respeta al recargar: entrar a "Ropa"
  // y refrescar debe seguir mostrando Ropa. sinHistorial=true para no duplicar
  // la entrada del historial que ya puso el navegador al cargar el link.
  const params = new URLSearchParams(location.search);
  const catURL = params.get("categoria");
  const colURL = params.get("coleccion");
  const marURL = params.get("marca");
  const busURL = params.get("buscar");
  // Ruta propia de marca (/m/<slug>/): página indexable con preview al compartir.
  // Igual que /p/CODIGO/, se abre SIEMPRE (también al recargar) sin tocar la URL.
  const rutaMarca = location.pathname.match(/^\/m\/([^\/]+)\/?$/);
  const marcaRuta = rutaMarca ? marcaPorSlug(decodeURIComponent(rutaMarca[1])) : null;
  if(marcaRuta){
    abrirColeccion("marca", marcaRuta, marcaRuta, true);
  } else if(catURL && CATEGORIAS.some(c => c.id === catURL)){
    abrirColeccion("categoria", catURL, catURL, true);
  } else if(colURL && colURL !== "marcas"){
    abrirColeccion("seccion", colURL, TITULOS_COLECCION[colURL] || "Catálogo", true);
  } else if(marURL){
    abrirColeccion("marca", marURL, marURL, true);
  } else if(busURL){
    textoBusqueda = busURL;
    ["#buscador", "#buscadorMovil"].forEach(s => { if($(s)) $(s).value = busURL; });
    abrirColeccion("busqueda", busURL, `Resultados para "${busURL}"`, true);
  }

  // Secciones nuevas y contador real (cuando lleguen las vistas de Supabase).
  renderInstagram();
  renderTiktok();
  document.addEventListener("vistas:listas", () => {
    renderTendencias();
    renderMasVendidos();
  });
  renderTendencias();
  renderMasVendidos();

  console.log(`HAUSLINE · ${productos.length} productos · ${marcasCatalogo.length} marcas`);
}

// Archivos que la tienda necesita ANTES de arrancar (una función de cada uno → su archivo).
// Con mala señal alguno no llega y antes salían errores como "productos is not defined",
// "monedaActual is not defined" o "esFavorito is not defined", y la tienda quedaba a medias.
// Ahora se vuelven a pedir (en orden, una vez) y la tienda arranca cuando llegan.
const SCRIPTS_REQUERIDOS = [
  ["formatearMoneda", "config.js"],
  ["normalizarProducto", "productos.js"],
  ["leerVistos", "favoritos.js"],
  ["actualizarContadorCarrito", "carrito.js"]
];
(function arrancar(){
  const faltan = SCRIPTS_REQUERIDOS.filter(r => typeof window[r[0]] !== "function").map(r => r[1]);
  if(!faltan.length) return iniciar();
  let i = 0;
  (function siguiente(){
    if(i < faltan.length) return pedirScript(faltan[i++], siguiente);
    actualizarBotonesMoneda();
    iniciar();
    // catalogo-remoto.js ya corrió sin productos (y no hizo nada): ahora sí suma los del admin.
    if(faltan.includes("productos.js") && typeof cargarProductosDelPanel === "function") cargarProductosDelPanel();
  })();
})();

// ============================================================
// BLOQUEO DE ZOOM (pellizco / doble-toque)
// El viewport ya pone user-scalable=no y el CSS touch-action:manipulation
// quita el doble-toque; iOS Safari ignora esos, así que además cancelamos
// los gestos de pellizco. El scroll y los swipes de la galería no se afectan.
// ============================================================
["gesturestart", "gesturechange", "gestureend"].forEach(ev =>
  document.addEventListener(ev, e => e.preventDefault(), { passive: false })
);
