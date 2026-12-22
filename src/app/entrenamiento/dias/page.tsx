import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "@/components/back-link";
import { obtenerUsuario } from "@/lib/supabase/usuario";
import { fechaISO, hoyISO } from "@/lib/fecha";

const LETRAS_DIA = ["A", "B", "C", "D", "E", "F", "G"];

export default async function DiasEntrenamientoPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await obtenerUsuario(supabase);

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("routine_id, routines(nombre, dias)")
    .eq("id", user.id)
    .single();

  const routine = Array.isArray(profile?.routines) ? profile.routines[0] : profile?.routines;

  if (!profile?.routine_id || !routine) {
    redirect("/entrenamiento");
  }

  const dias = LETRAS_DIA.slice(0, routine.dias);

  // Qué día toca: el siguiente al último que se entrenó (o el de hoy, si ya hay series cargadas hoy).
  const { data: ultimo } = await supabase
    .from("workout_logs")
    .select("dia, created_at")
    .eq("user_id", user.id)
    .not("dia", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const indice = ultimo?.dia ? dias.indexOf(ultimo.dia) : -1;
  const enCurso = indice >= 0 && fechaISO(new Date(ultimo!.created_at)) === hoyISO();
  const sugerido = indice < 0 ? null : enCurso ? dias[indice] : dias[(indice + 1) % dias.length];

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="relative mb-2">
          <BackLink href="/entrenamiento" />
          <h1 className="text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
            ENTRENAMIENTO
          </h1>
        </div>
        <p className="mb-8 text-center text-sm text-gray-500">{routine.nombre}</p>

        <div className="flex flex-col gap-3">
          {dias.map((letra) => (
            <Link
              key={letra}
              href={`/entrenamiento/${letra}`}
              className={`rounded-lg border px-5 py-4 text-center text-lg text-white transition-colors ${
                letra === sugerido ? "border-emerald-500 bg-emerald-500/10" : "border-border bg-bg-card hover:border-border-strong"
              }`}
            >
              Día {letra}
              {letra === sugerido && <span className="mt-0.5 block text-xs text-emerald-300">{enCurso ? "En curso hoy" : "Te toca hoy"}</span>}
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
