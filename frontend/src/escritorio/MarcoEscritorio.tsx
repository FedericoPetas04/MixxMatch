// =========================================================================
// MIXXMATCH ESCRITORIO (FRONTEND) - MARCO DE LA VENTANA
// Envuelve todas las pantallas en la app de escritorio: arriba la barra de título propia y abajo la
// pantalla, que ocupa el alto que queda (ver las reglas .marco-* en styles/index.css).
// También le pone a la ventana el título de la pantalla actual, le avisa a la app los colores del
// tema (para los botones de la barra de título y para abrir igual la próxima vez) y atiende los
// atajos propios de la app: Ctrl+B (plegar la barra lateral) y Ctrl+1…9 (ir a una sección).
// =========================================================================

import React, { useEffect, useMemo } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { atajoLocal } from '../comandos/atajosLocales';
import { almacen } from '../configuracion/almacen';
import { useTheme } from '../app/components/ThemeProvider';
import { useSeccion } from '../app/pages/dashboard/secciones';
import { puenteEscritorio } from '../plataforma/plataforma';
import { BarraTitulo } from './BarraTitulo';
import { destinoDe, itemsDeNavegacion, tituloDePantalla, tituloDeVentana } from './navegacion';

// Marco común de las pantallas de la app de escritorio
export default function MarcoEscritorio() {
  const { activeTheme } = useTheme();
  const { pathname } = useLocation();
  const { activeTab, vistaAjuste } = useSeccion();
  const items = useMemo(() => itemsDeNavegacion(), []);
  const pantalla = tituloDePantalla(pathname, activeTab, vistaAjuste, items);

  // Colores del tema para la ventana (fondo y botones de la barra de título)
  useEffect(() => {
    const colores = activeTheme.vars as Record<string, string>;
    puenteEscritorio()?.ventana.tema({ fondo: colores['--c-bg'], texto: colores['--c-text'] }).catch(() => {});
  }, [activeTheme]);

  // Atajos propios de la app: Ctrl+B pliega la barra lateral y Ctrl+1…9 va a cada sección
  const navigate = useNavigate();
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const atajo = atajoLocal(e, 'escritorio');
      if (atajo?.tipo === 'plegar') {
        e.preventDefault();
        almacen.cambiar('apariencia.barraPlegada', !almacen.valor('apariencia.barraPlegada')).catch(() => {});
      } else if (atajo?.tipo === 'seccion' && items[atajo.indice]) {
        e.preventDefault();
        navigate(destinoDe(items[atajo.indice]));
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [items, navigate]);

  // Título de la ventana (barra de tareas y Alt+Tab)
  useEffect(() => {
    document.title = tituloDeVentana(pantalla);
  }, [pantalla]);

  return (
    <div className="marco-escritorio flex flex-col overflow-hidden">
      <BarraTitulo pantalla={pantalla} conVolver={!['/dashboard', '/configuracion', '/bienvenida'].some(r => pathname.startsWith(r))} />
      <div className="marco-contenido flex-1 min-h-0 overflow-auto">
        <Outlet />
      </div>
    </div>
  );
}
