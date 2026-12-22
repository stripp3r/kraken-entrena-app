// Récords personales: se avisa en el momento en que una serie supera todo lo hecho antes en ese ejercicio
// (en cualquier rutina y cualquier día). Las bajadas de un drop set no cuentan.
//
// Cada serie se reduce a una "marca": carga (kg de peso, o kg de lastre en los de peso corporal) y valor
// (repeticiones, o segundos en los de tiempo). Es récord si ninguna marca anterior tiene a la vez igual o más
// carga e igual o más valor.

import type { ModalidadCarga } from "./carga";

export type Marca = { carga: number; valor: number };

type SerieMarca = { peso: number | null; reps: number | null; lastre?: number | null; segundos?: number | null };

export function marcaDe(modalidad: ModalidadCarga, s: SerieMarca): Marca | null {
  const valor = modalidad === "tiempo" ? s.segundos : s.reps;
  if (valor == null || !(valor > 0)) return null;
  if (modalidad === "con_peso") return s.peso != null && s.peso > 0 ? { carga: s.peso, valor } : null;
  return { carga: modalidad === "peso_corporal" ? Math.max(0, s.lastre ?? 0) : 0, valor };
}

const cubre = (a: Marca, b: Marca) => a.carga >= b.carga && a.valor >= b.valor;

/** Deja solo las marcas que ninguna otra supera: alcanza para detectar récords y pesa muy poco. */
export function frontera(marcas: Marca[]): Marca[] {
  const out: Marca[] = [];
  for (const m of [...marcas].sort((a, b) => b.carga - a.carga || b.valor - a.valor)) {
    if (!out.some((o) => cubre(o, m))) out.push(m);
  }
  return out;
}

const n = (x: number) => x.toLocaleString("es-AR");

/**
 * Texto del récord, o null si la serie no lo es. `historia` son las marcas de días anteriores (sin ellas no hay
 * récord: la primera vez no le gana a nada) y `hoy` las de las series ya cargadas hoy.
 */
export function recordDe(modalidad: ModalidadCarga, serie: SerieMarca, historia: Marca[], hoy: Marca[] = []): string | null {
  const m = marcaDe(modalidad, serie);
  if (!m || historia.length === 0) return null;
  const previas = [...historia, ...hoy];
  if (previas.some((p) => cubre(p, m))) return null;

  const masCarga = m.carga > Math.max(...previas.map((p) => p.carga));
  if (modalidad === "tiempo") return `Nunca habías aguantado tanto: ${n(m.valor)} s`;
  if (modalidad === "con_peso") {
    return masCarga ? `Nunca habías levantado tanto peso: ${n(m.carga)} kg` : `Nunca habías hecho ${m.valor} reps con ${n(m.carga)} kg`;
  }
  if (masCarga && m.carga > 0) return `Nunca habías usado tanto lastre: ${n(m.carga)} kg`;
  return m.carga > 0 ? `Nunca habías hecho ${m.valor} reps con ${n(m.carga)} kg de lastre` : `Nunca habías hecho tantas repeticiones: ${m.valor}`;
}
