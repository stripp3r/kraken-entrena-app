import type { createClient } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type SerieHistorica = {
  exercise_definition_id: number;
  peso: number | null;
  reps: number | null;
  rir: number | null;
  lastre: number | null;
  segundos: number | null;
  tipo_serie: "normal" | "dropset" | "drop";
  created_at: string;
  dia: string | null;
};

const PAGINA = 1000;

/**
 * Todas las series anteriores a hoy de esos ejercicios, de la más vieja a la más nueva. Se lee de a páginas: la base
 * corta cada consulta en 1000 filas y, de la más vieja a la más nueva, lo que se perdía era justo lo último.
 */
export async function leerHistorial(supabase: Cliente, userId: string, ejercicios: number[], antesDe: Date) {
  const out: SerieHistorica[] = [];
  if (!ejercicios.length) return out;
  for (let pagina = 0; pagina < 20; pagina++) {
    const { data } = await supabase
      .from("workout_logs")
      .select("exercise_definition_id, peso, reps, rir, lastre, segundos, tipo_serie, created_at, dia")
      .eq("user_id", userId)
      .in("exercise_definition_id", ejercicios)
      .lt("created_at", antesDe.toISOString())
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(pagina * PAGINA, (pagina + 1) * PAGINA - 1);
    out.push(...((data ?? []) as SerieHistorica[]));
    if (!data || data.length < PAGINA) break;
  }
  return out;
}
