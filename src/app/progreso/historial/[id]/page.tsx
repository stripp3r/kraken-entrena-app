import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "@/components/back-link";
import { fechaLegible, inicioDelDiaArgentinaUTC } from "@/lib/fecha";
import type { Lado } from "@/lib/descanso";
import { modalidadValida, textoSerie, type ModalidadCarga } from "@/lib/carga";
import { obtenerUsuario } from "@/lib/supabase/usuario";

const LETRAS_DIA = ["A", "B", "C", "D", "E", "F", "G"];

function fechaHoraLegible(iso: string) {
  const fecha = new Date(iso);
  return `${fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  })} ${fecha.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  })}`;
}

function labelLado(lado: Lado | null) {
  if (lado === "derecho") return "Lado derecho";
  if (lado === "izquierdo") return "Lado izquierdo";
  return null;
}

export default async function HistorialDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const historyId = Number(id);

  if (!Number.isInteger(historyId)) {
    notFound();
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await obtenerUsuario(supabase);

  if (!user) {
    redirect("/login");
  }

  const { data: historial } = await supabase
    .from("profile_routine_history")
    .select("id, routine_id, fecha_inicio, fecha_fin, routines(nombre, dias)")
    .eq("id", historyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!historial) {
    notFound();
  }

  const rutina = Array.isArray(historial.routines) ? historial.routines[0] : historial.routines;

  const periodo = (
    <p className="mb-6 text-center text-sm text-gray-500">
      Desde el {fechaLegible(historial.fecha_inicio)}
      {historial.fecha_fin ? ` hasta el ${fechaLegible(historial.fecha_fin)}` : " (activa)"}
    </p>
  );

  if (!historial.routine_id || !rutina) {
    return (
      <main className="flex flex-1 flex-col items-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="relative mb-2">
            <BackLink href="/progreso/historial" />
            <h1 className="text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
              REGISTRO
            </h1>
          </div>
          {periodo}
          <p className="text-center text-sm text-gray-500">
            Esa rutina ya no existe, así que no podemos mostrar el detalle.
          </p>
        </div>
      </main>
    );
  }

  const { data: routineExercises } = await supabase
    .from("routine_exercises")
    .select("dia, orden, exercise_definition_id, series_reps, exercise_definitions(nombre, modalidad_carga, alternativa_id)")
    .eq("routine_id", historial.routine_id)
    .order("dia", { ascending: true })
    .order("orden", { ascending: true });

  const modalidadDe = new Map<number, ModalidadCarga>();
  const ejerciciosPorDia = new Map<
    string,
    { id: number; nombre: string; series_reps: string | null; alternativaId: number | null }[]
  >();
  for (const re of routineExercises ?? []) {
    if (re.exercise_definition_id === null) continue;
    const def = Array.isArray(re.exercise_definitions)
      ? re.exercise_definitions[0]
      : re.exercise_definitions;
    modalidadDe.set(re.exercise_definition_id, modalidadValida(def?.modalidad_carga));
    const lista = ejerciciosPorDia.get(re.dia) ?? [];
    lista.push({
      id: re.exercise_definition_id,
      nombre: def?.nombre ?? "",
      series_reps: re.series_reps ?? null,
      alternativaId: (def?.alternativa_id ?? null) as number | null,
    });
    ejerciciosPorDia.set(re.dia, lista);
  }

  // También las alternativas: en la sesión se pueden anotar series en ellas.
  const alternativaIds = [...new Set([...ejerciciosPorDia.values()].flat().map((e) => e.alternativaId).filter((id): id is number => id !== null))];
  const { data: alternativas } = alternativaIds.length
    ? await supabase.from("exercise_definitions").select("id, nombre, modalidad_carga").in("id", alternativaIds)
    : { data: [] as { id: number; nombre: string; modalidad_carga: string | null }[] };
  for (const a of alternativas ?? []) modalidadDe.set(a.id as number, modalidadValida(a.modalidad_carga));

  const exerciseIds = [
    ...new Set([
      ...(routineExercises ?? []).map((re) => re.exercise_definition_id).filter((id): id is number => id !== null),
      ...alternativaIds,
    ]),
  ];

  const desde = inicioDelDiaArgentinaUTC(historial.fecha_inicio);
  const hasta = historial.fecha_fin
    ? new Date(inicioDelDiaArgentinaUTC(historial.fecha_fin).getTime() + 86_400_000)
    : null;

  // De a páginas: la base corta cada consulta en 1000 filas y, ordenando de lo viejo a lo nuevo, en una rutina de
  // varias semanas se perdían justo las series más recientes.
  const logs: { exercise_definition_id: number | null; peso: number | null; reps: number | null; rir: number | null; lastre: number | null; segundos: number | null; lado: Lado | null; tipo_serie: "normal" | "dropset" | "drop"; created_at: string; dia: string | null }[] = [];
  for (let pagina = 0; exerciseIds.length && pagina < 20; pagina++) {
    let consulta = supabase
      .from("workout_logs")
      .select("exercise_definition_id, peso, reps, rir, lastre, segundos, lado, tipo_serie, created_at, dia")
      .eq("user_id", user.id)
      .in("exercise_definition_id", exerciseIds)
      .gte("created_at", desde.toISOString())
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(pagina * 1000, pagina * 1000 + 999);
    if (hasta) consulta = consulta.lt("created_at", hasta.toISOString());
    const { data } = await consulta;
    logs.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  // Una alternativa aparece (debajo de su ejercicio) solo en los días en que se anotó algo en ella.
  const nombreAlternativa = new Map((alternativas ?? []).map((a) => [a.id as number, a.nombre as string]));
  for (const [dia, lista] of ejerciciosPorDia) {
    for (let i = lista.length - 1; i >= 0; i--) {
      const alt = lista[i].alternativaId;
      if (alt !== null && !lista.some((e) => e.id === alt) && logs.some((l) => l.exercise_definition_id === alt && l.dia === dia)) {
        lista.splice(i + 1, 0, { id: alt, nombre: `${nombreAlternativa.get(alt) ?? "Alternativa"} (alternativa)`, series_reps: null, alternativaId: null });
      }
    }
  }

  const logsPorEjercicio = new Map<number, typeof logs>();
  for (const log of logs) {
    if (log.exercise_definition_id === null) continue;
    const lista = logsPorEjercicio.get(log.exercise_definition_id) ?? [];
    lista.push(log);
    logsPorEjercicio.set(log.exercise_definition_id, lista);
  }

  const dias = LETRAS_DIA.slice(0, rutina.dias).filter((d) => ejerciciosPorDia.has(d));

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="relative mb-2">
          <BackLink href="/progreso/historial" />
          <h1 className="text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
            {rutina.nombre.toUpperCase()}
          </h1>
        </div>
        {periodo}

        {dias.length === 0 ? (
          <p className="text-center text-sm text-gray-500">
            Esta rutina todavía no tiene ejercicios cargados.
          </p>
        ) : (
          <div className="flex flex-col gap-6">
            {dias.map((dia) => (
              <div key={dia}>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                  Día {dia}
                </p>
                <div className="flex flex-col gap-3">
                  {(ejerciciosPorDia.get(dia) ?? []).map((ej) => {
                    const logsEj = logsPorEjercicio.get(ej.id) ?? [];
                    return (
                      <div
                        key={ej.id}
                        className="rounded-lg border border-border bg-bg-card p-3"
                      >
                        <h2 className="text-sm font-medium text-white">{ej.nombre}</h2>
                        {ej.series_reps && (
                          <p className="mt-0.5 text-[11px] text-gray-500">{ej.series_reps}</p>
                        )}
                        {logsEj.length === 0 ? (
                          <p className="mt-2 text-xs text-gray-600">Sin registros.</p>
                        ) : (
                          <div className="mt-2 flex flex-col gap-1 border-t border-border pt-2">
                            {logsEj.map((log, i) => (
                              <p key={i} className="text-sm text-gray-300">
                                {log.tipo_serie === "drop" && (
                                  <span className="text-orange-300">↳ Bajada · </span>
                                )}
                                {log.tipo_serie === "dropset" && (
                                  <span className="text-orange-300">Drop set · </span>
                                )}
                                {fechaHoraLegible(log.created_at)} — {textoSerie(modalidadDe.get(ej.id) ?? "con_peso", log)}
                                {log.tipo_serie !== "drop" && <> (RIR {log.rir ?? "-"})</>}
                                {log.lado && (
                                  <span className="text-gray-500"> · {labelLado(log.lado)}</span>
                                )}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
