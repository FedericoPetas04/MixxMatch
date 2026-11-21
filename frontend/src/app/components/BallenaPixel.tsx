// =========================================================================
// MIXXMATCH FRONTEND - BALLENA EN PIXEL ART
// El dibujo del desarrollador (la ballena de la carta de MixxMatch del portfolio personal, sin el
// fondo de la carta): 31 × 15 píxeles, un camino por color. Va en la sección "Sobre mí" de la
// landing. Conviene mostrarla a un múltiplo entero de 31 px de ancho, así cada píxel mide lo mismo.
// =========================================================================

import React from 'react';

// Cada color del dibujo y los píxeles que pinta (rectángulos de 1 de alto)
const PIXELES: [string, string][] = [
  ['#2A1626', 'M10 0h2v1h-2zM9 1h1v1h-1zM12 1h1v1h-1zM19 1h3v1h-3zM27 1h3v1h-3zM8 2h2v1h-2zM12 2h1v1h-1zM18 2h1v1h-1zM22 2h2v1h-2zM25 2h2v1h-2zM30 2h1v1h-1zM6 3h2v1h-2zM13 3h1v1h-1zM19 3h1v1h-1zM24 3h1v1h-1zM29 3h1v1h-1zM5 4h1v1h-1zM15 4h2v1h-2zM20 4h2v1h-2zM27 4h2v1h-2zM4 5h1v1h-1zM17 5h1v1h-1zM22 5h1v1h-1zM26 5h1v1h-1zM3 6h1v1h-1zM9 6h1v1h-1zM12 6h1v1h-1zM18 6h1v1h-1zM22 6h1v1h-1zM26 6h1v1h-1zM2 7h1v1h-1zM8 7h1v1h-1zM13 7h1v1h-1zM19 7h1v1h-1zM21 7h1v1h-1zM25 7h1v1h-1zM1 8h1v1h-1zM8 8h1v1h-1zM13 8h1v1h-1zM20 8h1v1h-1zM25 8h1v1h-1zM1 9h1v1h-1zM8 9h1v1h-1zM13 9h1v1h-1zM24 9h1v1h-1zM0 10h1v1h-1zM5 10h1v1h-1zM9 10h1v1h-1zM12 10h1v1h-1zM24 10h1v1h-1zM0 11h1v1h-1zM2 11h3v1h-3zM10 11h2v1h-2zM24 11h1v1h-1zM0 12h1v1h-1zM24 12h1v1h-1zM0 13h1v1h-1zM24 13h1v1h-1zM1 14h23v1h-23z'],
  ['#F6E7D0', 'M10 1h2v1h-2zM10 2h2v1h-2zM15 2h1v1h-1zM10 3h2v1h-2zM14 3h1v1h-1zM10 4h2v1h-2zM10 5h2v1h-2z'],
  ['#8A8F99', 'M19 2h2v1h-2zM27 2h2v1h-2zM8 3h2v1h-2zM20 3h2v1h-2zM25 3h2v1h-2zM7 4h2v1h-2zM14 4h1v1h-1zM22 4h2v1h-2zM6 5h1v1h-1zM15 5h2v1h-2zM23 5h1v1h-1zM5 6h1v1h-1z'],
  ['#5A5F6E', 'M21 2h1v1h-1zM29 2h1v1h-1zM12 3h1v1h-1zM22 3h2v1h-2zM27 3h2v1h-2zM6 4h1v1h-1zM9 4h1v1h-1zM12 4h2v1h-2zM24 4h3v1h-3zM5 5h1v1h-1zM7 5h3v1h-3zM12 5h3v1h-3zM24 5h2v1h-2zM4 6h1v1h-1zM6 6h3v1h-3zM13 6h5v1h-5zM23 6h3v1h-3zM3 7h5v1h-5zM14 7h5v1h-5zM22 7h3v1h-3zM2 8h4v1h-4zM7 8h1v1h-1zM14 8h6v1h-6zM21 8h4v1h-4zM2 9h4v1h-4zM7 9h1v1h-1zM14 9h10v1h-10zM1 10h4v1h-4zM6 10h3v1h-3zM13 10h11v1h-11zM1 11h1v1h-1zM5 11h2v1h-2zM9 11h1v1h-1zM12 11h12v1h-12zM1 12h1v1h-1zM7 12h12v1h-12zM1 13h1v1h-1zM15 13h1v1h-1z'],
  ['#F28C28', 'M10 6h2v1h-2zM9 7h1v1h-1zM11 7h1v1h-1zM9 8h3v1h-3zM9 9h3v1h-3zM10 10h2v1h-2z'],
  ['#F2A33A', 'M10 7h1v1h-1z'],
  ['#C2412D', 'M12 7h1v1h-1zM12 8h1v1h-1zM12 9h1v1h-1z'],
  ['#1A0D17', 'M6 8h1v1h-1zM6 9h1v1h-1z'],
  ['#E0712B', 'M7 11h2v1h-2z'],
  ['#E8D5B5', 'M2 12h5v1h-5zM2 13h13v1h-13z'],
  ['#474B58', 'M19 12h5v1h-5zM16 13h8v1h-8z']
];

// La ballena, decorativa: el nombre lo pone quien la usa
export function BallenaPixel({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 31 15" shapeRendering="crispEdges" className={className} aria-hidden="true" focusable="false">
      {PIXELES.map(([color, d]) => <path key={color} fill={color} d={d} />)}
    </svg>
  );
}
