// =========================================================================
// MIXXMATCH FRONTEND - UNIR CLASES DE TAILWIND
// cn() une clases (también las que van con condición) y resuelve los choques entre ellas: si dos
// clases tocan lo mismo, gana la última ("p-4" y después "p-2" queda en "p-2").
// =========================================================================

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Clases unidas y sin choques
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
