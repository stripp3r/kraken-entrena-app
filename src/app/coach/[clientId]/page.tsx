import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { requireCoach } from "@/lib/auth/coach";
import { hace, SIN_ACTIVIDAD } from "@/lib/actividad-clientes";
import { actividadDeClientes } from "@/lib/actividad-clientes-servidor";

const LETRAS_DIA = ["A", "B", "C", "D", "E", "F", "G"];

export default async function CoachClientePage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { supabase } = await requireCoach();
  const { clientId } = await params;

  const { data: cliente } = await supabase
    .from("profiles")
    .select("nombre, apellido, routine_id, routines(nombre, dias)")
    .eq("id", clientId)
    .eq("role", "client")
    .maybeSingle();

  if (!cliente) {
    notFound();
  }

  const routine = Array.isArray(cliente.routines) ? cliente.routines[0] : cliente.routines;
  // Ya se comprobó arriba que es un cliente.
  const actividad = (await actividadDeClientes([clientId])).get(clientId) ?? SIN_ACTIVIDAD;

  // Formulario de ingreso de la mentoría (si ya lo completó). El coach lo lee
  // por la policy "coach lee formularios de ingreso" (migración 101).
  const { data: ingreso } = await supabase
    .from("formularios_ingreso")
    .select("objetivo, experiencia, dias_por_semana, minutos_por_sesion, lugar, equipamiento, disponibilidad, restricciones, habitos, comentarios, completado_at")
    .eq("user_id", clientId)
    .maybeSingle();
  const filasIngreso: [string, string | number | null][] = ingreso
    ? [
        ["Objetivo", ingreso.objetivo],
        ["Días por semana", ingreso.dias_por_semana],
        ["Minutos por sesión", ingreso.minutos_por_sesion],
        ["Lugar", ingreso.lugar],
        ["Experiencia", ingreso.experiencia],
        ["Equipamiento", ingreso.equipamiento],
        ["Disponibilidad", ingreso.disponibilidad],
        ["Limitaciones", ingreso.restricciones],
        ["Hábitos", ingreso.habitos],
        ["Comentarios", ingreso.comentarios],
      ]
    : [];

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="relative mb-2">
          <BackLink href="/coach" />
          <h1 className="text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
            {cliente.nombre ?? "Cliente"} {cliente.apellido ?? ""}
          </h1>
        </div>

        <div className="mt-6 rounded-lg border border-border bg-bg-card p-4">
          <h2 className="mb-2 text-sm font-medium text-white">Actividad</h2>
          <p className="text-sm text-gray-200">{hace(actividad.diasSin)}</p>
          {actividad.ultimo && (
            <p className="text-xs text-gray-500">
              {actividad.diasSemana} {actividad.diasSemana === 1 ? "día" : "días"} en la última semana · {actividad.diasMes} en las últimas 4
            </p>
          )}
          {actividad.records.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1 border-t border-border pt-3 text-xs">
              {actividad.records.map((r) => (
                <li key={`${r.fecha}-${r.ejercicio}`} className="flex justify-between gap-3">
                  <span className="text-gray-200">
                    🏆 {r.ejercicio} <span className="text-gray-500">({r.fecha.slice(8, 10)}/{r.fecha.slice(5, 7)})</span>
                  </span>
                  <span className="flex-none text-amber-300">{r.serie}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {ingreso && (
          <div className="mt-6 rounded-lg border border-border bg-bg-card p-4">
            <h2 className="mb-2 text-sm font-medium text-white">Formulario de ingreso</h2>
            <dl className="flex flex-col gap-1.5 text-sm">
              {filasIngreso
                .filter(([, v]) => v !== null && v !== "")
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-gray-500">{k}</dt>
                    <dd className="whitespace-pre-line text-gray-200">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
        )}

        {!cliente.routine_id || !routine ? (
          <p className="mt-8 text-center text-sm text-gray-500">
            Este cliente no tiene una rutina asignada todavía.
          </p>
        ) : (
          <>
            <p className="mb-8 text-center text-sm text-gray-500">{routine.nombre}</p>
            <div className="flex flex-col gap-3">
              {LETRAS_DIA.slice(0, routine.dias).map((letra) => (
                <Link
                  key={letra}
                  href={`/coach/${clientId}/${letra}`}
                  className="rounded-lg border border-border bg-bg-card px-5 py-4 text-center text-lg text-white transition-colors hover:border-border-strong"
                >
                  Día {letra}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
