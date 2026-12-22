"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import { ExerciseCard } from "./exercise-card";
import { finalizarEntrenamientoDia } from "@/app/entrenamiento/actions";
import { segundosEntreLados, segundosEntreSeries, type Lado, type TipoEsfuerzo } from "@/lib/descanso";
import { prepararAlertas } from "@/lib/sonido";
import { hoyISO } from "@/lib/fecha";
import { ladoPendiente } from "@/lib/lado-pendiente";
import { contarSeriesPrincipales, planDeSeries, seriesObjetivoDelPlan, type TipoSerie } from "@/lib/dropset";
import { leerSesionActiva, guardarSesionActiva, borrarSesionActiva } from "@/lib/sesion-entrenamiento";
import type { ModalidadCarga } from "@/lib/carga";
import { liberarLandmarker, precargarLandmarker } from "@/lib/pose/landmarker-cache";
import { agruparBloques, transicionBloque, type InfoBloque } from "@/lib/bloques";
import { conConexion } from "@/lib/accion-segura";
import { usePantallaEncendida } from "@/lib/pantalla-encendida";
import { idLocalDe, quitarDeLaCola, useColaSeries } from "@/lib/cola-series";
import { fechaISO } from "@/lib/fecha";
import { ResumenEntreno } from "./resumen-entreno";
import type { Marca } from "@/lib/records";

const OBJETIVO_SERIES_DEFAULT = 3;

// Saca la cantidad de series recomendadas del texto de series_reps
// (ej. "4 x 5-8" -> 4, "3-4 x 8-12 por pierna" -> 3, el mínimo del rango; con
// drop sets, "2 x al fallo + 1-2 x drop set" -> 2 + 1 = 3). Si el ejercicio no
// tiene esa recomendación cargada (rutinas viejas sin series_reps), se usa el
// default de siempre.
function seriesObjetivoDe(seriesReps: string | null): number {
  if (!seriesReps) return OBJETIVO_SERIES_DEFAULT;
  const n = seriesObjetivoDelPlan(planDeSeries(seriesReps));
  return Number.isFinite(n) && n > 0 ? n : OBJETIVO_SERIES_DEFAULT;
}

type ExerciseAlternativa = {
  id: number;
  nombre: string;
  imagen_url: string | null;
  como_hacerlo: string | null;
};

type WorkoutLog = {
  id: number;
  peso: number | null;
  reps: number | null;
  rir: number | null;
  lastre?: number | null;
  segundos?: number | null;
  lado: Lado | null;
  tipo_serie: TipoSerie;
  drop_de: number | null;
  created_at: string;
  pendiente?: boolean;
};

export type Sugerencia = {
  pesoAnterior: number;
  repsAnterior: number;
  pesoSugerido: number | null;
};

export type SesionAnterior = {
  fecha: string;
  series: { peso: number | null; reps: number | null; rir: number | null; lastre: number | null; segundos: number | null }[];
};

export type ExerciseFull = {
  id: number;
  nombre: string;
  imagen_url: string | null;
  video_url: string | null;
  como_hacerlo: string | null;
  series_reps: string | null;
  alternativa: ExerciseAlternativa | null;
  unilateral: boolean;
  tipoEsfuerzo: TipoEsfuerzo;
  modalidad?: ModalidadCarga;
  sugerencia: Sugerencia | null;
  // Biserie (migración 113): este ejercicio se hace seguido de los otros del mismo bloque.
  bloque?: InfoBloque | null;
  anteriores?: SesionAnterior | null; // las series de la última vez que se hizo en este día
  marcas?: Marca[]; // mejores marcas de días anteriores (cualquier rutina), para los récords
  nota?: string; // nota propia sobre el ejercicio; undefined si no se pueden guardar notas
  reemplazo?: ExerciseFull | null; // la alternativa, lista para anotar series en ella
  reemplazaA?: string | null; // solo en la alternativa: a qué ejercicio reemplaza
};

function contarSeriesCompletas(ex: ExerciseFull, logs: WorkoutLog[]): number {
  // Las bajadas de un drop set no son series: son parte de la serie principal.
  if (!ex.unilateral) return contarSeriesPrincipales(logs);
  const derecho = logs.filter((l) => l.lado === "derecho").length;
  const izquierdo = logs.filter((l) => l.lado === "izquierdo").length;
  return Math.min(derecho, izquierdo);
}

function fechaLegible(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function EntrenamientoDiaCliente({
  dia,
  routineId,
  finalizadoHoy,
  exercises,
  logsPorEjercicio: logsDeLaBase,
  userId,
  camara = false,
  avanzado = false,
}: {
  dia: string;
  routineId: number | null;
  finalizadoHoy: boolean;
  exercises: ExerciseFull[];
  logsPorEjercicio: Record<number, WorkoutLog[]>;
  userId: string;
  camara?: boolean;
  // Funciones en prueba (dictado por voz, guardado de series para ajustar el conteo, precarga del modelo):
  // solo cuentas de prototipos.
  avanzado?: boolean;
}) {
  const router = useRouter();
  const hoy = hoyISO();
  // Prototipo (cámara): el modelo de postura se carga en segundo plano al entrar al día, así la cámara
  // abre al instante, y se libera al salir.
  useEffect(() => {
    if (!camara || !avanzado) return;
    const w = window as Window & { requestIdleCallback?: (f: () => void) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => precargarLandmarker());
    else window.setTimeout(() => precargarLandmarker(), 1500);
    return () => liberarLandmarker();
  }, [camara, avanzado]);
  const [sesionActiva, setSesionActiva] = useState(false);
  const [activoId, setActivoId] = useState<number | null>(null);
  const [descansoHasta, setDescansoHasta] = useState<number | null>(null);
  const [etiquetaDescanso, setEtiquetaDescanso] = useState("");
  const [finalizando, setFinalizando] = useState(false);
  const [mostrarConfirmacion, setMostrarConfirmacion] = useState(false);
  const [errorFinalizar, setErrorFinalizar] = useState<string | null>(null);
  const [record, setRecord] = useState<{ ejercicio: string; texto: string; momento: number } | null>(null);
  const [verResumen, setVerResumen] = useState(false);
  usePantallaEncendida(sesionActiva);

  useEffect(() => {
    if (!record) return;
    const t = window.setTimeout(() => setRecord(null), 7000);
    return () => window.clearTimeout(t);
  }, [record]);

  // Cada lugar de la rutina muestra su ejercicio o la alternativa: lo que se eligió hoy y, si no se eligió nada en
  // esta pestaña, aquello en lo que se anotó lo último.
  const claveElegidos = `kraken:alternativas:${hoy}:${dia}`;
  const [elegidos, setElegidos] = useState<Record<number, boolean>>({});

  function avisarRecord(ejercicio: string, texto: string) {
    // eslint-disable-next-line react-hooks/purity
    setRecord({ ejercicio, texto, momento: Date.now() });
    navigator.vibrate?.([80, 60, 80, 60, 200]);
  }

  // Lo de la base más lo que todavía está en la cola del teléfono: una serie aparece apenas se carga, haya señal o no.
  const cola = useColaSeries();
  const logsPorEjercicio = useMemo(() => {
    const out: Record<number, WorkoutLog[]> = {};
    const idPorMomento = new Map<number, number>();
    for (const [id, logs] of Object.entries(logsDeLaBase)) {
      out[Number(id)] = [...logs];
      for (const l of logs) idPorMomento.set(Date.parse(l.created_at), l.id);
    }
    for (const p of cola) {
      const lista = out[p.exerciseId];
      const ms = Date.parse(p.creadoEn);
      if (!lista || p.userId !== userId || p.dia !== dia || idPorMomento.has(ms) || fechaISO(new Date(ms)) !== hoy) continue;
      let dropDe = p.set.dropDe ?? null;
      if (dropDe !== null && dropDe < 0) dropDe = idPorMomento.get(-dropDe) ?? dropDe;
      lista.push({
        id: idLocalDe(p.creadoEn),
        peso: p.set.peso,
        reps: p.set.reps,
        rir: p.set.rir,
        lastre: p.set.lastre ?? null,
        segundos: p.set.segundos ?? null,
        lado: p.set.lado ?? null,
        tipo_serie: p.set.tipo ?? "normal",
        drop_de: dropDe,
        created_at: p.creadoEn,
        pendiente: true,
      });
      lista.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    }
    return out;
  }, [logsDeLaBase, cola, userId, dia, hoy]);

  // Lo que la pantalla ya recibió de la base sale de la cola.
  useEffect(() => {
    const enLaBase = new Set(Object.values(logsDeLaBase).flat().map((l) => Date.parse(l.created_at)));
    const llegadas = cola.filter((p) => p.userId === userId && enLaBase.has(Date.parse(p.creadoEn))).map((p) => p.creadoEn);
    if (llegadas.length) quitarDeLaCola(llegadas);
  }, [logsDeLaBase, cola, userId]);

  const ultimoAnotado = (id: number) => Date.parse(logsPorEjercicio[id]?.at(-1)?.created_at ?? "") || 0;
  const enPantalla = exercises.map((ex) => {
    if (!ex.reemplazo) return ex;
    const usarAlternativa = elegidos[ex.id] ?? ultimoAnotado(ex.reemplazo.id) > ultimoAnotado(ex.id);
    return usarAlternativa ? ex.reemplazo : ex;
  });
  // Para el resumen cuentan los dos: se puede haber empezado en uno y seguido en el otro.
  const todos = exercises.flatMap((ex) => (ex.reemplazo ? [ex, ex.reemplazo] : [ex]));
  const lugarDe = (id: number) => exercises.find((ex) => ex.id === id || ex.reemplazo?.id === id);

  function cambiarEjercicio(actualId: number) {
    const original = lugarDe(actualId);
    if (!original?.reemplazo) return;
    const aLaAlternativa = actualId === original.id;
    setElegidos((previos) => {
      const nuevos = { ...previos, [original.id]: aLaAlternativa };
      try {
        sessionStorage.setItem(claveElegidos, JSON.stringify(nuevos));
      } catch {
        // sin almacenamiento: la elección dura lo que dure la pantalla
      }
      return nuevos;
    });
    if (activoId !== actualId) setDescansoHasta(null);
    setActivoId(aLaAlternativa ? original.reemplazo.id : original.id);
  }

  const activo = enPantalla.find((e) => e.id === activoId);
  // El lado a registrar sale de lo ya registrado hoy, no de un estado propio
  // (ver lib/lado-pendiente.ts) -- por eso sobrevive igual a cualquier
  // recarga, pestaña descartada o descanso que se perdió en segundo plano.
  const lado = activo?.unilateral ? ladoPendiente(logsPorEjercicio[activo.id] ?? []) : null;
  const lugar = activo ? lugarDe(activo.id) : undefined;
  const seriesCompletas = [lugar, lugar?.reemplazo].reduce(
    (total, ex) => total + (ex ? contarSeriesCompletas(ex, logsPorEjercicio[ex.id] ?? []) : 0),
    0
  );
  const listoParaOtro = seriesCompletas >= seriesObjetivoDe(activo?.series_reps ?? null);

  // Si el usuario navegó a otra pestaña de la app (Progreso, Inicio) y vuelve
  // acá, esto restaura por dónde iba en vez de obligarlo a tocar "Iniciar
  // entrenamiento" y elegir el ejercicio de nuevo -- los sets ya guardados
  // nunca dependieron de esto, es solo la UI de "dónde estaba". Si todavía
  // no había arrancado la sesión (solo entró a mirar este día), igual queda
  // marcado como "último día visitado" para que el botón "Entrenar" del
  // nav vuelva justo acá y no al menú principal -- eso es lo que el botón
  // atrás nativo del celular ya hace solo, al volver literalmente a la misma
  // página. Se resuelve en un efecto (no en el estado inicial) para que el
  // primer render coincida con el del servidor y no haya salto de hidratación.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    try {
      setElegidos(JSON.parse(sessionStorage.getItem(claveElegidos) ?? "{}"));
    } catch {
      // elección ilegible: se deduce de lo anotado
    }
    if (finalizadoHoy) return;
    const guardada = leerSesionActiva();
    if (guardada?.dia === dia && exercises.some((e) => e.id === guardada.activoId || e.reemplazo?.id === guardada.activoId)) {
      setSesionActiva(true);
      setActivoId(guardada.activoId);
      // Solo se restaura el cronómetro si todavía no venció. Si venció con la
      // app cerrada/en segundo plano simplemente no hay descanso que mostrar:
      // el lado no depende de él (sale de lo ya registrado, ver
      // lib/lado-pendiente.ts), así que no hay nada que "adivinar".
      if (guardada.descansoHasta && guardada.descansoHasta > Date.now()) {
        setDescansoHasta(guardada.descansoHasta);
        setEtiquetaDescanso(guardada.etiquetaDescanso);
      }
    } else {
      guardarSesionActiva({ dia, activoId: null, descansoHasta: null, etiquetaDescanso: "" });
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sesionActiva) return;
    guardarSesionActiva({ dia, activoId, descansoHasta, etiquetaDescanso });
  }, [sesionActiva, activoId, dia, descansoHasta, etiquetaDescanso]);

  useEffect(() => {
    if (finalizadoHoy && leerSesionActiva()?.dia === dia) {
      borrarSesionActiva();
    }
  }, [finalizadoHoy, dia]);

  function iniciar() {
    prepararAlertas();
    setSesionActiva(true);
    setActivoId(enPantalla[0]?.id ?? null);
    setDescansoHasta(null);
  }

  function pedirFinalizar() {
    prepararAlertas();
    setErrorFinalizar(null);
    setMostrarConfirmacion(true);
  }

  async function confirmarFinalizar() {
    setMostrarConfirmacion(false);
    setFinalizando(true);
    const result = await conConexion(() => finalizarEntrenamientoDia(dia, routineId));
    setFinalizando(false);

    if (result.error) {
      setErrorFinalizar(result.error);
      return;
    }

    setSesionActiva(false);
    setActivoId(null);
    setDescansoHasta(null);
    borrarSesionActiva();
    router.refresh();
    window.scrollTo({ top: 0 });
  }

  function seleccionar(id: number) {
    if (id === activoId) return;
    prepararAlertas();
    setActivoId(id);
    setDescansoHasta(null);
  }

  // onSetGuardado solo se dispara desde el botón "Guardar serie" de
  // ExerciseCard (nunca durante el render) -- necesita el reloj real para
  // saber hasta cuándo dura el descanso.
  function onSetGuardado(opciones?: { sinDescanso?: boolean }) {
    if (!activo) return;
    // Entre el tramo pesado de un drop set y sus bajadas no hay descanso.
    if (opciones?.sinDescanso) {
      setDescansoHasta(null);
      return;
    }
    // Biserie: pasa solo al ejercicio siguiente del bloque (descanso corto) y, al cerrar la ronda, vuelve al primero
    // (descanso de cierre). En la última ronda cae en el descanso común. Cada ejercicio guarda sus propias series.
    if (activo.bloque && !activo.unilateral) {
      const miembros = enPantalla.filter((e) => e.bloque?.numero === activo.bloque?.numero);
      const t = transicionBloque(miembros, activo.id, activo.bloque, seriesCompletas, seriesObjetivoDe(miembros[0]?.series_reps ?? null));
      if (t.siguienteId !== null) {
        setActivoId(t.siguienteId);
        setEtiquetaDescanso(t.etiqueta);
        // eslint-disable-next-line react-hooks/purity
        setDescansoHasta(Date.now() + (t.descansoS ?? 0) * 1000);
        return;
      }
    }
    if (activo.unilateral && lado === "derecho") {
      setEtiquetaDescanso("Descanso entre lados");
      // eslint-disable-next-line react-hooks/purity
      setDescansoHasta(Date.now() + segundosEntreLados(activo.tipoEsfuerzo) * 1000);
    } else {
      setEtiquetaDescanso("Descanso");
      // eslint-disable-next-line react-hooks/purity
      setDescansoHasta(Date.now() + segundosEntreSeries(activo.tipoEsfuerzo) * 1000);
    }
  }

  // El cronómetro solo controla el descanso en pantalla -- ya NO decide el
  // lado (antes un toggle acá volteaba derecho<->izquierdo y cualquier
  // llamado de más o de menos desincronizaba el lado en silencio).
  function terminarDescanso() {
    setDescansoHasta(null);
  }

  function sumarDescanso(segundos: number) {
    setDescansoHasta((h) => (h ? h + segundos * 1000 : h));
  }

  function finalizarEjercicio() {
    setActivoId(null);
    setDescansoHasta(null);
  }

  if (finalizadoHoy) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-center">
          <p className="text-sm font-medium text-emerald-300">
            ✓ Ya finalizaste el entrenamiento de hoy ({fechaLegible(hoyISO())}) para este día.
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Ese registro quedó cerrado. Si querés seguir entrenando hoy, elegí otro día.
          </p>
        </div>
        <ResumenEntreno ejercicios={todos} logs={logsPorEjercicio} />
        <div className="grid grid-cols-2 gap-3">
          {enPantalla.map((ex) => (
            <ExerciseCard key={ex.id} exercise={ex} dia={dia} logsDeHoy={[]} compacto />
          ))}
        </div>
      </div>
    );
  }

  const renderTarjeta = (ex: ExerciseFull) => {
    const esActivo = sesionActiva && ex.id === activoId;
    return (
      <ExerciseCard
        key={ex.id}
        exercise={ex}
        dia={dia}
        logsDeHoy={logsPorEjercicio[ex.id] ?? []}
        userId={userId}
        activo={esActivo}
        camara={camara}
        avanzado={avanzado}
        compacto={!sesionActiva}
        onSeleccionar={sesionActiva && !esActivo ? () => seleccionar(ex.id) : undefined}
        onCambiarEjercicio={sesionActiva && lugarDe(ex.id)?.reemplazo ? () => cambiarEjercicio(ex.id) : undefined}
        sesion={
          esActivo
            ? {
                lado,
                descansoHasta,
                etiquetaDescanso,
                seriesCompletas,
                listoParaOtro,
                onSetGuardado,
                onDescansoTerminado: terminarDescanso,
                onSaltarDescanso: terminarDescanso,
                onSumarDescanso: sumarDescanso,
                onRecord: avisarRecord,
                onFinalizarEjercicio: finalizarEjercicio,
              }
            : undefined
        }
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {exercises.length > 0 && !sesionActiva && (
        <button
          onClick={iniciar}
          className="rounded-md bg-emerald-500 px-4 py-3 text-sm font-medium text-black"
        >
          Iniciar entrenamiento
        </button>
      )}

      {sesionActiva && (
        <p className="text-xs text-gray-500">
          Tocá el botón verde de cualquier ejercicio para elegir por dónde seguir — no hace falta
          respetar el orden si una máquina está ocupada, rota, o preferís cambiar.
        </p>
      )}

      <div className={sesionActiva ? "flex flex-col gap-3" : "grid grid-cols-2 gap-3"}>
        {agruparBloques(enPantalla).map((g) =>
          g.bloque ? (
            <div
              key={`bloque-${g.bloque.numero}-${g.items[0].id}`}
              className={`${sesionActiva ? "" : "col-span-2"} rounded-lg border border-amber-500/40 bg-amber-500/5 p-2`}
            >
              <p className="text-xs font-semibold tracking-wide text-amber-300">
                BISERIE {g.bloque.numero}{g.bloque.titulo ? ` — ${g.bloque.titulo.toUpperCase()}` : ""}
              </p>
              <p className="mb-2 mt-0.5 text-[11px] text-gray-400">
                Se hacen seguidos: {g.items.map((e) => e.nombre).join(" → ")}. Descanso entre ejercicios {g.bloque.entreS} s y al cerrar la ronda {g.bloque.finalS} s.
              </p>
              <div className={sesionActiva ? "flex flex-col gap-3" : "grid grid-cols-2 gap-3"}>{g.items.map(renderTarjeta)}</div>
            </div>
          ) : (
            g.items.map(renderTarjeta)
          )
        )}
      </div>

      {sesionActiva && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          {Object.values(logsPorEjercicio).some((l) => l.length > 0) && (
            <>
              <button
                type="button"
                onClick={() => setVerResumen((v) => !v)}
                className="rounded-md border border-border-strong py-2 text-sm text-gray-300"
              >
                {verResumen ? "Ocultar resumen" : "Ver resumen de hoy"}
              </button>
              {verResumen && <ResumenEntreno ejercicios={todos} logs={logsPorEjercicio} enCurso />}
            </>
          )}
          <button
            disabled={finalizando}
            onClick={pedirFinalizar}
            className="rounded-md bg-red-500/90 px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
          >
            {finalizando ? "Finalizando..." : "Finalizar entrenamiento"}
          </button>
          {errorFinalizar && (
            <p className="text-center text-xs text-red-400">{errorFinalizar}</p>
          )}
          <p className="text-center text-xs text-gray-500">
            No hace falta que finalices — cada serie que cargás ya queda registrada con su fecha y
            hora, se toque este botón o no. Finalizar es solo una formalidad opcional, por si
            querés cerrar el registro de hoy ({fechaLegible(hoyISO())}) para no volver a tocarlo.
          </p>
        </div>
      )}

      {record && (
        <button
          key={record.momento}
          type="button"
          onClick={() => setRecord(null)}
          role="status"
          className="fixed left-4 right-4 top-[calc(env(safe-area-inset-top)+4rem)] z-40 mx-auto max-w-sm rounded-lg border border-amber-400 bg-amber-950 p-3 text-center shadow-lg"
        >
          <span className="block text-base font-semibold text-amber-300">🏆 ¡Récord personal!</span>
          <span className="block text-sm text-white">{record.ejercicio}</span>
          <span className="block text-xs text-amber-200">{record.texto}</span>
        </button>
      )}

      {mostrarConfirmacion && (
        <div className="fixed inset-0 z-50 flex overflow-y-auto bg-black/70 p-6">
          <div className="m-auto w-full max-w-sm rounded-lg border border-border-strong bg-bg-elev p-5">
            <h2 className="mb-2 text-lg font-medium text-white">¿Finalizar entrenamiento?</h2>
            <p className="mb-5 text-sm text-gray-400">
              El registro de hoy ({fechaLegible(hoyISO())}) va a quedar cerrado — no vas a poder
              volver a entrar a este día para editarlo o agregar algo más.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setMostrarConfirmacion(false)}
                className="flex-1 rounded-md border border-border-strong py-2 text-sm text-gray-300"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarFinalizar}
                className="flex-1 rounded-md bg-red-500/90 py-2 text-sm font-medium text-white"
              >
                Sí, finalizar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
