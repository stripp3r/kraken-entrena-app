// Service worker: que la app sea instalable y que lo último visto se pueda abrir sin señal (en el gimnasio se corta).
// Primero siempre la red; el cache es solo el respaldo.
//
// Qué NO se guarda: nada de otros dominios (base de datos, imágenes y videos: el navegador ya los cachea solo, y
// guardarlos acá como respuestas "opacas" infla el espacio usado), ni API, ni ingreso/registro, ni compras, ni el
// panel del coach, ni respuestas con error o redirigidas. Al volver a la pantalla de ingreso se borra todo
// (ver components/limpiar-cache.tsx) para que en un teléfono compartido no queden pantallas de otra persona.
const CACHE = "kraken-entrena-v2";
const MAX_ENTRADAS = 160;
const NO_GUARDAR = /^\/(api|auth|login|registro|olvide-password|restablecer-password|compra|coach|mediapipe)(\/|$)|^\/perfil\/recursos\//;

const SIN_CONEXION = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sin conexión</title><body style="margin:0;background:#050505;color:#fff;font-family:system-ui,sans-serif;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;padding:32px"><h1 style="margin:0;font-size:22px">Sin conexión</h1><p style="margin:0;color:#9ca3af">Esta pantalla todavía no se guardó en el teléfono. Probá de nuevo cuando vuelva la señal.</p><button onclick="location.reload()" style="border:0;border-radius:999px;padding:12px 24px;background:#fff;color:#000">Reintentar</button></body></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function guardar(request, response) {
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const claves = await cache.keys();
  // Tope de tamaño: se descartan las más viejas (cada publicación nueva deja archivos viejos sin uso).
  await Promise.all(claves.slice(0, Math.max(0, claves.length - MAX_ENTRADAS)).map((k) => cache.delete(k)));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || NO_GUARDAR.test(url.pathname)) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.status === 200 && !response.redirected) {
          event.waitUntil(guardar(request, response.clone()).catch(() => {}));
        }
        return response;
      })
      .catch(async () => {
        const guardada = await caches.match(request);
        if (guardada) return guardada;
        if (request.mode === "navigate") {
          return new Response(SIN_CONEXION, { headers: { "Content-Type": "text/html; charset=utf-8" } });
        }
        return Response.error();
      })
  );
});
