"use client";

import { useEffect } from "react";
import { avisarError } from "@/lib/avisar-error";

// Pantalla de respaldo si una página falla: en vez del cartel en inglés de "Application error", explica qué hacer.
export default function ErrorDePantalla({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    avisarError(error, error.digest ? `código ${error.digest}` : undefined);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
      <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white">Algo salió mal</h1>
      <p className="text-sm text-gray-400">Puede ser la señal. Lo que ya habías guardado no se pierde.</p>
      <button type="button" onClick={() => retry()} className="rounded-full bg-white px-6 py-3 text-sm font-medium text-black">
        Reintentar
      </button>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- recarga completa a propósito */}
      <a href="/" className="text-xs text-gray-500 underline">
        Ir al inicio
      </a>
      {error.digest && <p className="text-[10px] text-gray-600">Código: {error.digest}</p>}
    </main>
  );
}
