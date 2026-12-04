// ============================================================
//   GENERADOR DE MINI-PÁGINAS PARA COMPARTIR (Open Graph)
// ------------------------------------------------------------
//   Crea una página por producto en /p/<CODIGO>/index.html con
//   la FOTO, nombre y precio del producto en las etiquetas
//   Open Graph. Eso es lo que WhatsApp/Facebook leen al pegar
//   el enlace, así el preview muestra el producto (no el logo).
//
//   La página redirige al instante al catálogo normal
//   (/?producto=CODIGO), así que para la persona no cambia nada.
//
//   USO:  node scripts/gen-og.mjs
//   Correlo cada vez que agregues o cambies productos.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITIO = 'https://hauslineshopni.es'
const HERO = `${SITIO}/hero-hausline.png` // respaldo si el producto no tiene foto

// --- Cargar el catálogo real desde productos.js (misma fuente que el sitio) ---
const codigoFuente = fs.readFileSync(path.join(raiz, 'productos.js'), 'utf8')
const sandbox = { window: {}, document: { createElement: () => ({}) }, console, Date, Set, Number, String, Math, Array, Object, JSON }
vm.createContext(sandbox)
vm.runInContext(`${codigoFuente}\nthis.__data = { productos, nombreProducto, descripcionProducto, precioVigente, marcaProducto, normalizarProducto, buscarProducto, necesitaCotizar, ofertaDe }`, sandbox)
const { productos, nombreProducto, descripcionProducto, precioVigente, marcaProducto, normalizarProducto, buscarProducto, necesitaCotizar, ofertaDe } = sandbox.__data
const codigosBase = new Set(productos.map((p) => String(p.codigo).toUpperCase()))

// --- Sumar los productos AGREGADOS DESDE EL PANEL (Supabase · catalogo_web) ---
// El panel guarda en Supabase, no en productos.js, así que esos productos nuevos
// no tenían preview. Aquí los traemos y los mezclamos igual que catalogo-remoto.js
// hace en el sitio, para que TODOS (los del código y los del panel) tengan su /p.
const CATALOGO_PANEL = {
  url: 'https://xgdijumnmaqfirmckugw.supabase.co',
  key: 'sb_publishable_NwpQth6G3qhpvtnRan3Xfg_8EqPM4Pw'
}
// La base de datos entrega como mucho 1000 filas por pedido: se piden por páginas.
async function traerTodoPanel(query) {
  let todo = []
  for (let desde = 0; ; desde += 1000) {
    const r = await fetch(`${CATALOGO_PANEL.url}/rest/v1/catalogo_web?${query}&offset=${desde}&limit=1000`,
      { headers: { apikey: CATALOGO_PANEL.key, Authorization: 'Bearer ' + CATALOGO_PANEL.key } })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const pag = await r.json()
    if (!Array.isArray(pag)) throw new Error('respuesta rara')
    todo = todo.concat(pag)
    if (pag.length < 1000) return todo
  }
}
try {
  const filas = await traerTodoPanel('select=codigo,datos&activo=eq.true&or=(datos->>borrador.is.null,datos->>borrador.neq.true)&order=created_at.asc,codigo.asc')
  {
    let agregados = 0
    if (Array.isArray(filas)) {
      for (const fila of filas) {
        const datos = fila && fila.datos ? fila.datos : null
        if (!datos || !datos.codigo) continue
        const existente = buscarProducto(datos.codigo)
        if (existente) {
          // Edición desde el panel: reemplaza conservando su posición.
          const i = productos.indexOf(existente)
          if (i >= 0) productos[i] = normalizarProducto(datos, existente.orden)
        } else {
          // Producto nuevo (solo en el panel): se agrega al final.
          productos.push(normalizarProducto(datos, productos.length))
        }
        agregados++
      }
    }
    console.log(`✓ Panel (Supabase): ${agregados} producto(s) leídos`)
  }
} catch (e) {
  console.log(`⚠ Panel (Supabase) no disponible (${e.message}); se generan solo los de productos.js`)
}

// --- Reseñas aprobadas (Supabase · proyecto de pedidos, tabla resenas) ---
// Solo las aprobadas son visibles con la llave pública (RLS). Se agrupan por producto
// para poner aggregateRating + review en el JSON-LD: son las estrellas que Google
// puede mostrar debajo del producto en los resultados de búsqueda.
const RESENAS = {
  url: 'https://epslwaxjemlysqtubbfu.supabase.co',
  key: 'sb_publishable_bASR2lpLTORx-1pWbwvgiQ_fsjAuX2r'
}
const resenasPorProducto = new Map()
try {
  const r = await fetch(
    `${RESENAS.url}/rest/v1/resenas?select=producto_codigo,cliente_nombre,estrellas,comentario,created_at&aprobada=eq.true&producto_codigo=not.is.null&order=created_at.desc`,
    { headers: { apikey: RESENAS.key, Authorization: 'Bearer ' + RESENAS.key } }
  )
  if (r.ok) {
    const filas = await r.json()
    for (const f of Array.isArray(filas) ? filas : []) {
      const c = String(f.producto_codigo || '').trim().toUpperCase()
      if (!c || !(f.estrellas >= 1 && f.estrellas <= 5)) continue
      if (!resenasPorProducto.has(c)) resenasPorProducto.set(c, [])
      resenasPorProducto.get(c).push(f)
    }
    console.log(`✓ Reseñas: ${resenasPorProducto.size} producto(s) con reseñas aprobadas`)
  } else {
    console.log(`⚠ Reseñas respondió ${r.status}; páginas sin estrellas`)
  }
} catch (e) {
  console.log(`⚠ Reseñas no disponibles (${e.message}); páginas sin estrellas`)
}

// --- Utilidades ---
const escaparHtml = (texto) => String(texto ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// Convierte "imgP/ZAPATOS MEN/.../1.jpeg" en URL absoluta y bien codificada.
// Si ya es una URL absoluta (productos del panel, alojados en Supabase Storage),
// se devuelve tal cual: ya viene lista y no lleva el dominio del sitio delante.
const urlImagen = (relativa) => {
  if (!relativa) return HERO
  if (/^https?:\/\//i.test(relativa)) return relativa
  const limpia = String(relativa).replace(/^\.?\//, '')
  return `${SITIO}/${limpia.split('/').map(encodeURIComponent).join('/')}`
}

const recortar = (texto, max = 160) => {
  const t = String(texto || '').replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

// WhatsApp solo previsualiza jpg/jpeg/png con fiabilidad. Para webp/avif/jfif
// buscamos una versión .jpg al lado (creada con scripts/convert-jpg.mjs). Si no
// hay ninguna imagen usable, se usa el logo como respaldo.
const FORMATOS_OK = new Set(['jpg', 'jpeg', 'png'])
const formatoSoportado = (ruta) => FORMATOS_OK.has(String(ruta || '').split('.').pop().toLowerCase())

// Devuelve la ruta de imagen que sí sirve para el preview, o null.
const imagenParaPreview = (relativa) => {
  if (!relativa) return null
  // URL absoluta (panel/Supabase): sirve si es jpg/jpeg/png; no hay archivo local
  // que revisar, se confía en la extensión (el panel sube en .jpg).
  if (/^https?:\/\//i.test(relativa)) return formatoSoportado(relativa) ? relativa : null
  if (formatoSoportado(relativa)) return relativa
  const jpg = relativa.replace(/\.[^.]+$/, '.jpg')
  return fs.existsSync(path.join(raiz, jpg)) ? jpg : null
}

// index.html completo = la TIENDA funcional. Lo usamos como base de cada
// /p/CODIGO para que la página SEA la tienda real abierta en ese producto
// (tallas seleccionables, tipo de envío, "Encargar" → tracking, carrito…), y
// solo le cambiamos el <head> a los datos del producto para que Google la
// indexe. app.js detecta la ruta /p/CODIGO al cargar y abre el producto.
const INDEX_HTML = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8')

// PRECIO CON TARJETA (Pocket): es el precio grande que ve el cliente en la página, así que es
// el que va en los datos para Google/Meta (si no coincide con la página, rechazan el producto).
// La comisión se lee de config.js (HAUSLINE_TARJETA.comision) para no tenerla en dos lugares.
const CONFIG_JS = fs.readFileSync(path.join(raiz, 'config.js'), 'utf8')
const COMISION_TARJETA = (() => {
  const m = CONFIG_JS.match(/HAUSLINE_TARJETA\s*=\s*\{[^}]*activo\s*:\s*(true|false)[^}]*comision\s*:\s*([\d.]+)/)
  return m && m[1] === 'true' ? Number(m[2]) : 0
})()
const precioTarjeta = (usd) => {
  const n = Number(usd) || 0
  if (!(COMISION_TARJETA > 0) || n <= 0) return Math.round(n * 100) / 100
  return Math.ceil(Math.round(n / (1 - COMISION_TARJETA / 100) * 100) / 100)
}

const paginaProducto = (producto) => {
  const codigo = String(producto.codigo)
  const nombreBase = nombreProducto(producto)
  const nombre = `${nombreBase} · HAUSLINE`
  const marca = marcaProducto(producto)
  const cotizar = typeof necesitaCotizar === 'function' ? necesitaCotizar(producto) : !(Number(producto.precio) > 0)
  const precio = precioVigente(producto, false)
  const descripcion = recortar(descripcionProducto(producto) || `${marca} · Envíos a toda Nicaragua`)

  // La página vive en /p/CODIGO/ y es su propia canónica (indexable). El GitHub
  // Pages sirve el index.html de la carpeta con 200 SOLO con la barra final; sin
  // ella hace 301 a la versión con barra (eso es lo que Google marcaba como
  // "Página con redirección"). Por eso la canónica lleva la barra final.
  const canonica = `${SITIO}/p/${encodeURIComponent(codigo)}/`

  // Imagen para el preview de WhatsApp/Facebook (jpg/png segura).
  const relPreview = imagenParaPreview(producto.imagen)
  const imagenOg = relPreview ? urlImagen(relPreview) : HERO
  const fotos = (Array.isArray(producto.imagenes) && producto.imagenes.length ? producto.imagenes : [producto.imagen])
    .filter(Boolean).map(urlImagen)
  const galeria = fotos.length ? fotos : [imagenOg]

  // --- Datos estructurados (Schema.org Product) para Google ---
  const productoLd = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: nombreBase,
    image: galeria,
    description: descripcion,
    sku: codigo,
    brand: { '@type': 'Brand', name: marca || 'HAUSLINE' },
    url: canonica,
  }
  if (!cotizar && precio > 0) {
    productoLd.offers = {
      '@type': 'Offer',
      priceCurrency: 'USD',
      price: precioTarjeta(precio).toFixed(2),
      availability: 'https://schema.org/InStock',
      url: canonica,
      seller: { '@type': 'Organization', name: 'HAUSLINE' },
      // Google Merchant listings: política de devoluciones y envío (Search Console los pedía).
      // Ventas por encargo = finales (terminos.html §6): no se aceptan devoluciones.
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'NI',
        returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
      },
      // Envío dentro de Nicaragua: el traslado internacional va incluido; la entrega local cuesta
      // hasta US$ 8 (delivery en Managua; bus a departamentos es menos). Tiempos del envío estándar:
      // 4-5 días de preparación + tránsito = 20 a 25 días (config.js HAUSLINE_ENVIO.estandar).
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', maxValue: '8.00', currency: 'USD' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'NI' },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 4, maxValue: 5, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 16, maxValue: 20, unitCode: 'DAY' },
        },
      },
    }
  }
  const resenas = resenasPorProducto.get(codigo.trim().toUpperCase()) || []
  if (resenas.length) {
    const promedio = resenas.reduce((t, r) => t + Number(r.estrellas), 0) / resenas.length
    productoLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: promedio.toFixed(1),
      reviewCount: resenas.length,
      bestRating: '5',
      worstRating: '1',
    }
    productoLd.review = resenas.slice(0, 5).map((r) => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: String(r.cliente_nombre || 'Cliente HAUSLINE').trim() },
      datePublished: String(r.created_at || '').slice(0, 10),
      reviewRating: { '@type': 'Rating', ratingValue: String(r.estrellas), bestRating: '5', worstRating: '1' },
      ...(r.comentario ? { reviewBody: String(r.comentario).trim() } : {}),
    }))
  }
  const jsonLd = JSON.stringify(productoLd).replace(/</g, '\\u003c')

  const esc = escaparHtml
  // Partimos del index.html real y le ponemos el <head> específico del producto.
  let html = INDEX_HTML
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(nombre)}</title>`)
  html = html.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(descripcion)}">`)
  html = html.replace(/<meta property="og:type"[^>]*>/, `<meta property="og:type" content="product">`)
  html = html.replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(nombre)}">`)
  html = html.replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(descripcion)}">`)
  html = html.replace(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(imagenOg)}">`)
  html = html.replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(canonica)}">`)
  html = html.replace(/<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(nombre)}">`)
  html = html.replace(/<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(imagenOg)}">`)
  // La canónica del producto REEMPLAZA a la que trae index.html (que apunta a la
  // home). Si solo la agregáramos, la página quedaría con DOS <link canonical>
  // (home + producto) y Google, ante el conflicto, trata el producto como
  // duplicado de la home y no lo indexa. Por eso se sustituye, no se añade.
  html = html.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(canonica)}">`)
  // CONTENIDO ÚNICO por producto (clave para SEO): el index.html trae un
  // <h1 class="solo-lectores"> genérico igual en todas las páginas, así que Google veía
  // /p/CODIGO como DUPLICADO de la home y elegía otra canónica. Acá lo reemplazamos por el
  // nombre + descripción + precio reales del producto (invisible para el usuario, legible
  // para Google), para que cada página tenga contenido propio y se indexe con su canónica.
  const precioTxt = (!cotizar && precio > 0) ? `Precio: $${precioTarjeta(precio)} USD con tarjeta o $${precio} USD con transferencia.` : 'Precio a consultar por WhatsApp.'
  const seoBloque = `<h1 class="solo-lectores">${esc(nombreBase)}${marca ? ` — ${esc(marca)}` : ''}</h1>`
    + `<section class="solo-lectores"><p>${esc(descripcion)}</p><p>Código ${esc(codigo)}. ${esc(precioTxt)} ${marca ? esc(marca) + '. ' : ''}HAUSLINE · King of Shoes. Envíos a toda Nicaragua y al mundo.</p></section>`
  html = html.replace(/<h1 class="solo-lectores">[\s\S]*?<\/h1>/, seoBloque)
  // Etiquetas de producto (Open Graph / Meta): mismo id, precio y disponibilidad que el catálogo.
  const ogProducto = (!cotizar && precio > 0)
    ? `<meta property="product:retailer_item_id" content="${esc(codigo)}">\n<meta property="product:price:amount" content="${precioTarjeta(precio).toFixed(2)}">\n<meta property="product:price:currency" content="USD">\n<meta property="product:availability" content="in stock">\n<meta property="product:condition" content="new">\n<meta property="product:brand" content="${esc(marca || 'HAUSLINE')}">\n`
    : ''
  // JSON-LD Product justo antes de cerrar el <head>.
  html = html.replace(/<\/head>/, `${ogProducto}<script type="application/ld+json">${jsonLd}</script>\n</head>`)
  // Venta libre: la página existe (preview con foto en WhatsApp) pero Google no la indexa.
  if (producto.ventaLibre === true) html = html.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow">')
  return html
}

// --- Generar ---
const salida = path.join(raiz, 'p')
fs.rmSync(salida, { recursive: true, force: true })
fs.mkdirSync(salida, { recursive: true })

let generadas = 0
let respaldoLogo = 0
const codigosGenerados = []
for (const producto of productos) {
  if (!producto.codigo) continue
  const carpeta = path.join(salida, String(producto.codigo))
  fs.mkdirSync(carpeta, { recursive: true })
  fs.writeFileSync(path.join(carpeta, 'index.html'), paginaProducto(producto), 'utf8')
  if (!imagenParaPreview(producto.imagen)) respaldoLogo++
  if (producto.ventaLibre !== true) codigosGenerados.push(String(producto.codigo)) // sitemap: sin ventas libres
  generadas++
}

console.log(`✓ ${generadas} páginas generadas en /p/ (${generadas - codigosGenerados.length} de venta libre, fuera del sitemap)`)
if (respaldoLogo) console.log(`⚠ ${respaldoLogo} producto(s) con foto en webp/avif/jfif usan el logo como respaldo (WhatsApp no previsualiza esos formatos).`)

// --- Sitemap: apunta a las páginas REALES /p/CODIGO (no a ?producto=) ---
// Se regenera aquí para que SIEMPRE coincida con las páginas creadas arriba.
// Antes el sitemap listaba URLs ?producto= (JavaScript) que Google no indexaba.
const hoy = new Date().toISOString().slice(0, 10)
const urlSitemap = (loc, prioridad) =>
  `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${hoy}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${prioridad}</priority>\n  </url>`
const entradas = [urlSitemap(`${SITIO}/`, '1.0')]
// Páginas fijas de confianza/agentes (además del catálogo). Las que son CARPETAS
// llevan barra final: /about sin barra hace 301 a /about/ en GitHub Pages y Google
// lo marcaría como "Página con redirección". Los .html son archivos (sin barra).
for (const loc of [`${SITIO}/about/`, `${SITIO}/contact/`, `${SITIO}/devoluciones/`, `${SITIO}/privacy/`, `${SITIO}/privacidad.html`, `${SITIO}/terminos.html`]) {
  entradas.push(urlSitemap(loc, '0.5'))
}
for (const codigo of codigosGenerados) {
  // Barra final: la URL que devuelve 200 en GitHub Pages (sin ella hay 301). Así
  // el sitemap no lista URLs que redirigen y Google puede indexarlas.
  const loc = `${SITIO}/p/${codigo.split('/').map(encodeURIComponent).join('/')}/`
  entradas.push(urlSitemap(loc, '0.8'))
}
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entradas.join('\n')}\n</urlset>\n`
fs.writeFileSync(path.join(raiz, 'sitemap.xml'), sitemap, 'utf8')
console.log(`✓ sitemap.xml regenerado con ${codigosGenerados.length} productos (URLs /p/)`)

// --- CATÁLOGO DE PRODUCTOS para Meta (Commerce Manager) y Google (Merchant Center) ---
// feed/productos.xml en formato RSS 2.0 de Google Merchant (Meta lo acepta igual). Se carga UNA
// vez en cada plataforma como "fuente de datos programada" con esta URL y se actualiza sola:
//   https://hauslineshopni.es/feed/productos.xml
// id = código = content_ids del Píxel. Marca y nombre REALES (el dueño decidió que entran todos
// los productos, 2026-12-03). Precio = con tarjeta (el de la página); si hay
// oferta va como sale_price. Fuera: cotizar, venta libre, sin precio y los desactivados en el panel.
try {
  let inactivos = new Set()
  try { inactivos = new Set((await traerTodoPanel('select=codigo&activo=eq.false&order=codigo.asc')).map((f) => String(f.codigo).toUpperCase())) } catch { /* sin esto, todos cuentan como activos */ }
  const xml = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const categoriaGoogle = (p) => {
    const c = String(p.categoria || '').toLowerCase(), s = String(p.subcategoria || '').toLowerCase()
    if (c.includes('zapato') || s.includes('calzado') || s.includes('zapato') || s.includes('slide')) return 'Apparel & Accessories > Shoes'
    if (c.includes('ropa') || s.includes('ropa') || s.includes('camiseta') || s.includes('short') || s.includes('jacket')) return 'Apparel & Accessories > Clothing'
    if (s.includes('bolso') || s.includes('cartera') || s.includes('mochila') || s.includes('maleta')) return 'Apparel & Accessories > Handbags, Wallets & Cases'
    if (c.includes('decor')) return 'Home & Garden > Decor'
    return 'Apparel & Accessories'
  }
  const items = []
  for (const p of productos) {
    const codigo = String(p.codigo || '').trim()
    if (!codigo || p.ventaLibre === true || p.borrador === true || inactivos.has(codigo.toUpperCase())) continue
    const cotizar = typeof necesitaCotizar === 'function' ? necesitaCotizar(p) : !(Number(p.precio) > 0)
    const vigente = precioVigente(p, false), base = Number(p.precio) || 0
    if (cotizar || !(vigente > 0)) continue
    const fotos = (Array.isArray(p.imagenes) && p.imagenes.length ? p.imagenes : [p.imagen]).filter(Boolean)
    const aceptada = (f) => /\.(jpe?g|png|webp)(\?|$)/i.test(String(f))
    // Sin jpg/png/webp (solo jfif/avif): la miniatura webp que genera gen-miniaturas.mjs en imgM/.
    const miniatura = (f) => (/^https?:\/\//i.test(f) ? null : 'imgM/' + String(f).replace(/^\.?\/?imgP\//, '').replace(/\.[^./]+$/, '.webp'))
    const principal = imagenParaPreview(p.imagen) || fotos.find((f) => /\.(jpe?g|png)(\?|$)/i.test(String(f))) || fotos.find(aceptada) || (fotos[0] && miniatura(fotos[0]))
    if (!principal) continue
    const extras = fotos.filter((f) => f !== principal && aceptada(f)).slice(0, 10).map(urlImagen)
    const enOferta = base > vigente + 0.009
    const link = `${SITIO}/p/${codigo.split('/').map(encodeURIComponent).join('/')}/`
    const tipo = [p.categoria, p.subcategoria].filter(Boolean).join(' > ')
    const marcaReal = String(marcaProducto(p) || 'HAUSLINE').trim()
    let titulo = String(nombreProducto(p) || '').trim()
    if (p.modelo && (!titulo || titulo.toLowerCase() === marcaReal.toLowerCase())) titulo = `${marcaReal} ${p.modelo}`.trim()
    // Si sigue siendo solo la marca (sin modelo), se le suma el tipo y el código para que no se repita.
    if (titulo.toLowerCase() === marcaReal.toLowerCase()) titulo = [marcaReal, p.subcategoria || p.categoria, codigo].filter(Boolean).join(' ')
    titulo = recortar(titulo || codigo, 150)
    const descripcion = recortar(descripcionProducto(p) || `${titulo}. Envíos a toda Nicaragua.`, 5000)
    const genero = String(p.categoria || '').toLowerCase() === 'dama' ? 'female' : null
    items.push([
      '    <item>',
      `      <g:id>${xml(codigo)}</g:id>`,
      `      <g:title>${xml(titulo)}</g:title>`,
      `      <g:description>${xml(descripcion)}</g:description>`,
      `      <g:link>${xml(link)}</g:link>`,
      `      <g:image_link>${xml(urlImagen(principal))}</g:image_link>`,
      ...extras.map((u) => `      <g:additional_image_link>${xml(u)}</g:additional_image_link>`),
      '      <g:availability>in stock</g:availability>',
      '      <g:condition>new</g:condition>',
      `      <g:price>${precioTarjeta(enOferta ? base : vigente).toFixed(2)} USD</g:price>`,
      ...(enOferta ? [`      <g:sale_price>${precioTarjeta(vigente).toFixed(2)} USD</g:sale_price>`] : []),
      `      <g:brand>${xml(marcaReal)}</g:brand>`,
      '      <g:identifier_exists>no</g:identifier_exists>',
      `      <g:google_product_category>${xml(categoriaGoogle(p))}</g:google_product_category>`,
      ...(tipo ? [`      <g:product_type>${xml(tipo)}</g:product_type>`] : []),
      ...(genero ? [`      <g:gender>${genero}</g:gender>`, '      <g:age_group>adult</g:age_group>'] : []),
      ...(p.entregaInmediata ? ['      <g:custom_label_0>Entrega inmediata</g:custom_label_0>'] : ['      <g:custom_label_0>Por encargo</g:custom_label_0>']),
      ...(enOferta ? ['      <g:custom_label_1>Oferta</g:custom_label_1>'] : []),
      '    </item>',
    ].join('\n'))
  }
  const feed = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n    <title>HAUSLINE · King of Shoes</title>\n    <link>${SITIO}/</link>\n    <description>Catálogo de productos de HAUSLINE (Nicaragua)</description>\n${items.join('\n')}\n  </channel>\n</rss>\n`
  if (items.length) {
    fs.mkdirSync(path.join(raiz, 'feed'), { recursive: true })
    fs.writeFileSync(path.join(raiz, 'feed', 'productos.xml'), feed, 'utf8')
    console.log(`✓ feed/productos.xml: ${items.length} productos para Meta y Google`)
  } else console.warn('⚠ Catálogo de productos: 0 productos, se deja el anterior.')
} catch (e) {
  console.warn('⚠ Catálogo de productos no actualizado:', e?.message || e)
}

// --- RESPALDO DEL CATÁLOGO (para que la tienda nunca se quede sin productos) ---
// Copia de catalogo_web servida desde el mismo sitio (GitHub Pages / CDN). Si Supabase está
// lento o caído, catalogo-remoto.js usa este archivo. Solo se reemplaza con una respuesta
// buena (nunca con un error o una lista vacía). Se actualiza cada 15 min con el workflow.
try {
  // Lo mismo que baja la tienda: todo menos los borradores (esos se agregan solo si tapan
  // un producto de productos.js, con el código y nada más).
  const filas = await traerTodoPanel('select=codigo,datos,activo&or=(datos->>borrador.is.null,datos->>borrador.neq.true)&order=created_at.asc,codigo.asc')
  const borr = (await traerTodoPanel('select=codigo,activo&datos->>borrador=eq.true&order=codigo.asc'))
    .filter((f) => codigosBase.has(String(f.codigo).toUpperCase()))
  filas.push(...borr.map((f) => ({ codigo: f.codigo, activo: f.activo, datos: { codigo: f.codigo, borrador: true } })))
  if (Array.isArray(filas) && filas.length) {
    fs.writeFileSync(path.join(raiz, 'catalogo-respaldo.json'), JSON.stringify(filas), 'utf8')
    console.log(`✓ catalogo-respaldo.json: ${filas.length} productos del panel`)
  } else console.warn('⚠ Respaldo del catálogo: Supabase no respondió bien, se deja el anterior.')
} catch (e) {
  console.warn('⚠ Respaldo del catálogo no actualizado:', e?.message || e)
}
