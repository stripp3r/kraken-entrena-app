"use client";

import { resumirEntreno, type EjercicioResumible } from "@/lib/resumen-entreno";

const n = (x: number) => x.toLocaleString("es-AR");
const conSigno = (x: number) => `${x > 0 ? "+" : ""}${n(x)}`;
const color = (x: number) => (x > 0 ? "text-emerald-300" : "text-gray-400");

export function ResumenEntreno({
  ejercicios,
  logs,
  enCurso = false,
}: {
  ejercicios: EjercicioResumible[];
  logs: Parameters<typeof resumirEntreno>[1];
  enCurso?: boolean;
}) {
  const r = resumirEntreno(ejercicios, logs, enCurso);
  if (r.filas.length === 0) return null;

  return (
    <section className="rounded-lg border border-border-strong bg-bg-card p-4">
      <h2 className="mb-3 text-center text-xs font-semibold uppercase tracking-wide text-gray-400">Resumen de hoy</h2>

      <div className="grid grid-cols-2 gap-2 text-center">
        <div className="rounded-md bg-bg p-2">
          <p className="text-2xl font-medium tabular-nums text-white">{r.series}</p>
          <p className="text-[11px] text-gray-500">{r.series === 1 ? "serie" : "series"}</p>
        </div>
        <div className="rounded-md bg-bg p-2">
          <p className="text-2xl font-medium tabular-nums text-white">{n(r.kilos)}</p>
          <p className="text-[11px] text-gray-500">kg levantados (peso × reps)</p>
        </div>
      </div>

      {r.comparacion && (
        <p className={`mt-2 text-center text-sm ${color(r.comparacion.kilos)}`}>
          {r.comparacion.kilos === 0
            ? "Los mismos kilos que la última vez."
            : `${conSigno(r.comparacion.kilos)} kg (${conSigno(r.comparacion.porciento)} %) que la última vez, en los mismos ejercicios.`}
        </p>
      )}

      <ul className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
        {r.filas.map((f) => (
          <li key={f.id} className="text-sm">
            <p className="text-white">{f.nombre}</p>
            <p className="text-xs text-gray-500">
              {f.series} {f.series === 1 ? "serie" : "series"}
              {f.kilos !== null && <> · {n(f.kilos)} kg</>}
              {f.faltan > 0 ? (
                <>
                  {" "}
                  · {f.faltan === 1 ? "falta 1 serie" : `faltan ${f.faltan} series`} para comparar
                </>
              ) : f.diferencia === null ? (
                <> · primera vez en este día</>
              ) : (
                <span className={color(f.diferencia)}>
                  {" "}
                  · {f.diferencia === 0 ? "igual que la última vez" : `${conSigno(f.diferencia)} ${f.unidad}`}
                </span>
              )}
            </p>
            {f.records.map((texto) => (
              <p key={texto} className="text-xs text-amber-300">
                🏆 {texto}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
