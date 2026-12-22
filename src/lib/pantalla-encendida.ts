"use client";

import { useEffect } from "react";

type Bloqueo = { release: () => Promise<void> };

/**
 * Mantiene la pantalla prendida mientras `activo` es verdadero (entrenamiento en curso): sin esto el teléfono se
 * bloquea durante el descanso y no suena el aviso de que terminó. Si el navegador no lo permite, no pasa nada.
 * El sistema suelta el bloqueo al cambiar de app, así que se vuelve a pedir al regresar.
 */
export function usePantallaEncendida(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Bloqueo> } };
    let bloqueo: Bloqueo | null = null;
    let cerrado = false;
    const pedir = () => {
      if (document.visibilityState !== "visible") return;
      nav.wakeLock
        ?.request("screen")
        .then((b) => {
          if (cerrado) void b.release().catch(() => {});
          else bloqueo = b;
        })
        .catch(() => {});
    };
    pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => {
      cerrado = true;
      document.removeEventListener("visibilitychange", pedir);
      void bloqueo?.release().catch(() => {});
    };
  }, [activo]);
}
