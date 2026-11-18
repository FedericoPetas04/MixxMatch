// =========================================================================
// MIXXMATCH FRONTEND - PUNTO DE ENTRADA
// Monta la aplicación de React en el <div id="root"> de index.html y carga los estilos globales.
// En la app de escritorio, además, deja en el registro local los errores que nadie atajó.
// =========================================================================

  import { createRoot } from "react-dom/client";
  import App from "./app/App.tsx";
  import { registrarErroresDeVentana } from "./app/components/ErrorPantalla";
  import "./styles/index.css";

  registrarErroresDeVentana();
  createRoot(document.getElementById("root")!).render(<App />);
  