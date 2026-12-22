// Series de calentamiento sugeridas a partir del peso de trabajo. Orientativas; no se registran (el análisis cuenta
// solo las series de trabajo).

import type { TipoEsfuerzo } from "./descanso";

const ESCALONES: Record<TipoEsfuerzo, { porciento: number; reps: number }[]> = {
  compuesto: [
    { porciento: 50, reps: 8 },
    { porciento: 70, reps: 5 },
    { porciento: 85, reps: 2 },
  ],
  aislado: [{ porciento: 60, reps: 10 }],
};

// Con pesos muy chicos no hace falta aproximarse.
export const PESO_MINIMO_CALENTAMIENTO = 15;

export function calentamientoDe(peso: number, tipo: TipoEsfuerzo): { peso: number; reps: number }[] {
  if (!(peso >= PESO_MINIMO_CALENTAMIENTO)) return [];
  return ESCALONES[tipo].map(({ porciento, reps }) => {
    const exacto = (peso * porciento) / 100;
    // Discos y mancuernas: saltos de 2,5 kg; por debajo de 20 kg, de a 1.
    const paso = exacto >= 20 ? 2.5 : 1;
    return { peso: Math.round(exacto / paso) * paso, reps };
  });
}
