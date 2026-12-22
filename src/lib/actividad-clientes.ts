// Panel del coach: cuándo entrenó cada cliente, cuántos días en la última semana y qué récords hizo.
// Funciones puras (se prueban con datos inventados).

import { modalidadValida, textoSerie } from "./carga";
import { fechaISO } from "./fecha";
import { marcaDe, recordDe, type Marca } from "./records";

export type SerieCliente = {
  user_id: string;
  exercise_definition_id: number;
  peso: number | null;
  reps: number | null;
  lastre: number | null;
  segundos: number | null;
  tipo_serie: "normal" | "dropset" | "drop";
  created_at: string;
  exercise_definitions: { nombre: string; modalidad_carga: string | null } | { nombre: string; modalidad_carga: string | null }[] | null;
};

export type RecordCliente = { fecha: string; ejercicio: string; serie: string };

export type Actividad = {
  ultimo: string | null; // fecha (Argentina) del último entrenamiento
  diasSin: number | null;
  diasSemana: number; // días con series en los últimos 7
  diasMes: number; // ídem, últimos 28
  records: RecordCliente[]; // de los últimos 14 días, el más nuevo primero
};

export const SIN_ACTIVIDAD: Actividad = { ultimo: null, diasSin: null, diasSemana: 0, diasMes: 0, records: [] };

const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 86_400_000);

/** `series` tiene que venir de la más vieja a la más nueva. */
export function actividadDe(series: SerieCliente[], hoy: string): Actividad {
  if (series.length === 0) return SIN_ACTIVIDAD;
  const dias = new Set<string>();
  const historia = new Map<number, Marca[]>(); // marcas de días anteriores
  const deHoy = new Map<number, { fecha: string; marcas: Marca[] }>();
  const records = new Map<string, RecordCliente>(); // uno por ejercicio y día (el último es el mejor)

  for (const s of series) {
    const fecha = fechaISO(new Date(s.created_at));
    dias.add(fecha);
    if (s.tipo_serie === "drop") continue;
    const def = Array.isArray(s.exercise_definitions) ? s.exercise_definitions[0] : s.exercise_definitions;
    const modalidad = modalidadValida(def?.modalidad_carga);
    const id = s.exercise_definition_id;

    let dia = deHoy.get(id);
    if (!dia || dia.fecha !== fecha) {
      if (dia) historia.set(id, [...(historia.get(id) ?? []), ...dia.marcas]);
      dia = { fecha, marcas: [] };
      deHoy.set(id, dia);
    }
    if (diasEntre(fecha, hoy) < 14 && recordDe(modalidad, s, historia.get(id) ?? [], dia.marcas)) {
      records.set(`${fecha}|${id}`, { fecha, ejercicio: def?.nombre ?? "Ejercicio", serie: textoSerie(modalidad, s) });
    }
    const m = marcaDe(modalidad, s);
    if (m) dia.marcas.push(m);
  }

  const ultimo = [...dias].sort().at(-1)!;
  return {
    ultimo,
    diasSin: diasEntre(ultimo, hoy),
    diasSemana: [...dias].filter((d) => diasEntre(d, hoy) < 7).length,
    diasMes: [...dias].filter((d) => diasEntre(d, hoy) < 28).length,
    records: [...records.values()].sort((a, b) => b.fecha.localeCompare(a.fecha)),
  };
}

/** En qué lista va cada cliente del panel. */
export function grupoDe(a: Actividad): "frenados" | "entrenando" | "sin" {
  if (a.diasSin === null || a.diasSin > 60) return "sin";
  return a.diasSin >= 7 ? "frenados" : "entrenando";
}

export function hace(dias: number | null): string {
  if (dias === null) return "Nunca cargó un entrenamiento";
  if (dias <= 0) return "Entrenó hoy";
  if (dias === 1) return "Entrenó ayer";
  return `Entrenó hace ${dias} días`;
}
