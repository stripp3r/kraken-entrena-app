"use client";

import { reportarError } from "@/app/errores/actions";

// Cortes de señal y ruido del navegador: no son errores de la app.
const IGNORAR = /script error|resizeobserver|abort|failed to fetch|load failed|networkerror|network request|connection|cargar el fragmento|loading chunk|NEXT_REDIRECT|NEXT_NOT_FOUND/i;
const vistos = new Set<string>();

export function avisarError(error: unknown, detalle?: string) {
  const mensaje = error instanceof Error ? error.message : String(error ?? "");
  if (!mensaje || IGNORAR.test(mensaje) || vistos.has(mensaje) || vistos.size >= 3 || !navigator.onLine) return;
  vistos.add(mensaje);
  const pila = error instanceof Error ? error.stack : undefined;
  void reportarError({ mensaje, ruta: window.location.pathname, detalle: [detalle, navigator.userAgent, pila].filter(Boolean).join(" | ") }).catch(() => {});
}
