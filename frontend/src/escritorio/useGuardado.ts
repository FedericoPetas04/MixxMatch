// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - ESTADO DE LA DISPOSICIÓN
// Hooks para acomodar la app: lo que se recuerda de cómo quedó (barra lateral plegada, panel
// "Mi cadena" abierto), un sí o no guardado en el almacenamiento local de la ventana, y si la
// ventana tiene el ancho suficiente para cada cosa.
// =========================================================================

import { useCallback, useEffect, useState } from 'react';

// Lee un sí o no guardado; si no hay nada o el almacenamiento falla, devuelve el valor inicial
export function leerGuardado(clave: string, inicial: boolean): boolean {
  try {
    const guardado = localStorage.getItem(clave);
    return guardado === null ? inicial : guardado === '1';
  } catch {
    return inicial;
  }
}

// Un sí o no que se recuerda entre sesiones: [valor, cambiar]
export function useGuardado(clave: string, inicial: boolean): [boolean, (valor: boolean) => void] {
  const [valor, setValor] = useState(() => leerGuardado(clave, inicial));

  const cambiar = useCallback((nuevo: boolean) => {
    setValor(nuevo);
    try {
      localStorage.setItem(clave, nuevo ? '1' : '0');
    } catch {
      // Sin almacenamiento: dura lo que la ventana
    }
  }, [clave]);

  return [valor, cambiar];
}

// true mientras la ventana cumple una consulta de CSS (por ejemplo, '(min-width: 1280px)')
export function useConsulta(consulta: string): boolean {
  const [cumple, setCumple] = useState(() => window.matchMedia(consulta).matches);

  useEffect(() => {
    const lista = window.matchMedia(consulta);
    const alCambiar = () => setCumple(lista.matches);
    alCambiar();
    lista.addEventListener('change', alCambiar);
    return () => lista.removeEventListener('change', alCambiar);
  }, [consulta]);

  return cumple;
}
