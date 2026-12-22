"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { tieneConsentimientoSalud } from "@/lib/consentimiento-salud";

export async function subirFotoProgreso(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tenés que iniciar sesión de nuevo." };
  }

  if (!(await tieneConsentimientoSalud(supabase, user.id))) {
    return { error: "Antes de cargar datos de salud tenés que dar tu consentimiento." };
  }

  const fecha = formData.get("fecha") as string;
  const tipo = formData.get("tipo") as "frontal" | "lateral" | "trasera";
  const file = formData.get("file") as File | null;

  if (!file || file.size === 0) {
    return { error: "Elegí una foto para subir." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !["frontal", "lateral", "trasera"].includes(tipo)) {
    return { error: "Revisá la fecha de la foto." };
  }

  // Ni el depósito ni la tabla permiten "pisar" (no hay permiso de modificar): cada subida va a un archivo nuevo y,
  // si ese día ya tenía foto de este tipo, se reemplaza el registro y se borra el archivo anterior.
  const { data: previa } = await supabase
    .from("progress_photos")
    .select("id, storage_path")
    .eq("user_id", user.id)
    .eq("fecha", fecha)
    .eq("tipo", tipo)
    .maybeSingle();

  const extension = (file.name.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const storagePath = `${user.id}/${fecha}-${tipo}-${Date.now()}.${extension}`;

  const { error: uploadError } = await supabase.storage.from("progress-photos").upload(storagePath, file);

  if (uploadError) {
    return { error: "No se pudo subir la foto. Probá de nuevo." };
  }

  const { error: errorBorrar } = previa
    ? await supabase.from("progress_photos").delete().eq("id", previa.id).eq("user_id", user.id)
    : { error: null };
  const { error } = errorBorrar
    ? { error: errorBorrar }
    : await supabase.from("progress_photos").insert({ user_id: user.id, fecha, tipo, storage_path: storagePath });

  if (error) {
    // Se deshace: queda como estaba.
    if (previa && !errorBorrar) {
      await supabase.from("progress_photos").insert({ user_id: user.id, fecha, tipo, storage_path: previa.storage_path });
    }
    await supabase.storage.from("progress-photos").remove([storagePath]);
    return { error: "No se pudo guardar la foto. Probá de nuevo." };
  }

  if (previa) await supabase.storage.from("progress-photos").remove([previa.storage_path]);

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function borrarFotoProgreso(id: number, storagePath: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tenés que iniciar sesión de nuevo." };
  }

  await supabase.storage.from("progress-photos").remove([storagePath]);

  const { error } = await supabase
    .from("progress_photos")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
