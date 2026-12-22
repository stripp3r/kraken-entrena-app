// SOLO servidor, y solo después de requireCoach(): lee con la clave de servicio porque las reglas de la base dejan a
// cada persona ver nada más que sus propias series.

import { createAdminClient } from "./supabase/admin";
import { actividadDe, type Actividad, type SerieCliente } from "./actividad-clientes";
import { hoyISO } from "./fecha";

const PAGINA = 1000; // la base corta cada consulta en 1000 filas
const POR_TANDA = 50;

export async function actividadDeClientes(ids: string[]): Promise<Map<string, Actividad>> {
  const admin = createAdminClient();
  const porCliente = new Map<string, SerieCliente[]>(ids.map((id) => [id, []]));

  for (let i = 0; i < ids.length; i += POR_TANDA) {
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await admin
        .from("workout_logs")
        .select("user_id, exercise_definition_id, peso, reps, lastre, segundos, tipo_serie, created_at, exercise_definitions(nombre, modalidad_carga)")
        .in("user_id", ids.slice(i, i + POR_TANDA))
        .not("exercise_definition_id", "is", null)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, desde + PAGINA - 1);
      // Mostrar "nunca entrenó" por un error de lectura haría escribirle a quien no corresponde.
      if (error) throw new Error(`No se pudo leer la actividad: ${error.message}`);
      for (const s of (data ?? []) as SerieCliente[]) porCliente.get(s.user_id)?.push(s);
      if (!data || data.length < PAGINA) break;
    }
  }

  const hoy = hoyISO();
  return new Map([...porCliente].map(([id, series]) => [id, actividadDe(series, hoy)]));
}
