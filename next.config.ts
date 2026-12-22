import type { NextConfig } from "next";

// Encabezados de seguridad (diagnóstico 2026-10-15). A propósito NO hay una CSP
// completa: la app usa scripts/estilos en línea de Next, gráficos y los
// checkouts de Mercado Pago/PayPal, y una CSP estricta se rompería en
// producción sin poder probarla en todos los dispositivos. Lo que sí se fija:
// - frame-ancestors / X-Frame-Options: la app no puede mostrarse dentro de otra
//   web (clickjacking). La app no se embebe en ningún lado.
// - nosniff, Referrer-Policy y Permissions-Policy (micrófono solo de esta misma página -lo usa el
//   dictado de peso y RIR del prototipo de cámara, con permiso del usuario- y sin ubicación;
//   la cámara no se bloquea porque las fotos de evolución se cargan con el
//   selector de archivos del teléfono).
const encabezadosDeSeguridad = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "microphone=(self), geolocation=()" },
];

// Caché (diagnóstico 2026-10-22): los archivos estáticos propios se servían con max-age=0 y el teléfono los
// volvía a validar en cada visita. El modelo de cámara y el wasm no cambian de nombre (inmutables); los
// íconos pueden retocarse, así que se cachean un día y se refrescan en segundo plano.
const CACHE_INMUTABLE = "public, max-age=31536000, immutable";
const CACHE_ICONOS = "public, max-age=86400, stale-while-revalidate=604800";

const nextConfig: NextConfig = {
  // Velocidad: una pantalla visitada hace menos de 30 s se muestra al instante al volver (cambiar entre pestañas de la
  // barra de abajo) sin pedirla otra vez. Toda acción que guarda datos llama a revalidatePath("/", "layout"), que
  // descarta esta memoria, así nunca se ve algo viejo después de guardar.
  experimental: { staleTimes: { dynamic: 30 } },
  async headers() {
    return [
      { source: "/:path*", headers: encabezadosDeSeguridad },
      { source: "/mediapipe/:path*", headers: [{ key: "Cache-Control", value: CACHE_INMUTABLE }] },
      { source: "/section-icons/:path*", headers: [{ key: "Cache-Control", value: CACHE_ICONOS }] },
      { source: "/icons/:path*", headers: [{ key: "Cache-Control", value: CACHE_ICONOS }] },
    ];
  },
};

export default nextConfig;
