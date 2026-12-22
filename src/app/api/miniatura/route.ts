import { NextResponse, type NextRequest } from "next/server";
import sharp from "sharp";

// Primer cuadro, chico y liviano, de una animación de ejercicio (~10 KB en vez de cientos). La animación completa
// se baja recién cuando la persona la toca (components/imagen-ejercicio.tsx).
// Solo sirve archivos del depósito PÚBLICO "ejercicios": no es un redimensionador de cualquier dirección. Queda
// fuera del proxy de sesión (src/proxy.ts) para que la guarde la caché de Vercel.
const DEPOSITO = "/storage/v1/object/public/ejercicios/";

export async function GET(request: NextRequest) {
  const archivo = request.nextUrl.searchParams.get("f") ?? "";
  if (!/^[\w\-./ ()áéíóúüñÁÉÍÓÚÜÑ]+\.(gif|png|jpe?g|webp)$/i.test(archivo) || archivo.includes("..")) {
    return new NextResponse("Archivo no válido", { status: 400 });
  }

  const ruta = archivo.split("/").map(encodeURIComponent).join("/");
  const origen = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}${DEPOSITO}${ruta}`, { cache: "no-store" });
  if (!origen.ok) return new NextResponse("No encontrado", { status: 404 });

  const imagen = await sharp(Buffer.from(await origen.arrayBuffer()), { pages: 1 })
    .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .webp({ quality: 72 })
    .toBuffer();

  return new NextResponse(new Uint8Array(imagen), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=2592000, s-maxage=31536000",
    },
  });
}
