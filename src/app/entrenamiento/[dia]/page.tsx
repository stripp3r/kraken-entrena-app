import { infoDeBloques } from "@/lib/bloques";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EntrenamientoDiaCliente } from "@/components/entrenamiento-dia-cliente";
import { BackLink } from "@/components/back-link";
import { fechaISO, hoyISO, inicioDelDiaArgentinaUTC } from "@/lib/fecha";
import { ultimoTopSet, pesoSugerido } from "@/lib/analytics";
import { dentroDeVentanas, ventanasDeRutina } from "@/lib/periodos-rutina";
import { modalidadValida } from "@/lib/carga";
import { esUsuarioDePrototipos } from "@/lib/prototipos";
import { obtenerUsuario } from "@/lib/supabase/usuario";
import { frontera, marcaDe } from "@/lib/records";
import { leerHistorial } from "@/lib/historial-series";

const DIAS_VALIDOS = ["A", "B", "C", "D", "E", "F", "G"];

export default async function DiaEntrenamientoPage({
  params,
}: {
  params: Promise<{ dia: string }>;
}) {
  const { dia: diaParam } = await params;
  const dia = diaParam.toUpperCase();

  if (!DIAS_VALIDOS.includes(dia)) {
    notFound();
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await obtenerUsuario(supabase);

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("routine_id, sexo")
    .eq("id", user.id)
    .single();

  if (!profile?.routine_id) {
    redirect("/entrenamiento");
  }

  const hoyInicio = inicioDelDiaArgentinaUTC();

  const [{ data: routineExercises }, { data: finalizacion }] = await Promise.all([
    supabase
      .from("routine_exercises")
      .select(
        "orden, exercise_definition_id, series_reps, bloque, bloque_titulo, bloque_descanso_entre_s, bloque_descanso_final_s, exercise_definitions(nombre, video_url, video_url_fem, imagen_url, como_hacerlo, alternativa_id, unilateral, tipo_esfuerzo, modalidad_carga)"
      )
      .eq("dia", dia)
      .eq("routine_id", profile.routine_id)
      .order("orden", { ascending: true }),
    supabase
      .from("entrenamientos_finalizados")
      .select("id")
      .eq("user_id", user.id)
      .eq("dia", dia)
      .eq("fecha", hoyISO())
      .maybeSingle(),
  ]);

  // "id" de acá en más es el exercise_definition_id (canónico) -- es lo que
  // identifica al ejercicio en workout_logs, no la fila de scheduling.
  const filasConEjercicio = (routineExercises ?? []).filter((re) => re.exercise_definition_id !== null);
  // Biseries (migración 113): filas consecutivas con el mismo `bloque` se muestran y se descansan juntas.
  const infoBloques = infoDeBloques(filasConEjercicio);
  const exercises = filasConEjercicio
    .map((re, i) => {
      const def = Array.isArray(re.exercise_definitions)
        ? re.exercise_definitions[0]
        : re.exercise_definitions;
      const videoUrl =
        profile.sexo === "femenino" ? def?.video_url_fem ?? def?.video_url ?? null : def?.video_url ?? null;
      return {
        id: re.exercise_definition_id as number,
        nombre: def?.nombre ?? "",
        video_url: videoUrl,
        imagen_url: def?.imagen_url ?? null,
        como_hacerlo: def?.como_hacerlo ?? null,
        series_reps: re.series_reps ?? null,
        alternativa_id: def?.alternativa_id ?? null,
        unilateral: def?.unilateral ?? false,
        tipo_esfuerzo: def?.tipo_esfuerzo ?? "compuesto",
        modalidad: modalidadValida(def?.modalidad_carga),
        bloque: infoBloques[i],
      };
    });

  const idsDelDia = exercises.map((e) => e.id);

  const alternativaIds = [
    ...new Set(exercises.map((e) => e.alternativa_id).filter((id): id is number => id !== null)),
  ];
  // Las series se pueden anotar también en la alternativa: se lee su historial, sus series de hoy y sus notas.
  const exerciseIds = [...new Set([...idsDelDia, ...alternativaIds])];

  // Todos los períodos en los que esta rutina estuvo activa, no solo el
  // más reciente -- ver src/lib/periodos-rutina.ts.
  const ventanasRutina = await ventanasDeRutina(supabase, user.id, profile.routine_id);

  const [{ data: alternativas }, { data: logsHoy }, historial, { data: notas, error: errorNotas }] = await Promise.all([
    alternativaIds.length
      ? supabase
          .from("exercise_definitions")
          .select("id, nombre, video_url, video_url_fem, imagen_url, como_hacerlo, unilateral, tipo_esfuerzo, modalidad_carga")
          .in("id", alternativaIds)
      : Promise.resolve({
          data: [] as {
            id: number;
            nombre: string;
            video_url: string | null;
            video_url_fem: string | null;
            imagen_url: string | null;
            como_hacerlo: string | null;
            unilateral: boolean | null;
            tipo_esfuerzo: string | null;
            modalidad_carga: string | null;
          }[],
        }),
    exerciseIds.length
      ? supabase
          .from("workout_logs")
          .select("id, exercise_definition_id, peso, reps, rir, lastre, segundos, lado, tipo_serie, drop_de, created_at")
          .eq("user_id", user.id)
          .in("exercise_definition_id", exerciseIds)
          .gte("created_at", hoyInicio.toISOString())
          .order("created_at", { ascending: true })
      : Promise.resolve({
          data: [] as {
            id: number;
            exercise_definition_id: number;
            peso: number | null;
            reps: number | null;
            rir: number | null;
            lastre: number | null;
            segundos: number | null;
            lado: "derecho" | "izquierdo" | null;
            tipo_serie: "normal" | "dropset" | "drop";
            drop_de: number | null;
            created_at: string;
          }[],
        }),
    leerHistorial(supabase, user.id, exerciseIds, hoyInicio),
    supabase.from("notas_ejercicio").select("exercise_definition_id, nota").eq("user_id", user.id).in("exercise_definition_id", exerciseIds),
  ]);

  // Las bajadas de un drop set no entran a la sugerencia de peso, ni a "la vez pasada", ni a los récords.
  const logsPrevios = historial.filter((l) => l.tipo_serie !== "drop");

  const sugerenciaPorEjercicio = new Map<
    number,
    { pesoAnterior: number; repsAnterior: number; pesoSugerido: number | null }
  >();
  const anterioresPorEjercicio = new Map<number, { fecha: string; series: { peso: number | null; reps: number | null; rir: number | null; lastre: number | null; segundos: number | null }[] }>();
  for (const id of exerciseIds) {
    // Todas las series de la última vez (mismo criterio de día y períodos que la sugerencia).
    const previas = logsPrevios.filter((l) => l.exercise_definition_id === id && l.dia === dia && dentroDeVentanas(l.created_at, ventanasRutina));
    const ultima = previas[previas.length - 1];
    if (ultima) {
      const fecha = fechaISO(new Date(ultima.created_at));
      anterioresPorEjercicio.set(id, {
        fecha,
        series: previas
          .filter((l) => fechaISO(new Date(l.created_at)) === fecha)
          .map((l) => ({ peso: l.peso, reps: l.reps, rir: l.rir, lastre: l.lastre, segundos: l.segundos })),
      });
    }

    // La sugerencia de peso de hoy sale solo de sets cargados en ESTE
    // mismo día, aunque el ejercicio se repita en otro día de la rutina
    // -- el descanso previo a cada sesión es distinto según el día, así
    // que el rendimiento no es comparable (ver nota "Independencia
    // estricta por día" en CLAUDE.md).
    const logsDelEjercicio = previas.map((l) => ({ peso: l.peso, reps: l.reps, created_at: l.created_at }));
    const ultimo = ultimoTopSet(logsDelEjercicio);
    if (ultimo) {
      sugerenciaPorEjercicio.set(id, {
        pesoAnterior: ultimo.peso,
        repsAnterior: ultimo.reps,
        pesoSugerido: pesoSugerido(logsDelEjercicio),
      });
    }
  }

  const alternativaPorId = new Map((alternativas ?? []).map((a) => [a.id, a]));
  const notaPorEjercicio = new Map((notas ?? []).map((n) => [n.exercise_definition_id as number, n.nota as string]));

  // Lo que depende del historial de cada ejercicio, igual para el de la rutina y para su alternativa.
  const historia = (id: number, modalidad: ReturnType<typeof modalidadValida>) => ({
    sugerencia: sugerenciaPorEjercicio.get(id) ?? null,
    anteriores: anterioresPorEjercicio.get(id) ?? null,
    // Récords: contra todo lo hecho antes, en cualquier rutina y día.
    marcas: frontera(logsPrevios.filter((l) => l.exercise_definition_id === id).flatMap((l) => marcaDe(modalidad, l) ?? [])),
    // Sin la tabla de notas (migración 124) no se muestra la opción.
    nota: errorNotas ? undefined : notaPorEjercicio.get(id) ?? "",
  });

  // Una alternativa que ya está en el día (o que ya reemplaza a otro) no se ofrece para anotar: se mezclarían las series.
  const tomadas = new Set(idsDelDia);
  const ejerciciosDelDia = exercises.map((ex) => {
    const alt = ex.alternativa_id ? alternativaPorId.get(ex.alternativa_id) ?? null : null;
    let reemplazo = null;
    if (alt && !tomadas.has(alt.id)) {
      tomadas.add(alt.id);
      const modalidad = modalidadValida(alt.modalidad_carga);
      reemplazo = {
        id: alt.id,
        nombre: alt.nombre,
        imagen_url: alt.imagen_url,
        video_url: profile.sexo === "femenino" ? alt.video_url_fem ?? alt.video_url : alt.video_url,
        como_hacerlo: alt.como_hacerlo,
        series_reps: ex.series_reps,
        alternativa: null,
        unilateral: alt.unilateral ?? false,
        tipoEsfuerzo: (alt.tipo_esfuerzo ?? "compuesto") as "compuesto" | "aislado",
        modalidad,
        bloque: ex.bloque,
        reemplazaA: ex.nombre,
        ...historia(alt.id, modalidad),
      };
    }
    return {
      id: ex.id,
      nombre: ex.nombre,
      imagen_url: ex.imagen_url,
      video_url: ex.video_url,
      como_hacerlo: ex.como_hacerlo,
      series_reps: ex.series_reps,
      alternativa: alt ? { id: alt.id, nombre: alt.nombre, imagen_url: alt.imagen_url, como_hacerlo: alt.como_hacerlo } : null,
      unilateral: ex.unilateral,
      tipoEsfuerzo: ex.tipo_esfuerzo as "compuesto" | "aislado",
      modalidad: ex.modalidad,
      bloque: ex.bloque,
      reemplazo,
      ...historia(ex.id, ex.modalidad),
    };
  });

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="relative mb-8">
          <BackLink href="/entrenamiento/dias" />
          <h1 className="text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
            DÍA {dia}
          </h1>
        </div>

        {!exercises || exercises.length === 0 ? (
          <p className="text-center text-sm text-gray-500">
            Todavía no hay ejercicios cargados para este día.
          </p>
        ) : (
          <EntrenamientoDiaCliente
            dia={dia}
            routineId={profile.routine_id}
            userId={user.id}
            finalizadoHoy={Boolean(finalizacion)}
            camara
            avanzado={esUsuarioDePrototipos(user.email)}
            exercises={ejerciciosDelDia}
            logsPorEjercicio={Object.fromEntries(
              exerciseIds.map((id) => [id, (logsHoy ?? []).filter((l) => l.exercise_definition_id === id)])
            )}
          />
        )}
      </div>
    </main>
  );
}
