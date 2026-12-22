// Se muestra al instante mientras el servidor arma la pantalla siguiente: sin esto, al tocar un botón no pasaba nada
// visible hasta que llegaban los datos (todas las pantallas se generan en el servidor).
export default function Cargando() {
  return (
    <main className="flex flex-1 flex-col gap-4 px-5 pt-6" aria-busy="true" aria-label="Cargando">
      <div className="h-8 w-2/3 animate-pulse rounded-lg bg-bg-card" />
      <div className="h-28 w-full animate-pulse rounded-lg bg-bg-card" />
      <div className="h-28 w-full animate-pulse rounded-lg bg-bg-card" />
      <div className="h-16 w-full animate-pulse rounded-lg bg-bg-card" />
    </main>
  );
}
