// Golden y Mentoría Online se cobran SOLO como suscripción. Si llegan al pago único (un link armado a mano) se los
// manda al cobro que corresponde: como compra suelta daban 3 meses de acceso por el precio de uno.
export function rutaDeSuscripcion(slug: string, proveedor: "mercadopago" | "paypal"): string | null {
  const golden = slug.match(/^golden-(mensual|anual)$/);
  if (golden) return `/api/checkout/golden/${proveedor}?frecuencia=${golden[1]}`;
  const mentoria = slug.match(/^mentoria-online-(basic|vip)$/);
  if (mentoria) return `/api/checkout/mentoria-online/${proveedor}?tier=${mentoria[1]}`;
  return null;
}
