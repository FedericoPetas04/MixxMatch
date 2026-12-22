// =========================================================================
// MIXXMATCH FRONTEND - OPCIONES DE EQUIPOS PARA UN SELECTOR
// Las <option> de un <select> de equipos del catálogo: si el usuario tiene alguno en su inventario,
// esos van primero, en su propio grupo, y el resto del catálogo después. Así no hay que buscar el
// auricular propio entre cientos.
// =========================================================================

import React from 'react';
import { type CatalogItem } from '../../../services/catalogService';

interface Props {
  items: CatalogItem[];
  // ids del inventario del usuario (sin inventario, la lista va tal cual)
  inventario?: string[];
  // Texto de cada opción (por defecto, el nombre del equipo)
  texto?: (item: CatalogItem) => string;
}

// Opciones agrupadas: "Mi inventario" y "Resto del catálogo"
export function OpcionesEquipos({ items, inventario = [], texto = item => item.name }: Props) {
  const opcion = (item: CatalogItem) => <option key={item.id} value={item.id}>{texto(item)}</option>;
  const propios = items.filter(item => inventario.includes(item.id));
  if (propios.length === 0) return <>{items.map(opcion)}</>;
  return (
    <>
      <optgroup label="Mi inventario">{propios.map(opcion)}</optgroup>
      <optgroup label="Resto del catálogo">{items.filter(item => !inventario.includes(item.id)).map(opcion)}</optgroup>
    </>
  );
}
