// Resumen del entrenamiento de hoy: series, kilos (peso × repeticiones, solo ejercicios con peso externo),
// comparación contra la última vez de ese mismo día y récords.

import type { ModalidadCarga } from "./carga";
import { marcaDe, recordDe, type Marca } from "./records";

type Serie = { peso: number | null; reps: number | null; lastre?: number | null; segundos?: number | null };

export type EjercicioResumible = {
  id: number;
  nombre: string;
  unilateral: boolean;
  modalidad?: ModalidadCarga;
  anteriores?: { series: Serie[] } | null;
  marcas?: Marca[];
};

export type FilaResumen = {
  id: number;
  nombre: string;
  series: number;
  kilos: number | null; // null: el ejercicio no se mide en kilos
  // Diferencia con la última vez (kilos, repeticiones o segundos, según el ejercicio). null: primera vez.
  diferencia: number | null;
  faltan: number; // con el entrenamiento en curso: series que faltan para poder comparar
  unidad: "kg" | "reps" | "s";
  records: string[];
};

const volumen = (s: Serie[]) => s.reduce((t, x) => t + (x.peso ?? 0) * (x.reps ?? 0), 0);
const suma = (s: Serie[], campo: "reps" | "segundos") => s.reduce((t, x) => t + (x[campo] ?? 0), 0);

export function resumirEntreno(
  ejercicios: EjercicioResumible[],
  logs: Record<number, (Serie & { tipo_serie: "normal" | "dropset" | "drop" })[]>,
  // Con el entrenamiento en curso no se compara un ejercicio a medias: daría "menos que la última vez" por no haber terminado.
  enCurso = false
) {
  const filas: FilaResumen[] = [];
  let kilos = 0;
  let comparableHoy = 0;
  let comparableAntes = 0;

  for (const ex of ejercicios) {
    const hoy = logs[ex.id] ?? [];
    if (hoy.length === 0) continue;
    const modalidad = ex.modalidad ?? "con_peso";
    // Las bajadas suman kilos pero no cuentan como serie ni entran en la comparación (la vez pasada no las trae).
    const principales = hoy.filter((l) => l.tipo_serie !== "drop");
    const antes = ex.anteriores?.series ?? [];
    const unidad = modalidad === "con_peso" ? "kg" : modalidad === "tiempo" ? "s" : "reps";
    const medir = (s: Serie[]) => (unidad === "kg" ? volumen(s) : suma(s, unidad === "s" ? "segundos" : "reps"));

    const faltan = enCurso ? Math.max(0, antes.length - principales.length) : 0;
    const diferencia = antes.length && !faltan ? Math.round(medir(principales) - medir(antes)) : null;
    if (unidad === "kg") {
      kilos += volumen(hoy);
      if (antes.length && !faltan) {
        comparableHoy += volumen(principales);
        comparableAntes += volumen(antes);
      }
    }

    const records: string[] = [];
    const previasDeHoy: Marca[] = [];
    for (const serie of principales) {
      const r = recordDe(modalidad, serie, ex.marcas ?? [], previasDeHoy);
      if (r) records.push(r);
      const m = marcaDe(modalidad, serie);
      if (m) previasDeHoy.push(m);
    }

    filas.push({
      id: ex.id,
      nombre: ex.nombre,
      series: ex.unilateral ? Math.ceil(principales.length / 2) : principales.length,
      kilos: unidad === "kg" ? Math.round(volumen(hoy)) : null,
      diferencia,
      faltan,
      unidad,
      // Si en el día se superó varias veces, alcanza con la mejor (la última).
      records: records.slice(-1),
    });
  }

  return {
    filas,
    series: filas.reduce((t, f) => t + f.series, 0),
    kilos: Math.round(kilos),
    comparacion:
      comparableAntes > 0
        ? { kilos: Math.round(comparableHoy - comparableAntes), porciento: Math.round(((comparableHoy - comparableAntes) / comparableAntes) * 100) }
        : null,
  };
}
