"use client";

import { useEffect } from "react";

// Va en la pantalla de ingreso: si se llegó acá es que no hay sesión, así que las pantallas guardadas para usar sin
// señal (con datos de quien usó antes este teléfono) se borran.
export function LimpiarCache() {
  useEffect(() => {
    if (!("caches" in window)) return;
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c.startsWith("kraken")).map((c) => caches.delete(c))))
      .catch(() => {});
  }, []);
  return null;
}
