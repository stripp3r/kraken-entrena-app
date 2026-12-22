import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { requireCoach } from "@/lib/auth/coach";
import { grupoDe, hace, SIN_ACTIVIDAD, type Actividad } from "@/lib/actividad-clientes";
import { actividadDeClientes } from "@/lib/actividad-clientes-servidor";

type ClientePerfil = {
  id: string;
  nombre: string | null;
  apellido: string | null;
  routine_id: number | null;
  routines: { nombre: string } | { nombre: string }[] | null;
};

const SECCIONES = [
  { clave: "frenados", titulo: "Para escribirles", ayuda: "Venían entrenando y llevan una semana o más sin cargar nada.", color: "text-amber-300" },
  { clave: "entrenando", titulo: "Entrenando", ayuda: "Cargaron algo en los últimos 7 días.", color: "text-emerald-300" },
  { clave: "sin", titulo: "Sin actividad", ayuda: "Nunca cargaron o hace más de dos meses.", color: "text-gray-400" },
] as const;

export default async function CoachPage() {
  const { supabase } = await requireCoach();

  const { data: clientes } = await supabase
    .from("profiles")
    .select("id, nombre, apellido, routine_id, routines(nombre)")
    .eq("role", "client")
    .order("nombre", { ascending: true });

  const lista = (clientes ?? []) as ClientePerfil[];
  const actividad = await actividadDeClientes(lista.map((c) => c.id));
  const de = (id: string): Actividad => actividad.get(id) ?? SIN_ACTIVIDAD;

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="relative mb-2">
          <BackLink href="/entrenamiento" />
          <h1 className="text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
            VISTA DE COACH
          </h1>
        </div>
        <p className="mb-8 text-center text-sm text-gray-500">
          Quién está entrenando. Tocá un cliente para ver su rutina y sus récords.
        </p>

        {lista.length === 0 ? (
          <p className="text-center text-sm text-gray-500">
            Todavía no hay clientes registrados.
          </p>
        ) : (
          SECCIONES.map((seccion) => {
            const deEsta = lista.filter((c) => grupoDe(de(c.id)) === seccion.clave);
            if (deEsta.length === 0) return null;
            // Arriba, quien frenó hace menos (es más fácil recuperarlo) o entrenó más esta semana.
            if (seccion.clave === "frenados") deEsta.sort((a, b) => de(a.id).diasSin! - de(b.id).diasSin!);
            if (seccion.clave === "entrenando") deEsta.sort((a, b) => de(b.id).diasSemana - de(a.id).diasSemana);
            return (
              <section key={seccion.clave} className="mb-6">
                <h2 className={`text-sm font-semibold uppercase tracking-wide ${seccion.color}`}>
                  {seccion.titulo} ({deEsta.length})
                </h2>
                <p className="mb-2 text-[11px] text-gray-500">{seccion.ayuda}</p>
                <div className="flex flex-col gap-3">
                  {deEsta.map((c) => {
                    const routine = Array.isArray(c.routines) ? c.routines[0] : c.routines;
                    const a = de(c.id);
                    return (
                      <Link
                        key={c.id}
                        href={`/coach/${c.id}`}
                        className="rounded-lg border border-border bg-bg-card px-5 py-3 text-white transition-colors hover:border-border-strong"
                      >
                        <p className="text-lg">
                          {c.nombre ?? "Sin nombre"} {c.apellido ?? ""}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {routine ? routine.nombre : "Sin rutina asignada"}
                        </p>
                        <p className="mt-1.5 text-xs text-gray-300">
                          {hace(a.diasSin)}
                          {a.diasSemana > 0 && <> · {a.diasSemana} {a.diasSemana === 1 ? "día" : "días"} esta semana</>}
                          {a.records.length > 0 && (
                            <span className="text-amber-300"> · 🏆 {a.records.length} {a.records.length === 1 ? "récord" : "récords"}</span>
                          )}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
