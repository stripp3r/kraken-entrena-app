"use client";

import { useState } from "react";

const DEPOSITO = "/storage/v1/object/public/ejercicios/";

/** Dirección de la imagen quieta y liviana; la original si no es del depósito de ejercicios. */
export function miniaturaDe(src: string) {
  const i = src.indexOf(DEPOSITO);
  if (i < 0) return src;
  return `/api/miniatura?f=${encodeURIComponent(decodeURIComponent(src.slice(i + DEPOSITO.length).split("?")[0]))}`;
}

// Muestra la imagen quieta; si es una animación, se baja y se mueve recién al tocarla (otro toque la frena).
export function ImagenEjercicio({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [animando, setAnimando] = useState(false);
  const [cargada, setCargada] = useState(false);
  const [sinMiniatura, setSinMiniatura] = useState(false);
  const esAnimacion = /\.gif(\?|$)/i.test(src);
  const quieta = sinMiniatura ? src : miniaturaDe(src);

  const imagen = (
    // eslint-disable-next-line @next/next/no-img-element
    <img loading="lazy" decoding="async" src={quieta} alt={alt} onError={() => setSinMiniatura(true)} className={className} />
  );
  if (!esAnimacion) return imagen;

  return (
    <button
      type="button"
      onClick={() => {
        setAnimando((v) => !v);
        setCargada(false);
      }}
      aria-label={animando ? `Frenar la animación de ${alt}` : `Ver ${alt} en movimiento`}
      className="relative block w-full"
    >
      {imagen}
      {animando && (
        // Va encima de la quieta: mientras baja se sigue viendo la imagen.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onLoad={() => setCargada(true)} className={`absolute left-0 top-0 ${className}`} />
      )}
      {(!animando || !cargada) && (
        <span className="absolute bottom-1.5 right-1.5 flex h-8 min-w-8 items-center justify-center rounded-full bg-black/70 px-2 text-xs text-white">
          {animando ? "Cargando…" : "▶"}
        </span>
      )}
    </button>
  );
}
