import Link from "next/link";

export default function NoEncontrada() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
      <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-wide text-white">No encontramos esa pantalla</h1>
      <p className="text-sm text-gray-400">El enlace puede estar mal o la pantalla ya no existe.</p>
      <Link href="/" className="rounded-full bg-white px-6 py-3 text-sm font-medium text-black">
        Ir al inicio
      </Link>
    </main>
  );
}
