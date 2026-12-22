"use server";

import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarCoach } from "@/lib/email";
import { hoyISO } from "@/lib/fecha";

const MAX_AVISOS_POR_DIA = 5;

// Cuando algo falla en el teléfono de un cliente, el coach se entera por email en vez de por una captura. Un mismo
// error avisa una sola vez por día y hay un tope diario. Solo con sesión iniciada; nunca lanza.
export async function reportarError(datos: { mensaje: string; ruta: string; detalle?: string }) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const mensaje = String(datos.mensaje ?? "").slice(0, 300);
    const ruta = String(datos.ruta ?? "").split("?")[0].slice(0, 120); // sin parámetros: pueden llevar datos
    if (!mensaje) return;
    const hoy = hoyISO();

    const { count } = await createAdminClient()
      .from("emails_salientes")
      .select("id", { count: "exact", head: true })
      .eq("tipo", "coach_error_app")
      .like("ref", `${hoy}:%`);
    if ((count ?? 0) >= MAX_AVISOS_POR_DIA) return;

    const huella = createHash("sha1").update(mensaje + ruta).digest("hex").slice(0, 12);
    await avisarCoach({
      tipo: "error_app",
      ref: `${hoy}:${huella}`,
      asunto: `Error en la app (${ruta || "sin pantalla"})`,
      lineas: [
        `Pantalla: ${ruta}`,
        `Error: ${mensaje}`,
        `Cuenta: ${user.email ?? user.id}`,
        datos.detalle ? `Detalle: ${String(datos.detalle).slice(0, 600)}` : "",
        "Se avisa una vez por día por cada error distinto (máximo 5 avisos por día).",
      ].filter(Boolean),
    });
  } catch (e) {
    console.error("reportarError:", e instanceof Error ? e.message : e);
  }
}
