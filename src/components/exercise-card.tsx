"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { borrarSet, editarSet } from "@/app/entrenamiento/actions";
import { DescansoTimer } from "./descanso-timer";
import type { Lado, TipoEsfuerzo } from "@/lib/descanso";
import { prepararAlertas } from "@/lib/sonido";
import {
  estadoDropset,
  pesoSugeridoBajada,
  planDeSeries,
  tieneDropset,
  type TipoSerie,
} from "@/lib/dropset";
import { aNumero, limpiarDecimal } from "@/lib/numero";
import { textoSerie, type ModalidadCarga } from "@/lib/carga";
import { ContadorCamara, type ResultadoCamara } from "./contador-camara";
import { parsearSeriesReps } from "@/lib/parsear-series-reps";
import { leerPreferencia } from "@/lib/voz";
import { conConexion } from "@/lib/accion-segura";
import { creadoEnDeIdLocal, editarEnCola, encolar, leerCola, quitarDeLaCola, sePuedeTocar } from "@/lib/cola-series";
import { BotonBorrar } from "./boton-borrar";
import { ImagenEjercicio } from "./imagen-ejercicio";
import { marcaDe, recordDe, type Marca } from "@/lib/records";
import { NotaEjercicio } from "./nota-ejercicio";
import { calentamientoDe } from "@/lib/calentamiento";
import type { SesionAnterior } from "./entrenamiento-dia-cliente";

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
  pendiente?: boolean; // todavía en la cola del teléfono
};

type ExerciseAlternativa = {
  id: number;
  nombre: string;
  imagen_url: string | null;
  como_hacerlo: string | null;
};

type Sugerencia = {
  pesoAnterior: number;
  repsAnterior: number;
  pesoSugerido: number | null;
};

type Exercise = {
  id: number;
  nombre: string;
  imagen_url: string | null;
  video_url: string | null;
  como_hacerlo: string | null;
  series_reps: string | null;
  alternativa: ExerciseAlternativa | null;
  sugerencia?: Sugerencia | null;
  anteriores?: SesionAnterior | null;
  marcas?: Marca[]; // mejores marcas de días anteriores, para avisar récords
  modalidad?: ModalidadCarga;
  tipoEsfuerzo?: TipoEsfuerzo;
  nota?: string;
  reemplazaA?: string | null;
};

export type SesionActiva = {
  lado: Lado | null;
  descansoHasta: number | null;
  etiquetaDescanso: string;
  seriesCompletas: number;
  listoParaOtro: boolean;
  // sinDescanso: true cuando lo registrado es el tramo de un drop set que se
  // sigue SIN descanso con la próxima bajada.
  onSetGuardado: (opciones?: { sinDescanso?: boolean }) => void;
  onDescansoTerminado: () => void;
  onSaltarDescanso: () => void;
  onSumarDescanso: (segundos: number) => void;
  onRecord: (ejercicio: string, texto: string) => void;
  onFinalizarEjercicio: () => void;
};

const emptyRow = { peso: "", reps: "", rir: "", lastre: "", segundos: "" };

function leerPreferenciaSegura(id: number): string {
  if (typeof window === "undefined") return "0";
  return leerPreferencia(`kraken_cam_auto_${id}`, ["1", "0"], "0");
}

function vacio(r: { peso: string; reps: string; rir: string; lastre: string; segundos: string }) {
  return !r.peso && !r.reps && !r.rir && !r.lastre && !r.segundos;
}

function horaDe(fechaIso: string) {
  return new Date(fechaIso).toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function labelLado(lado: Lado | null) {
  if (lado === "derecho") return "Lado derecho";
  if (lado === "izquierdo") return "Lado izquierdo";
  return null;
}

export function ExerciseCard({
  exercise,
  dia,
  logsDeHoy,
  activo = false,
  compacto = false,
  onSeleccionar,
  onCambiarEjercicio,
  sesion,
  camara = false,
  avanzado = false,
  userId,
}: {
  exercise: Exercise;
  dia: string;
  logsDeHoy: WorkoutLog[];
  activo?: boolean;
  compacto?: boolean;
  onSeleccionar?: () => void;
  onCambiarEjercicio?: () => void; // pasar a la alternativa (o volver), anotando las series ahí
  sesion?: SesionActiva;
  // Prototipo: botón para contar repeticiones con la cámara (solo cuentas de prototipos).
  camara?: boolean;
  avanzado?: boolean;
  userId?: string; // necesario para guardar series (solo en la sesión de entrenamiento)
}) {
  const router = useRouter();
  const [setActivo, setSetActivo] = useState(emptyRow);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editRow, setEditRow] = useState(emptyRow);
  const [mostrarComoHacerlo, setMostrarComoHacerlo] = useState(false);
  const [mostrarAlternativa, setMostrarAlternativa] = useState(false);
  const [verCalentamiento, setVerCalentamiento] = useState(false);
  const [modoElegido, setModoElegido] = useState<"normal" | "dropset" | null>(null);
  // El drop set cerrado a mano se recuerda por momento y no por id: el id cambia cuando la serie llega a la base.
  const [cerradoMs, setCerradoMs] = useState<number | null>(null);
  const cerradoId = cerradoMs === null ? null : (logsDeHoy.find((l) => Date.parse(l.created_at) === cerradoMs)?.id ?? null);
  const ultimoRegistroRef = useRef(0);
  const [ahora, setAhora] = useState(0);
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  const [rirEstimado, setRirEstimado] = useState(false);
  const pesoRef = useRef<HTMLInputElement>(null);
  const lastreRef = useRef<HTMLInputElement>(null);
  const rirRef = useRef<HTMLInputElement>(null);

  const modalidad: ModalidadCarga = exercise.modalidad ?? "con_peso";
  // Prototipo: si en este ejercicio ya se usó la cámara, se abre sola al seleccionarlo (se puede apagar
  // desde la propia cámara).
  const abrirSola = camara && Boolean(sesion) && activo && leerPreferenciaSegura(exercise.id) === "1";
  const plan = planDeSeries(exercise.series_reps);
  const conDropset = tieneDropset(plan);
  const { pendiente, modoSugerido } = estadoDropset(logsDeHoy, plan, ahora, cerradoId);
  const modo = modoElegido ?? modoSugerido;
  const pesoSugeridoDrop = pendiente ? pesoSugeridoBajada(pendiente.pesos) : null;

  // La tarjeta nunca se desmonta durante la sesión (solo cambian sus props),
  // así que si no se limpia el formulario de serie al cambiar de "activo"
  // queda texto sin guardar de un intento anterior, y reaparece cuando la
  // tarjeta vuelve a activarse.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setSetActivo(emptyRow);
    setJustSaved(false);
    setError(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [activo]);

  // Cada vez que cambian los registros de hoy: se renueva "ahora" (para la
  // ventana de bajadas) y se suelta la elección manual de modo, así vuelve a
  // seguir lo que corresponde según lo ya registrado.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setAhora(Date.now());
    setModoElegido(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [logsDeHoy.length]);

  // Al pasar a la próxima bajada, el peso viene sugerido (mismo salto que la
  // bajada anterior) para tocar solo las reps -- se puede corregir.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    if (pendiente) {
      setSetActivo({ ...emptyRow, peso: pesoSugeridoDrop?.toString() ?? "" });
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendiente?.padreId, pendiente?.numero]);

  // La serie "espejo" de la última vez (la 2.ª de hoy con la 2.ª de aquella) y el peso que viene ya cargado: el de
  // la serie anterior de hoy o, en la primera, el de la última vez. Las repeticiones las pone la persona.
  const hechasHoy = logsDeHoy.filter((l) => l.tipo_serie !== "drop").length;
  const previas = exercise.anteriores?.series ?? [];
  const espejo = previas.length ? previas[Math.min(hechasHoy, previas.length - 1)] : null;
  const pesoDeHoy = [...logsDeHoy].reverse().find((l) => l.tipo_serie !== "drop" && l.peso != null)?.peso ?? null;
  const pesoInicial = modalidad === "con_peso" ? (pesoDeHoy ?? espejo?.peso ?? null) : null;

  useEffect(() => {
    if (!activo || pendiente || pesoInicial === null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSetActivo((r) => (vacio(r) ? { ...r, peso: String(pesoInicial).replace(".", ",") } : r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, logsDeHoy.length]);

  const calentamiento =
    modalidad === "con_peso" && logsDeHoy.length === 0 && setActivo.peso
      ? calentamientoDe(aNumero(setActivo.peso), exercise.tipoEsfuerzo ?? "compuesto")
      : [];

  const texto = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
  function repetirLaVezPasada() {
    if (!espejo) return;
    setError(null);
    setSetActivo({ peso: texto(espejo.peso), reps: texto(espejo.reps), rir: "", lastre: texto(espejo.lastre), segundos: texto(espejo.segundos) });
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (abrirSola) setCamaraAbierta(true);
    // Solo al pasar a ser el ejercicio activo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo]);

  function registrarSetDeSesion() {
    if (!sesion || !userId) return;
    if (vacio(setActivo)) return;
    // El peso viene cargado solo: sin repeticiones sería una serie vacía guardada por un toque de más.
    if (modalidad !== "tiempo" && !setActivo.reps && !setActivo.rir) {
      setError("Cargá las repeticiones.");
      return;
    }
    if (Date.now() - ultimoRegistroRef.current < 800) return; // doble toque
    ultimoRegistroRef.current = Date.now();

    prepararAlertas();
    setError(null);

    const tipo: TipoSerie = pendiente ? "drop" : conDropset && modo === "dropset" ? "dropset" : "normal";

    const serie = {
      peso: modalidad === "con_peso" && setActivo.peso ? aNumero(setActivo.peso) : null,
      reps: setActivo.reps ? Number(setActivo.reps) : null,
      lastre: modalidad === "peso_corporal" && setActivo.lastre ? aNumero(setActivo.lastre) : null,
      segundos: modalidad === "tiempo" && setActivo.segundos ? Number(setActivo.segundos) : null,
      // Una bajada es siempre al fallo: no se pregunta el RIR.
      rir: tipo === "drop" ? 0 : setActivo.rir ? Number(setActivo.rir) : null,
      lado: sesion.lado,
      tipo,
      dropDe: pendiente?.padreId ?? null,
    };
    // Se anota en el teléfono y aparece al instante; SincronizadorSeries la envía (ya, o cuando vuelva la señal).
    encolar({ userId, exerciseId: exercise.id, dia, nombre: exercise.nombre, set: serie });

    const record =
      tipo === "drop"
        ? null
        : recordDe(
            modalidad,
            serie,
            exercise.marcas ?? [],
            logsDeHoy.filter((l) => l.tipo_serie !== "drop").flatMap((l) => marcaDe(modalidad, l) ?? [])
          );
    if (record) sesion.onRecord(exercise.nombre, record);

    setSetActivo(emptyRow);
    setRirEstimado(false);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
    // Sin descanso entre tramos de un mismo drop set; el descanso real
    // arranca al terminar la última bajada prevista.
    const quedanBajadas =
      tipo === "dropset" ? plan.bajadas > 0 : tipo === "drop" && pendiente ? pendiente.numero < plan.bajadas : false;
    sesion.onSetGuardado({ sinDescanso: quedanBajadas });
  }

  function empezarEdicion(log: WorkoutLog) {
    setEditingId(log.id);
    setEditRow({
      peso: log.peso?.toString() ?? "",
      reps: log.reps?.toString() ?? "",
      rir: log.rir?.toString() ?? "",
      lastre: log.lastre?.toString() ?? "",
      segundos: log.segundos?.toString() ?? "",
    });
  }

  async function guardarEdicion(logId: number) {
    setError(null);

    // Serie que todavía no llegó a la base: se corrige en la cola.
    if (logId < 0) {
      const cambios = {
        peso: modalidad === "con_peso" && editRow.peso ? aNumero(editRow.peso) : null,
        reps: editRow.reps ? Number(editRow.reps) : null,
        rir: editRow.rir ? Number(editRow.rir) : null,
        ...(modalidad === "peso_corporal" ? { lastre: editRow.lastre ? aNumero(editRow.lastre) : null } : {}),
        ...(modalidad === "tiempo" ? { segundos: editRow.segundos ? Number(editRow.segundos) : null } : {}),
      };
      if (editarEnCola(creadoEnDeIdLocal(logId), cambios)) setEditingId(null);
      else setError("Se está enviando: probá de nuevo en unos segundos.");
      return;
    }

    setSaving(true);
    const result = await conConexion(() => editarSet(logId, {
      peso: modalidad === "con_peso" && editRow.peso ? aNumero(editRow.peso) : null,
      reps: editRow.reps ? Number(editRow.reps) : null,
      rir: editRow.rir ? Number(editRow.rir) : null,
      ...(modalidad === "peso_corporal" ? { lastre: editRow.lastre ? aNumero(editRow.lastre) : null } : {}),
      ...(modalidad === "tiempo" ? { segundos: editRow.segundos ? Number(editRow.segundos) : null } : {}),
    }));

    setSaving(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    setEditingId(null);
    router.refresh();
  }

  async function eliminar(logId: number) {
    setError(null);
    if (logId < 0) {
      const momento = creadoEnDeIdLocal(logId);
      if (!sePuedeTocar(momento)) {
        setError("Se está enviando: probá de nuevo en unos segundos.");
        return;
      }
      // Si era la principal de un drop set, sus bajadas sin enviar se van con ella.
      quitarDeLaCola([momento, ...leerCola().filter((p) => p.set.dropDe === logId).map((p) => p.creadoEn)]);
      return;
    }
    setSaving(true);
    const result = await conConexion(() => borrarSet(logId));
    setSaving(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    router.refresh();
  }

  const sesionEnCurso = activo || Boolean(onSeleccionar);

  return (
    <div
      className={`rounded-lg border p-3 transition-colors ${
        activo
          ? "border-emerald-500 bg-emerald-500/10"
          : "border-border bg-bg-card"
      }`}
    >
      <div className="flex flex-col gap-2">
        {exercise.imagen_url && (
          <ImagenEjercicio
            src={exercise.imagen_url}
            alt={exercise.nombre}
            className={
              compacto
                ? "aspect-square w-full rounded-md bg-white object-contain"
                : "h-44 w-full rounded-md bg-white object-contain"
            }
          />
        )}
        <div className="flex items-start justify-between gap-2">
         <div className="min-w-0">
          <h2 className="text-sm font-medium leading-tight text-white">{exercise.nombre}</h2>
          {exercise.series_reps && (
            <p className="mt-0.5 text-[11px] text-gray-500">{exercise.series_reps}</p>
          )}
          {exercise.reemplazaA && (
            <p className="mt-0.5 text-[11px] text-orange-300">
              En lugar de {exercise.reemplazaA}
              {onCambiarEjercicio && (
                <button type="button" onClick={onCambiarEjercicio} className="ml-2 text-xs text-gray-400 underline">
                  Volver al original
                </button>
              )}
            </p>
          )}
          {sesionEnCurso && (
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {exercise.como_hacerlo && (
                <button
                  type="button"
                  onClick={() => setMostrarComoHacerlo((v) => !v)}
                  className="text-xs text-gray-400 underline"
                >
                  {mostrarComoHacerlo ? "Ocultar" : "¿Cómo hacerlo?"}
                </button>
              )}
              {exercise.alternativa && (
                <button
                  type="button"
                  onClick={() => setMostrarAlternativa((v) => !v)}
                  className="text-xs text-gray-400 underline"
                >
                  {mostrarAlternativa ? "Ocultar" : "Alternativa"}
                </button>
              )}
            </div>
          )}
         </div>
         {camara && sesion && modalidad !== "tiempo" && (
           <button
             type="button"
             onClick={() => setCamaraAbierta(true)}
             aria-label="Contar repeticiones con la cámara"
             className="flex h-11 w-11 flex-none items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
           >
             <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
               <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
               <circle cx="12" cy="13" r="3.2" />
             </svg>
           </button>
         )}
        </div>
        {sesionEnCurso && exercise.nota !== undefined && <NotaEjercicio exerciseId={exercise.id} nota={exercise.nota} />}
      </div>

      {camaraAbierta && (
        <ContadorCamara
          nombre={exercise.nombre}
          exerciseId={exercise.id}
          modalidad={modalidad}
          avanzado={avanzado}
          objetivo={exercise.series_reps ? (({ repsMin, repsMax }) => ({ repsMin, repsMax }))(parsearSeriesReps(exercise.series_reps)) : null}
          serieAnterior={(() => {
            const u = [...logsDeHoy].reverse().find((l) => l.tipo_serie !== "drop" && l.reps);
            return u ? { reps: u.reps, peso: u.peso } : null;
          })()}
          onCerrar={() => setCamaraAbierta(false)}
          onUsar={(n, extra: ResultadoCamara) => {
            setCamaraAbierta(false);
            if (n <= 0) return;
            setSetActivo((r) => ({
              ...r,
              reps: String(n),
              ...(extra.peso !== undefined ? { peso: String(extra.peso).replace(".", ",") } : {}),
              ...(extra.lastre !== undefined ? { lastre: String(extra.lastre).replace(".", ",") } : {}),
              ...(extra.rir !== undefined ? { rir: String(extra.rir) } : {}),
            }));
            setRirEstimado(Boolean(extra.rirEstimado));
            // Directo al próximo campo que falta: peso (o lastre) y, si ya está, RIR.
            window.setTimeout(() => {
              const siguiente =
                modalidad === "con_peso" && extra.peso === undefined ? pesoRef.current
                : modalidad === "peso_corporal" && extra.lastre === undefined ? lastreRef.current
                : extra.rir === undefined ? rirRef.current
                : null;
              siguiente?.focus();
            }, 150);
          }}
        />
      )}

      {onSeleccionar && (
        logsDeHoy.length > 0 ? (
          <div className="mt-3 flex flex-col gap-1.5">
            <span className="self-start rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              ✓ Registrado
            </span>
            <button
              type="button"
              onClick={onSeleccionar}
              className="w-full rounded-md border border-orange-500/50 py-2 text-sm font-medium text-orange-300"
            >
              ↩ Volver
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSeleccionar}
            className="mt-3 w-full rounded-md border border-emerald-500/50 py-2 text-sm font-medium text-emerald-300"
          >
            ▶ Iniciar
          </button>
        )
      )}

      {mostrarComoHacerlo && exercise.como_hacerlo && (
        <div className="mt-3 rounded-md bg-bg p-3">
          {exercise.video_url && (
            <video
              src={exercise.video_url}
              autoPlay
              muted
              loop
              playsInline
              className="mb-3 max-h-[70vh] w-full rounded-md bg-black object-contain"
            />
          )}
          <p className="whitespace-pre-line text-sm text-gray-300">{exercise.como_hacerlo}</p>
        </div>
      )}

      {mostrarAlternativa && exercise.alternativa && (
        <div className="mt-3 rounded-md border border-border-strong bg-bg p-3">
          <p className="mb-2 text-[11px] uppercase tracking-wide text-gray-500">
            Alternativa
          </p>
          <h3 className="mb-2 text-sm font-medium text-white">
            {exercise.alternativa.nombre}
          </h3>
          {exercise.alternativa.imagen_url && (
            <div className="mb-3">
              <ImagenEjercicio
                src={exercise.alternativa.imagen_url}
                alt={exercise.alternativa.nombre}
                className="h-56 w-full rounded-md bg-white object-contain"
              />
            </div>
          )}
          {exercise.alternativa.como_hacerlo && (
            <p className="whitespace-pre-line text-sm text-gray-300">
              {exercise.alternativa.como_hacerlo}
            </p>
          )}
          {onCambiarEjercicio && (
            <button type="button" onClick={onCambiarEjercicio} className="mt-3 w-full rounded-md border border-orange-500/60 py-2 text-sm font-medium text-orange-300">
              Hacer este y anotar mis series acá
            </button>
          )}
        </div>
      )}

      {sesion && (
        <>
          {(exercise.sugerencia || exercise.anteriores) && (
            <div className="mt-3 rounded-md border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-300">
              {exercise.anteriores ? (
                <p>
                  La vez pasada ({exercise.anteriores.fecha.slice(8, 10)}/{exercise.anteriores.fecha.slice(5, 7)}):{" "}
                  {exercise.anteriores.series.map((serie) => textoSerie(modalidad, serie)).join(" · ")}
                </p>
              ) : (
                <p>
                  Última vez: {exercise.sugerencia!.pesoAnterior}kg × {exercise.sugerencia!.repsAnterior}
                </p>
              )}
              {exercise.sugerencia && exercise.sugerencia.pesoSugerido !== null && (
                <p className="mt-0.5 text-sky-300/80">Sugerencia orientativa hoy: ~{exercise.sugerencia.pesoSugerido}kg</p>
              )}
            </div>
          )}
          {logsDeHoy.length > 0 && (
            <div className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
              <p className="text-[11px] uppercase tracking-wide text-gray-500">Hoy</p>
              {logsDeHoy.map((log, indice) => {
                const numeroSerie = logsDeHoy.slice(0, indice + 1).filter((l) => l.tipo_serie !== "drop").length;
                const etiquetaSerie =
                  log.tipo_serie === "drop"
                    ? `↳ Bajada ${logsDeHoy.slice(0, indice + 1).filter((l) => l.tipo_serie === "drop" && l.drop_de === log.drop_de).length}`
                    : log.tipo_serie === "dropset"
                      ? `Serie ${numeroSerie} · drop set`
                      : conDropset
                        ? `Serie ${numeroSerie}`
                        : null;
                return editingId === log.id ? (
                  <div key={log.id} className="flex items-center gap-1.5">
                    {modalidad === "tiempo" ? (
                      <input
                        value={editRow.segundos}
                        onChange={(e) => setEditRow((r) => ({ ...r, segundos: e.target.value }))}
                        placeholder="Seg"
                        inputMode="numeric"
                        className="w-16 rounded-md border border-border bg-bg px-2 py-1 text-sm text-white outline-none"
                      />
                    ) : (
                      <input
                        value={editRow.reps}
                        onChange={(e) => setEditRow((r) => ({ ...r, reps: e.target.value }))}
                        placeholder="Reps"
                        inputMode="numeric"
                        className="w-16 rounded-md border border-border bg-bg px-2 py-1 text-sm text-white outline-none"
                      />
                    )}
                    {modalidad === "con_peso" && (
                      <input
                        value={editRow.peso}
                        onChange={(e) => setEditRow((r) => ({ ...r, peso: limpiarDecimal(e.target.value) }))}
                        placeholder="Peso"
                        inputMode="decimal"
                        className="w-16 rounded-md border border-border bg-bg px-2 py-1 text-sm text-white outline-none"
                      />
                    )}
                    {modalidad === "peso_corporal" && (
                      <input
                        value={editRow.lastre}
                        onChange={(e) => setEditRow((r) => ({ ...r, lastre: limpiarDecimal(e.target.value) }))}
                        placeholder="Lastre"
                        inputMode="decimal"
                        className="w-16 rounded-md border border-border bg-bg px-2 py-1 text-sm text-white outline-none"
                      />
                    )}
                    <input
                      value={editRow.rir}
                      onChange={(e) => setEditRow((r) => ({ ...r, rir: e.target.value }))}
                      placeholder="RIR"
                      inputMode="numeric"
                      className="w-14 rounded-md border border-border bg-bg px-2 py-1 text-sm text-white outline-none"
                    />
                    <button
                      disabled={saving}
                      onClick={() => guardarEdicion(log.id)}
                      className="rounded-md bg-white px-2 py-1 text-xs font-medium text-black disabled:opacity-50"
                    >
                      Guardar
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-xs text-gray-500"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div
                    key={log.id}
                    className={`flex items-center justify-between text-sm text-gray-300 ${log.tipo_serie === "drop" ? "pl-4" : ""}`}
                  >
                    <span>
                      {etiquetaSerie && <span className="text-orange-300">{etiquetaSerie} · </span>}
                      {horaDe(log.created_at)} — {textoSerie(modalidad, log)}
                      {log.tipo_serie !== "drop" && <> (RIR {log.rir ?? "-"})</>}
                      {log.lado && (
                        <span className="text-gray-500"> · {labelLado(log.lado)}</span>
                      )}
                      {log.pendiente && <span className="text-amber-300"> · por enviar</span>}
                    </span>
                    <span className="flex gap-3 text-xs">
                      <button onClick={() => empezarEdicion(log)} className="text-gray-400 underline">
                        Editar
                      </button>
                      <BotonBorrar disabled={saving} onConfirmar={() => eliminar(log.id)} />
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
            {sesion.listoParaOtro && (
              <p className="text-sm font-medium text-emerald-300">
                ✓ Completaste {sesion.seriesCompletas} series. Podés seguir acá o pasar a otro
                ejercicio cuando quieras.
              </p>
            )}
            {sesion.descansoHasta ? (
              <DescansoTimer
                hasta={sesion.descansoHasta}
                etiqueta={sesion.etiquetaDescanso}
                onTerminar={sesion.onDescansoTerminado}
                onSaltar={sesion.onSaltarDescanso}
                onSumar={sesion.onSumarDescanso}
              />
            ) : (
              <>
                {sesion.lado && (
                  <p className="text-sm font-medium text-emerald-300">{labelLado(sesion.lado)}</p>
                )}
                {conDropset && !pendiente && !sesion.lado && (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex gap-2">
                      {(["normal", "dropset"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setModoElegido(m)}
                          className={`flex-1 rounded-md border py-1.5 text-xs font-medium ${
                            modo === m
                              ? "border-orange-400 bg-orange-400/15 text-orange-300"
                              : "border-border-strong text-gray-400"
                          }`}
                        >
                          {m === "normal" ? "Serie normal" : "Con drop set"}
                        </button>
                      ))}
                    </div>
                    {modo === "dropset" && (
                      <p className="text-[11px] text-gray-500">
                        Registrá primero la serie pesada al fallo. Después vas a cargar {plan.bajadas}{" "}
                        bajadas seguidas, sin descanso.
                      </p>
                    )}
                  </div>
                )}
                {pendiente && (
                  <div className="flex flex-col gap-1 rounded-md border border-orange-400/40 bg-orange-400/10 p-3">
                    <p className="text-sm font-medium text-orange-300">
                      Bajada {pendiente.numero} de {plan.bajadas} — sin descanso
                    </p>
                    <p className="text-[11px] text-gray-400">
                      Bajá el peso
                      {pesoSugeridoDrop !== null && <> (sugerido: {pesoSugeridoDrop} kg)</>} y seguí al
                      fallo.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        {
                          const u = logsDeHoy[logsDeHoy.length - 1];
                          setCerradoMs(u ? Date.parse(u.created_at) : null);
                        }
                        sesion.onSetGuardado();
                      }}
                      className="self-start text-xs text-gray-400 underline"
                    >
                      Terminar drop set
                    </button>
                  </div>
                )}
                {calentamiento.length > 0 && (
                  <div className="text-xs text-gray-400">
                    <button type="button" onClick={() => setVerCalentamiento((v) => !v)} className="underline">
                      {verCalentamiento ? "Ocultar calentamiento" : "Calentamiento sugerido"}
                    </button>
                    {verCalentamiento && (
                      <div className="mt-1.5 rounded-md border border-border bg-bg p-2">
                        <p className="text-sm text-gray-200">{calentamiento.map((c) => `${String(c.peso).replace(".", ",")} kg × ${c.reps}`).join("  →  ")}</p>
                        <p className="mt-1 text-[11px] text-gray-500">No las anotes: acá se cargan solo las series de trabajo.</p>
                      </div>
                    )}
                  </div>
                )}
                {espejo && !pendiente && (
                  <button type="button" onClick={repetirLaVezPasada} className="self-start rounded-full border border-sky-500/50 px-3 py-1.5 text-xs text-sky-300">
                    ↻ Repetir: {textoSerie(modalidad, espejo)}
                  </button>
                )}
                <div className="flex items-end gap-2">
                  {modalidad === "tiempo" ? (
                    <div className="flex flex-1 flex-col gap-1">
                      <label className="text-[11px] text-gray-500">Segundos</label>
                      <input
                        value={setActivo.segundos}
                        onChange={(e) => setSetActivo((r) => ({ ...r, segundos: e.target.value }))}
                        type="number"
                        inputMode="numeric"
                        className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm text-white outline-none focus:border-border-strong"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col gap-1">
                      <label className="text-[11px] text-gray-500">Reps</label>
                      <input
                        value={setActivo.reps}
                        onChange={(e) => setSetActivo((r) => ({ ...r, reps: e.target.value }))}
                        type="number"
                        inputMode="numeric"
                        className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm text-white outline-none focus:border-border-strong"
                      />
                    </div>
                  )}
                  {modalidad === "con_peso" && (
                    <div className="flex flex-1 flex-col gap-1">
                      <label className="text-[11px] text-gray-500">Peso</label>
                      <input
                        ref={pesoRef}
                        value={setActivo.peso}
                        onChange={(e) => setSetActivo((r) => ({ ...r, peso: limpiarDecimal(e.target.value) }))}
                        type="text"
                        inputMode="decimal"
                        className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm text-white outline-none focus:border-border-strong"
                      />
                    </div>
                  )}
                  {modalidad === "peso_corporal" && (
                    <div className="flex flex-1 flex-col gap-1">
                      <label className="text-[11px] text-gray-500">Lastre (kg extra)</label>
                      <input
                        ref={lastreRef}
                        value={setActivo.lastre}
                        onChange={(e) => setSetActivo((r) => ({ ...r, lastre: limpiarDecimal(e.target.value) }))}
                        type="text"
                        inputMode="decimal"
                        placeholder="opcional"
                        className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-border-strong"
                      />
                    </div>
                  )}
                  <div className={`flex flex-1 flex-col gap-1 ${pendiente ? "hidden" : ""}`}>
                    <label className="text-[11px] text-gray-500">RIR{rirEstimado ? " (estimado)" : ""}</label>
                    <input
                      ref={rirRef}
                      value={setActivo.rir}
                      onChange={(e) => {
                        setRirEstimado(false);
                        setSetActivo((r) => ({ ...r, rir: e.target.value }));
                      }}
                      type="number"
                      inputMode="numeric"
                      className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm text-white outline-none focus:border-border-strong"
                    />
                  </div>
                </div>
                {error && <p className="text-xs text-red-400">{error}</p>}
                {justSaved && <p className="text-xs text-emerald-400">✓ Serie registrada</p>}
                <button
                  disabled={saving || vacio(setActivo)}
                  onClick={registrarSetDeSesion}
                  className="rounded-md bg-emerald-500 px-3 py-2 text-sm font-medium text-black disabled:opacity-50"
                >
                  {saving ? "Guardando..." : pendiente ? "Registrar bajada" : "Registrar serie"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                prepararAlertas();
                sesion.onFinalizarEjercicio();
              }}
              className="rounded-md border border-border-strong py-2 text-sm text-gray-300"
            >
              Finalizar ejercicio
            </button>
          </div>
        </>
      )}
    </div>
  );
}
