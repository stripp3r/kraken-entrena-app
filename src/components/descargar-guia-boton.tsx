"use client";

import { useState } from "react";
import { obtenerLinkDescargaGuia } from "@/app/alimentacion/actions";
import { conConexion } from "@/lib/accion-segura";

export function DescargarGuiaBoton() {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function descargar() {
    setCargando(true);
    setError(null);

    const resultado = await conConexion(() => obtenerLinkDescargaGuia());
    setCargando(false);

    const url = "url" in resultado ? resultado.url : undefined;
    if (resultado.error || !url) {
      setError(resultado.error ?? "No se pudo generar el link");
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div>
      <button
        type="button"
        onClick={descargar}
        disabled={cargando}
        className="w-full rounded-full bg-amber-400 px-6 py-3 text-center text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {cargando ? "Generando..." : "Descargar mi guía alimenticia"}
      </button>
      {error && <p className="mt-1.5 text-center text-xs text-red-400">{error}</p>}
    </div>
  );
}
