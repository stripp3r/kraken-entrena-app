import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { permisos } from "@/lib/premium";
import { obtenerUsuario } from "@/lib/supabase/usuario";

export default async function ProgresoPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await obtenerUsuario(supabase);

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("sexo, premium_hasta, golden_perpetuo, premium_origen")
    .eq("id", user.id)
    .single();

  const genero = profile?.sexo === "femenino" ? "femenino" : "masculino";
  const perm = permisos(profile);

  return (
    <main className="flex flex-1 flex-col items-center px-6 py-12">
      <div className="w-full max-w-sm">
        <h1 className="mb-8 text-center font-[family-name:var(--font-display)] text-4xl tracking-wide text-white">
          ANÁLISIS
        </h1>

        <div className="flex flex-col gap-3">
          <Link
            href="/progreso/tu-progreso"
            className="flex items-center gap-4 rounded-lg border border-emerald-700 bg-emerald-950/40 px-5 py-3 text-lg text-white transition-colors hover:border-emerald-500"
          >
            <img src="/section-icons/progreso.png" alt="" className="h-14 w-14 rounded-xl" />
            ¿Progresé?
          </Link>
          <Link
            href="/progreso/medidas"
            className="flex items-center gap-4 rounded-lg border border-border bg-bg-card px-5 py-3 text-lg text-white transition-colors hover:border-border-strong"
          >
            <img
              src={`/section-icons/medidas-${genero}.png`}
              alt=""
              className="h-14 w-14 rounded-xl"
            />
            Medidas
          </Link>
          <Link
            href="/progreso/entrenamiento"
            className="flex items-center gap-4 rounded-lg border border-border bg-bg-card px-5 py-3 text-lg text-white transition-colors hover:border-border-strong"
          >
            <img
              src="/section-icons/analisis-entrenamiento.png"
              alt=""
              className="h-14 w-14 rounded-xl"
            />
            Entrenamiento
          </Link>
          <Link
            href="/progreso/salud"
            className="flex items-center gap-4 rounded-lg border border-border bg-bg-card px-5 py-3 text-lg text-white transition-colors hover:border-border-strong"
          >
            <img src="/section-icons/salud.png" alt="" className="h-14 w-14 rounded-xl" />
            Salud
          </Link>
          <Link
            href="/progreso/historial"
            className={`flex items-center gap-4 rounded-lg border border-border bg-bg-card px-5 py-3 text-lg transition-colors hover:border-border-strong ${perm.historial ? "text-white" : "text-gray-500"}`}
          >
            <img
              src={perm.historial ? "/section-icons/historial.png" : "/section-icons/bloqueado.png"}
              alt=""
              className="h-14 w-14 rounded-xl"
            />
            Historial
          </Link>
        </div>
      </div>
    </main>
  );
}
