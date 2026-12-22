// Supabase devuelve los errores de ingreso y registro en inglés ("Invalid login credentials"). Acá se traducen a
// lo que la persona puede entender y hacer. Lo que no está en la lista cae en un mensaje genérico (nunca en inglés).
const TRADUCCIONES: [RegExp, string][] = [
  [/invalid login credentials/i, "Email o contraseña incorrectos."],
  [/email not confirmed/i, "Todavía no confirmaste tu email. Revisá tu casilla (y el spam)."],
  [/already registered|already been registered|user already exists/i, "Ya hay una cuenta con ese email. Iniciá sesión o recuperá la contraseña."],
  [/password should be at least (\d+)/i, "La contraseña tiene que tener al menos $1 caracteres."],
  [/password should contain/i, "La contraseña es demasiado simple: combiná letras y números."],
  [/weak password|password is known to be|pwned/i, "Esa contraseña es muy común o apareció en filtraciones. Elegí otra."],
  [/unable to validate email|invalid format|email address .* is invalid/i, "Ese email no es válido. Revisalo."],
  [/rate limit|too many requests|only request this after/i, "Hiciste varios intentos seguidos. Esperá unos minutos y probá de nuevo."],
  [/signups? not allowed|signup is disabled/i, "En este momento no se pueden crear cuentas nuevas. Escribinos."],
  [/fetch failed|network|timeout/i, "No se pudo conectar. Revisá la señal y probá de nuevo."],
];

export function errorDeAuth(mensaje: string | null | undefined): string {
  for (const [patron, texto] of TRADUCCIONES) {
    const m = mensaje?.match(patron);
    if (m) return texto.replace("$1", m[1] ?? "");
  }
  return "No pudimos completar la operación. Probá de nuevo en un momento.";
}
