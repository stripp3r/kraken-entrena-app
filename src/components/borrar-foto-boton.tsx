"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { borrarFotoProgreso } from "@/app/evolucion/actions";
import { conConexion } from "@/lib/accion-segura";

export function BorrarFotoBoton({ id, storagePath }: { id: number; storagePath: string }) {
  const router = useRouter();
  const [borrando, setBorrando] = useState(false);

  async function eliminar() {
    setBorrando(true);
    const r = await conConexion(() => borrarFotoProgreso(id, storagePath));
    if (r && "error" in r && r.error) {
      setBorrando(false);
      window.alert(r.error);
      return;
    }
    router.refresh();
  }

  return (
    <button
      disabled={borrando}
      onClick={eliminar}
      className="text-xs text-red-400 underline disabled:opacity-50"
    >
      Borrar
    </button>
  );
}
