"use client";

// GUARDADO SIN SEÑAL. Cada serie se anota primero en el teléfono (aparece en pantalla al instante y arranca el
// descanso) y después se envía; si no hay señal queda en la cola y se manda sola cuando vuelve.
//
// Cada serie lleva el momento exacto en que se cargó (`creadoEn`): el servidor la fecha con eso (no con la hora de
// envío) y lo usa para no duplicarla si un intento anterior sí llegó pero se perdió la respuesta. Ese mismo momento
// hace de id local (negativo) hasta que la serie tenga id de la base. Ver registrarSets en entrenamiento/actions.ts.

import { useSyncExternalStore } from "react";
import { registrarSets, type SetInput } from "@/app/entrenamiento/actions";
import { conConexion, SIN_CONEXION } from "@/lib/accion-segura";

export type Pendiente = {
  creadoEn: string;
  userId: string;
  exerciseId: number;
  dia: string;
  nombre: string;
  set: SetInput;
  intentos: number;
  error?: string;
  enviadoEn?: number; // ya llegó al servidor; se conserva hasta que la pantalla la reciba de la base
};

const CLAVE = "kraken_cola_series_v1";
export const MAX_INTENTOS = 5;
const VACIA: Pendiente[] = [];

let cache: Pendiente[] | null = null;
let ultimoMs = 0;
let corriendo = false;
const enviando = new Set<string>();
const oyentes = new Set<() => void>();

function leerDisco(): Pendiente[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(v) ? (v as Pendiente[]) : [];
  } catch {
    return [];
  }
}

export function leerCola(): Pendiente[] {
  if (typeof window === "undefined") return VACIA;
  cache ??= leerDisco();
  return cache;
}

function escribir(lista: Pendiente[]) {
  cache = lista;
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch {
    /* sin almacenamiento (modo privado): queda solo en memoria */
  }
  oyentes.forEach((f) => f());
}

function suscribir(f: () => void) {
  oyentes.add(f);
  const desdeOtraPestana = (e: StorageEvent) => {
    if (e.key === CLAVE) {
      cache = null;
      f();
    }
  };
  window.addEventListener("storage", desdeOtraPestana);
  return () => {
    oyentes.delete(f);
    window.removeEventListener("storage", desdeOtraPestana);
  };
}

export function useColaSeries(): Pendiente[] {
  return useSyncExternalStore(suscribir, leerCola, () => VACIA);
}

export const idLocalDe = (creadoEn: string) => -Date.parse(creadoEn);
export const creadoEnDeIdLocal = (id: number) => new Date(-id).toISOString();

export function encolar(p: Omit<Pendiente, "creadoEn" | "intentos">) {
  // Momento único y creciente, aunque se cargaran dos en el mismo milisegundo.
  ultimoMs = Math.max(Date.now(), ultimoMs + 1);
  escribir([...leerCola(), { ...p, creadoEn: new Date(ultimoMs).toISOString(), intentos: 0 }]);
}

export function quitarDeLaCola(creadoEn: string[]) {
  const fuera = new Set(creadoEn);
  const lista = leerCola();
  if (lista.some((p) => fuera.has(p.creadoEn))) escribir(lista.filter((p) => !fuera.has(p.creadoEn)));
}

/** false si justo se está enviando o ya se envió (hay que esperar a que la base la devuelva). */
export function editarEnCola(creadoEn: string, cambios: Partial<SetInput>): boolean {
  if (!sePuedeTocar(creadoEn)) return false;
  escribir(leerCola().map((p) => (p.creadoEn === creadoEn ? { ...p, set: { ...p.set, ...cambios }, intentos: 0, error: undefined } : p)));
  return true;
}

export function sePuedeTocar(creadoEn: string): boolean {
  const p = leerCola().find((x) => x.creadoEn === creadoEn);
  return Boolean(p) && !p!.enviadoEn && !enviando.has(creadoEn);
}

export function reintentarFallidas() {
  escribir(leerCola().map((p) => (p.enviadoEn ? p : { ...p, intentos: 0, error: undefined })));
}

const marcar = (creadoEn: string, cambios: Partial<Pendiente>) => escribir(leerCola().map((p) => (p.creadoEn === creadoEn ? { ...p, ...cambios } : p)));

// Con señal muy débil una llamada puede quedar colgada minutos: pasado el tope se trata como "sin señal". Si al final
// llegaba, el reintento no la duplica.
function conTope<T>(promesa: Promise<T>, ms: number): Promise<T | { error: string }> {
  return Promise.race([promesa, new Promise<{ error: string }>((r) => setTimeout(() => r({ error: SIN_CONEXION }), ms))]);
}

/** Envía lo pendiente de `userId`, en orden. Devuelve cuántas llegaron. */
export async function sincronizarSeries(userId: string): Promise<number> {
  if (corriendo) return 0;
  corriendo = true;
  let enviadas = 0;
  try {
    // Limpieza: lo ya enviado hace más de 12 horas no hace falta conservarlo.
    quitarDeLaCola(leerCola().filter((p) => p.enviadoEn && Date.now() - p.enviadoEn > 12 * 3600_000).map((p) => p.creadoEn));
    const intentadas = new Set<string>();
    for (;;) {
      // Se relee en cada vuelta: mientras se enviaba pudo cargarse, editarse o borrarse otra.
      const item = leerCola().find((p) => p.userId === userId && !p.enviadoEn && p.intentos < MAX_INTENTOS && !intentadas.has(p.creadoEn));
      if (!item) break;
      intentadas.add(item.creadoEn);
      enviando.add(item.creadoEn);
      const set: SetInput = { ...item.set };
      const meta: { creadoEn: string; userId: string; dropDeCreadoEn?: string } = { creadoEn: item.creadoEn, userId };
      // Bajada de un drop set cuya serie principal se cargó sin señal: se la identifica por su momento.
      if (set.dropDe != null && set.dropDe < 0) {
        meta.dropDeCreadoEn = creadoEnDeIdLocal(set.dropDe);
        set.dropDe = null;
      }
      let r: { ok?: boolean; error?: string; sinSesion?: boolean };
      try {
        r = await conTope(
          conConexion(() => registrarSets(item.exerciseId, [set], item.dia, meta)),
          12_000
        );
      } finally {
        enviando.delete(item.creadoEn);
      }
      if (r?.ok) {
        marcar(item.creadoEn, { enviadoEn: Date.now(), error: undefined });
        enviadas += 1;
      } else if (!r || r.error === SIN_CONEXION || r.sinSesion) {
        break; // sin señal o sesión vencida: se reintenta más tarde, sin contar como intento fallido
      } else {
        marcar(item.creadoEn, { intentos: item.intentos + 1, error: r.error });
      }
    }
  } finally {
    corriendo = false;
  }
  return enviadas;
}
