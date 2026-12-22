"use client";

// Último respaldo: si falla el diseño general de la app, tiene que traer su propio <html>.
export default function ErrorGeneral({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="es">
      <body style={{ background: "#050505", color: "#fff", fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 32, textAlign: "center" }}>
          <h1 style={{ margin: 0, fontSize: 24 }}>Algo salió mal</h1>
          <p style={{ margin: 0, color: "#9ca3af" }}>Revisá la señal y probá de nuevo.</p>
          <button type="button" onClick={() => retry()} style={{ border: 0, borderRadius: 999, padding: "12px 24px", background: "#fff", color: "#000", fontSize: 14 }}>
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
