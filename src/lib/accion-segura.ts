// Las Server Actions se llaman desde el cliente por red. En un gimnasio la señal se corta seguido: si la llamada
// falla, la promesa se rechaza y, sin atraparla, el botón queda en "Guardando…" para siempre (o salta la pantalla
// de error). Con esto la falla vuelve como un `{ error }` más, que cada pantalla ya sabe mostrar.
import { unstable_rethrow } from "next/navigation";

export const SIN_CONEXION = "No se pudo conectar. Revisá la señal y probá de nuevo.";

export async function conConexion<T>(llamada: () => Promise<T>, mensaje = SIN_CONEXION): Promise<T | { error: string }> {
  try {
    return await llamada();
  } catch (e) {
    unstable_rethrow(e); // un redirect() o notFound() de la acción sigue su curso
    console.error(e);
    return { error: mensaje };
  }
}
