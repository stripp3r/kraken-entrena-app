"use client";

import { useEffect, useRef, useState } from "react";
import { prepararAlertas, reproducirAlerta } from "@/lib/sonido";

function formatoMMSS(segundos: number) {
  const s = Math.max(0, Math.ceil(segundos));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function DescansoTimer({
  hasta,
  onTerminar,
  onSaltar,
  onSumar,
  etiqueta,
}: {
  hasta: number;
  onTerminar: () => void;
  onSaltar: () => void;
  onSumar: (segundos: number) => void;
  etiqueta: string;
}) {
  const [restante, setRestante] = useState(() => (hasta - Date.now()) / 1000);
  const [fueraDeVista, setFueraDeVista] = useState(false);
  const terminadoRef = useRef(false);
  const cajaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    terminadoRef.current = false;
    const id = setInterval(() => {
      const rest = (hasta - Date.now()) / 1000;
      setRestante(rest);
      if (rest <= 0 && !terminadoRef.current) {
        terminadoRef.current = true;
        reproducirAlerta();
        clearInterval(id);
        onTerminar();
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasta]);

  // Si el reloj grande se va de la pantalla al bajar o subir, queda uno chico fijo arriba.
  useEffect(() => {
    const caja = cajaRef.current;
    if (!caja || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(([e]) => setFueraDeVista(!e.isIntersecting), { threshold: 0.4 });
    observador.observe(caja);
    return () => observador.disconnect();
  }, []);

  function saltar() {
    // Mismo guard que el intervalo de arriba -- si el usuario toca "Saltar" justo cuando el cronómetro llega a 0
    // (o lo toca dos veces rápido), solo el primero dispara onTerminar/onSaltar y la alerta suena una sola vez.
    // (Ya no afecta al lado: ese sale de lo registrado, no de este cronómetro.)
    if (terminadoRef.current) return;
    terminadoRef.current = true;
    prepararAlertas();
    onSaltar();
  }

  function sumar() {
    if (terminadoRef.current) return;
    prepararAlertas();
    setRestante((r) => r + 15);
    onSumar(15);
  }

  return (
    <>
      <div ref={cajaRef} className="flex flex-col items-center gap-2 rounded-md border border-orange-500/40 bg-orange-500/10 p-4">
        <p className="text-xs uppercase tracking-wide text-orange-300">{etiqueta}</p>
        <p className="text-3xl font-medium tabular-nums text-white">{formatoMMSS(restante)}</p>
        <div className="flex items-center gap-4">
          <button type="button" onClick={sumar} className="rounded-full border border-orange-500/60 px-4 py-2 text-sm font-medium text-orange-300">
            +15 s
          </button>
          <button type="button" onClick={saltar} className="py-2 text-xs text-gray-400 underline">
            Saltar descanso
          </button>
        </div>
      </div>

      {fueraDeVista && (
        <div className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.5rem)] z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-orange-500/60 bg-bg-elev py-1.5 pl-4 pr-1.5 shadow-lg">
          <button
            type="button"
            onClick={() => cajaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
            aria-label="Ir al reloj de descanso"
            className="text-xl font-medium tabular-nums text-white"
          >
            {formatoMMSS(restante)}
          </button>
          <button type="button" onClick={sumar} className="whitespace-nowrap rounded-full border border-orange-500/60 px-3 py-1.5 text-xs font-medium text-orange-300">
            +15 s
          </button>
          <button type="button" onClick={saltar} className="rounded-full px-2 py-1.5 text-xs text-gray-400">
            Saltar
          </button>
        </div>
      )}
    </>
  );
}
