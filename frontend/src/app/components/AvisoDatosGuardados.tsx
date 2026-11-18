// =========================================================================
// MIXXMATCH FRONTEND - AVISO DE DATOS GUARDADOS (WEB)
// En la web, cuando el servidor no responde y una pantalla muestra la copia guardada de sus datos
// (services/cache.ts), avisa una vez de qué fecha son. Cuando vuelve la conexión, avisa también.
// En la app de escritorio lo dice la barra de título.
// =========================================================================

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { textoFechaCopia, useDatosGuardados } from '../../services/cache';

// No dibuja nada: solo muestra los avisos
export function AvisoDatosGuardados() {
  const desde = useDatosGuardados();
  const anterior = useRef<number | null>(null);

  useEffect(() => {
    if (desde !== null && anterior.current === null) {
      toast.warning(`Sin conexión con el servidor: se muestran los datos guardados el ${textoFechaCopia(desde)}. Hasta que vuelva la conexión no se pueden guardar cambios.`, { id: 'datos-guardados', duration: 10000 });
    } else if (desde === null && anterior.current !== null) {
      toast.success('Volvió la conexión: los datos están al día.', { id: 'datos-guardados' });
    }
    anterior.current = desde;
  }, [desde]);

  return null;
}
