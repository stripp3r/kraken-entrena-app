"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_INTENTOS, quitarDeLaCola, reintentarFallidas, sincronizarSeries, useColaSeries } from "@/lib/cola-series";

// Vive en toda la app: manda las series que quedaron en el teléfono (al cargarlas, al volver la señal, al volver a la
// app y cada 15 s) y avisa mientras haya alguna sin llegar.
export function SincronizadorSeries({ userId }: { userId: string }) {
  const router = useRouter();
  const cola = useColaSeries();
  const sinEnviar = cola.filter((p) => p.userId === userId && !p.enviadoEn);
  const fallidas = sinEnviar.filter((p) => p.intentos >= MAX_INTENTOS);
  const [ahora, setAhora] = useState(0);

  const enviar = useCallback(() => {
    void sincronizarSeries(userId).then((n) => {
      if (n > 0) router.refresh();
    });
  }, [userId, router]);

  useEffect(() => {
    enviar();
  }, [sinEnviar.length, enviar]);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") enviar();
    };
    window.addEventListener("online", enviar);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener("online", enviar);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [enviar]);

  const hayPendientes = sinEnviar.length > 0;
  useEffect(() => {
    if (!hayPendientes) return;
    const id = window.setInterval(() => {
      setAhora(Date.now());
      enviar();
    }, 15_000);
    const primero = window.setTimeout(() => setAhora(Date.now()), 4_000);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(primero);
    };
  }, [hayPendientes, enviar]);

  // Con buena señal una serie tarda menos de 4 s en llegar: recién después de eso se muestra el aviso.
  const demoradas = sinEnviar.filter((p) => ahora - Date.parse(p.creadoEn) > 3_500);
  if (demoradas.length === 0 && fallidas.length === 0) return null;

  return (
    <div role="status" className="fixed inset-x-3 bottom-20 z-20 mx-auto max-w-sm rounded-xl border border-amber-500/50 bg-bg-elev px-4 py-2.5 text-center text-xs text-amber-200 shadow-xl">
      {fallidas.length > 0 ? (
        <>
          <p>
            {fallidas.length} {fallidas.length === 1 ? "serie no se pudo enviar" : "series no se pudieron enviar"}: {fallidas[0].error}
          </p>
          <div className="mt-1.5 flex justify-center gap-5">
            <button type="button" onClick={() => { reintentarFallidas(); enviar(); }} className="font-medium text-white underline">
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("¿Descartar esas series? No se van a guardar.")) quitarDeLaCola(fallidas.map((p) => p.creadoEn));
              }}
              className="text-red-300 underline"
            >
              Descartar
            </button>
          </div>
        </>
      ) : (
        <p>
          {sinEnviar.length === 1 ? "1 serie guardada en el teléfono." : `${sinEnviar.length} series guardadas en el teléfono.`} Se envían solas cuando vuelva la señal.
        </p>
      )}
    </div>
  );
}
