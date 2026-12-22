"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { guardarNota } from "@/app/entrenamiento/actions";
import { conConexion } from "@/lib/accion-segura";

export const LARGO_MAXIMO_NOTA = 300;

// Nota propia de la persona sobre un ejercicio ("asiento en el 4"): aparece cada vez que lo vuelve a hacer.
export function NotaEjercicio({ exerciseId, nota }: { exerciseId: number; nota: string }) {
  const router = useRouter();
  const [guardada, setGuardada] = useState(nota);
  const [texto, setTexto] = useState<string | null>(null); // null: no se está editando
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    if (texto === null) return;
    setGuardando(true);
    setError(null);
    const r = await conConexion(() => guardarNota(exerciseId, texto));
    setGuardando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    setGuardada(texto.trim());
    setTexto(null);
    router.refresh();
  }

  if (texto !== null) {
    return (
      <div className="mt-2 flex flex-col gap-2">
        <textarea
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={LARGO_MAXIMO_NOTA}
          rows={2}
          placeholder="Ej: asiento en el 4, agarre ancho"
          aria-label="Nota del ejercicio"
          className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-border-strong"
        />
        {error && <p className="text-xs text-red-400">{error}</p>}
        <div className="flex gap-3">
          <button type="button" disabled={guardando} onClick={guardar} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-black disabled:opacity-50">
            {guardando ? "Guardando..." : "Guardar nota"}
          </button>
          <button type="button" onClick={() => setTexto(null)} className="text-xs text-gray-500">
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return guardada ? (
    <button type="button" onClick={() => setTexto(guardada)} className="mt-2 w-full rounded-md border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-left text-xs text-yellow-200">
      📝 <span className="whitespace-pre-line">{guardada}</span> <span className="text-yellow-200/60 underline">editar</span>
    </button>
  ) : (
    <button type="button" onClick={() => setTexto("")} className="mt-2 text-xs text-gray-400 underline">
      + Agregar nota
    </button>
  );
}
