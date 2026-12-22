// Las fotos del teléfono pesan de 2 a 8 MB y el servidor acepta hasta 1 MB por envío: se achican en el teléfono
// antes de subirlas (1600 px de lado mayor alcanza de sobra para comparar fotos de progreso).
export const PESO_MAXIMO_FOTO = 900_000;

export async function achicarFoto(archivo: File): Promise<File> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext("2d")!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    for (const calidad of [0.85, 0.7, 0.5]) {
      const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, "image/jpeg", calidad));
      if (blob && blob.size <= PESO_MAXIMO_FOTO) return new File([blob], "foto.jpg", { type: "image/jpeg" });
    }
    throw new Error("La foto sigue siendo demasiado pesada");
  } finally {
    URL.revokeObjectURL(url);
  }
}
