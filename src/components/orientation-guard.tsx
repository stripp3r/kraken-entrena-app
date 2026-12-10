"use client";

import { useEffect, useState } from "react";

// iOS no soporta bloquear la orientación de una PWA (WebKit nunca
// implementó screen.orientation.lock), así que en vez de forzarla -- cosa
// imposible ahí -- tapamos la pantalla cuando el celular está horizontal.
//
// Ojo: `orientation: landscape` se calcula con el tamaño de la ventana, no con
// cómo está sostenido el celular. En Android, con el teclado abierto la ventana
// se achica y puede quedar más ancha que alta: ahí la pantalla se tapaba sola
// mientras la persona escribía. Por eso, con un campo de texto con foco no se tapa.
function hayCampoEnFoco() {
  const el = document.activeElement;
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

export function OrientationGuard() {
  const [horizontal, setHorizontal] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(orientation: landscape)");
    const actualizar = () => setHorizontal(mq.matches && !hayCampoEnFoco());
    actualizar();
    mq.addEventListener("change", actualizar);
    document.addEventListener("focusin", actualizar);
    document.addEventListener("focusout", actualizar);
    return () => {
      mq.removeEventListener("change", actualizar);
      document.removeEventListener("focusin", actualizar);
      document.removeEventListener("focusout", actualizar);
    };
  }, []);

  if (!horizontal) return null;
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-bg px-8 text-center">
      <img src="/kraken-mark.png" alt="" className="h-12 w-12 opacity-70" />
      <p className="text-lg font-medium text-white">Girá tu celular</p>
      <p className="text-sm text-gray-400">
        KRAKEN Entrena está pensada para usarse en vertical.
      </p>
    </div>
  );
}
