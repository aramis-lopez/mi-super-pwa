/* Service worker: guarda la app en caché para que abra sin conexión.
   Cambia VERSION cada vez que publiques cambios. */
const VERSION = 'misuper-v3';
const ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './widgets/misuper-template.json',
  './widgets/misuper-data.json',
];

// Widget de Windows: los datos que muestra los publica la página (js/app.js)
// en esta caché. Va aparte para que no se borre al cambiar de VERSION.
// El nombre y la clave deben coincidir con los de app.js.
const CACHE_WIDGET = 'misuper-widget';
const CLAVE_WIDGET = './widget-datos.json';
const TAG_WIDGET = 'misuper';   // = widgets[].tag en manifest.webmanifest

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== VERSION && k !== CACHE_WIDGET).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .then(actualizarWidgets) // evita widgets vacíos tras actualizar el service worker
  );
});

// Caché primero y actualización en segundo plano (stale-while-revalidate)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const res = await network;
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('./index.html');
      return Response.error();
    })
  );
});

/* ---------- Widget de Windows 11 (panel de widgets) ----------
   El manifest declara el widget (widgets[]): la plantilla de tarjeta adaptable y
   unos datos por defecto. Windows no lo dibuja solo: aquí se le envía plantilla +
   datos con self.widgets.updateByTag().
   Los datos reales (la lista de compras) viven en localStorage, que el service
   worker no puede leer; por eso la página los copia a CACHE_WIDGET cada vez que
   cambian y nos avisa con un mensaje. */

// Lee un archivo de la caché del service worker y, si no está, de la red
async function leerTexto(url) {
  const guardado = await caches.match(url);
  return (guardado || await fetch(url)).text();
}

// Dibuja el widget con su plantilla y los últimos datos publicados por la página
async function dibujarWidget(widget) {
  const def = widget && widget.definition ? widget.definition : {};
  const plantilla = await leerTexto(new URL(def.msAcTemplate || 'widgets/misuper-template.json', self.registration.scope).href);

  const cache = await caches.open(CACHE_WIDGET);
  const publicados = await cache.match(CLAVE_WIDGET);
  const datos = publicados
    ? await publicados.text()
    : await leerTexto(new URL(def.data || 'widgets/misuper-data.json', self.registration.scope).href);

  await self.widgets.updateByTag(def.tag || TAG_WIDGET, { template: plantilla, data: datos });
}

// Vuelve a dibujar el widget si el usuario ya lo agregó. Nunca lanza error:
// se usa dentro de 'activate' y un fallo ahí dejaría el service worker sin activar.
async function actualizarWidgets() {
  if (!self.widgets) return;   // navegador o sistema sin soporte de widgets
  try {
    const widget = await self.widgets.getByTag(TAG_WIDGET);
    if (widget) await dibujarWidget(widget);
  } catch (error) {
    console.warn('No se pudo actualizar el widget:', error);
  }
}

// El usuario agregó el widget desde el panel: hay que dibujarlo por primera vez
self.addEventListener('widgetinstall', (event) => {
  event.waitUntil(dibujarWidget(event.widget).catch((error) => console.warn('No se pudo dibujar el widget:', error)));
});

// El panel reanuda los widgets después de haberlos suspendido
self.addEventListener('widgetresume', (event) => {
  event.waitUntil(actualizarWidgets());
});

// La página avisa de que la lista cambió
self.addEventListener('message', (event) => {
  if (event.data && event.data.tipo === 'widgets-actualizar') event.waitUntil(actualizarWidgets());
});

// Abre (o enfoca) la app. Con una ruta, navega ahí aunque ya haya una ventana abierta.
async function abrirApp(ruta) {
  const destino = new URL(ruta || './', self.registration.scope).href;
  const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const ventana = ventanas.find((c) => c.url.startsWith(self.registration.scope));

  if (ventana) {
    let objetivo = ventana;
    if (ruta) {
      try { objetivo = await ventana.navigate(destino); } catch (_) { objetivo = null; }
    }
    if (objetivo) {
      try { await objetivo.focus(); return; } catch (_) { /* sin gesto del usuario */ }
    }
  }
  await self.clients.openWindow(destino);
}

// Botones de la tarjeta: 'verb' de cada Action.Execute en widgets/misuper-template.json
self.addEventListener('widgetclick', (event) => {
  switch (event.action) {
    case 'abrir':
      event.waitUntil(abrirApp());
      break;
    case 'agregar':
      event.waitUntil(abrirApp('./?accion=agregar'));
      break;
  }
});
