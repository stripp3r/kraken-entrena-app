"use client";

import { useEffect, useState } from "react";

// Borrar en dos toques: el primero pide confirmación en el mismo lugar (sin ventana), el segundo borra. Si no se
// confirma en 4 segundos, vuelve solo. Evita perder una serie, una medición o una foto por un toque sin querer.
export function BotonBorrar({ onConfirmar, disabled, className = "" }: { onConfirmar: () => void; disabled?: boolean; className?: string }) {
  const [armado, setArmado] = useState(false);

  useEffect(() => {
    if (!armado) return;
    const t = window.setTimeout(() => setArmado(false), 4000);
    return () => window.clearTimeout(t);
  }, [armado]);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (!armado) {
          setArmado(true);
          return;
        }
        setArmado(false);
        onConfirmar();
      }}
      className={`${armado ? "rounded bg-red-500 px-2 font-medium text-white" : "text-red-400 underline"} disabled:opacity-50 ${className}`}
    >
      {armado ? "¿Seguro?" : "Borrar"}
    </button>
  );
}
