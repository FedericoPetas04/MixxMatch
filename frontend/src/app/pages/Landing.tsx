// =========================================================================
// MIXXMATCH FRONTEND - LANDING (PÁGINA DE INICIO)
// Presentación pública: portada, funciones del programa, comparación web/escritorio, sección
// "Sobre mí" y accesos a crear cuenta o entrar. Incluye el selector de tema.
// =========================================================================

import React, { useRef, useEffect, useState } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { 
  Download, Activity, SlidersHorizontal, Library, Monitor, Globe, Check, X, 
  Code, Terminal, Sparkles, Palette, ArrowRight, AudioLines, FishSymbol, Headphones
} from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router';
import { useTheme, THEMES } from '../components/ThemeProvider';
import { authService, type Usuario } from '../../services/authService';

// Une clases de Tailwind resolviendo conflictos
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Las imágenes se sirven desde frontend/public/img para no avisarle a sitios de terceros cada visita.
// landing-auriculares.jpg: foto de Unsplash (licencia Unsplash: uso libre, sin atribución obligatoria),
// original images.unsplash.com/photo-1699720213476-0e63f5a4d21c.
const FOTO_PORTADA = '/img/landing-auriculares.jpg';

// Retrato del creador: copiá tu foto a frontend/public/img/desarrollador.jpg y poné aquí '/img/desarrollador.jpg'.
// Mientras sea null se muestra un avatar con ícono.
const FOTO_DESARROLLADOR: string | null = null;

// =========================================================================
// COMPONENTE PRINCIPAL
// =========================================================================
export function Landing() {
  const { themeId, setThemeId } = useTheme();
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  useEffect(() => {
    setUsuario(authService.getUsuarioActual());
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <>
      {/* ----------------------------------------------------------------- */}
      {/* 1. EFECTOS AMBIENTALES DE FONDO                                   */}
      {/* ----------------------------------------------------------------- */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className={cn(
          "absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full blur-[140px] transition-colors duration-700",
          "bg-[var(--c-secondary-light)] opacity-60"
        )} />
        <div className={cn(
          "absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[140px] transition-colors duration-700",
          "bg-[var(--c-primary-light)] opacity-60"
        )} />
        <div className={cn(
          "absolute top-[30%] right-[20%] w-[30%] h-[30%] rounded-full blur-[120px] transition-colors duration-700",
          "bg-[var(--c-accent-light)] opacity-60"
        )} />
      </div>

      {/* ----------------------------------------------------------------- */}
      {/* 2. NAVEGACIÓN Y CABECERA (HEADER)                                */}
      {/* ----------------------------------------------------------------- */}
      <header className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300 border-b",
        "bg-[var(--c-header-bg)] border-[var(--c-border)] backdrop-blur-xl shadow-sm"
      )}>
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          
          {/* Logo y Nombre */}
          <div className="flex items-center gap-3 cursor-pointer group" onClick={() => scrollTo('hero')}>
            <div className={cn(
              "w-10 h-10 rounded-[14px] flex items-center justify-center bg-linear-to-br shadow-md transition-transform group-hover:scale-105 group-hover:rotate-3",
              "from-[var(--c-secondary)] to-[var(--c-primary)]"
            )}>
              <Activity className="w-6 h-6 text-white" />
            </div>
            <span className={cn(
              "font-extrabold text-2xl tracking-tight bg-clip-text text-transparent bg-linear-to-r",
              "from-[var(--c-primary)] to-[var(--c-secondary)]"
            )}>
              MixxMatch
            </span>
          </div>

          {/* Menú de Navegación Principal */}
          <nav className="hidden md:flex items-center gap-4">
            <NavLink onClick={() => scrollTo('hero')} label="Inicio" />
            <NavLink onClick={() => scrollTo('features')} label="El Programa" />
            <NavLink onClick={() => scrollTo('comparison')} label="Desktop vs Web" />
            <NavLink onClick={() => scrollTo('about')} label="Sobre Mí" />
            
            <div className="w-px h-6 mx-2 bg-[var(--c-border)]" />
            
            {/* Selector de Tema Dinámico */}
            <div className="relative flex items-center" ref={menuRef}>
              <button
                onClick={() => setIsThemeMenuOpen(!isThemeMenuOpen)}
                className={cn(
                  "p-2.5 rounded-full transition-all duration-300 hover:scale-110 flex items-center justify-center",
                  "bg-[var(--c-card-bg)] hover:bg-[var(--c-card-bg-hover)] text-[var(--c-primary)] shadow-sm border border-[var(--c-border)]"
                )}
                aria-label="Toggle Theme"
              >
                <Palette className="w-5 h-5" />
              </button>
              
              {isThemeMenuOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  className="absolute right-0 top-full mt-3 p-2 bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-xl rounded-2xl w-56 z-50 flex flex-col gap-1"
                >
                  <p className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-[var(--c-text-muted)] border-b border-[var(--c-border)] mb-1">
                    Temas Oficiales
                  </p>
                  {THEMES.map(t => (
                    <button 
                      key={t.id} 
                      onClick={() => { setThemeId(t.id); setIsThemeMenuOpen(false); }}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors",
                        themeId === t.id 
                          ? "bg-[var(--c-primary-light)] text-[var(--c-primary)]" 
                          : "hover:bg-[var(--c-card-bg-hover)] text-[var(--c-text)] hover:text-[var(--c-primary)]"
                      )}
                    >
                      <div className="w-4 h-4 rounded-full border border-black/10 shadow-inner" style={{ backgroundColor: t.hex }} />
                      {t.name}
                    </button>
                  ))}
                </motion.div>
              )}
            </div>

            {/* Acceso a Autenticación */}
          {/* Acceso a Autenticación / Perfil */}
          {usuario ? (
            <Link
              to="/dashboard"
              className={cn(
                "flex items-center gap-2.5 px-4 py-2 rounded-xl font-extrabold text-sm transition-all duration-200 border border-[var(--c-border)]",
                "bg-[var(--c-card-bg)] hover:border-[var(--c-primary)] text-[var(--c-text)] shadow-sm hover:scale-[1.02]"
              )}
            >
              <div className="w-6 h-6 rounded-lg bg-linear-to-br from-[var(--c-secondary)] to-[var(--c-primary)] flex items-center justify-center text-white text-xs font-black shadow-inner">
                {usuario.username.charAt(0).toUpperCase()}
              </div>
              <span className="max-w-[120px] truncate">{usuario.username}</span>
            </Link>
          ) : (
            <Link
              to="/auth"
              className={cn(
                "flex items-center justify-center px-5 py-2.5 rounded-xl font-extrabold text-sm transition-all duration-200",
                "bg-[var(--c-card-bg)] hover:bg-[var(--c-primary-light)] text-[var(--c-text)] hover:text-[var(--c-primary)]"
              )}
            >
              Iniciar Sesión
            </Link>
          )}

            {/* Acceso Directo al Dashboard */}
            <Link 
              to="/dashboard" 
              className={cn(
                "flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-extrabold text-sm transition-all duration-300 shadow-sm",
                "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] hover:opacity-90 hover:scale-105"
              )}
            >
              Abrir App Web <ArrowRight className="w-4 h-4" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 pt-20">
        
        {/* ----------------------------------------------------------------- */}
        {/* 3. SECCIÓN HERO (PRESENTACIÓN PRINCIPAL)                         */}
        {/* ----------------------------------------------------------------- */}
        <section id="hero" className="min-h-[90vh] flex items-center px-6 py-20 max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
            
            {/* Texto y Llamados a la Acción */}
            <motion.div 
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: "easeOut" }}
            >
              <div className={cn(
                "inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold mb-8 shadow-sm transition-all hover:scale-105 cursor-default",
                "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border border-[var(--c-primary-light)]"
              )}>
                <Sparkles className="w-4 h-4 text-[var(--c-accent)]" />
                NMIXX v1.0
              </div>
              <h1 className="text-5xl md:text-7xl font-extrabold leading-[1.15] tracking-tight mb-6">
                Tu música, <br />
                <span className={cn(
                  "bg-clip-text text-transparent bg-linear-to-r",
                  "from-[var(--c-secondary)] via-[var(--c-primary)] to-[var(--c-accent)]"
                )}>
                  exactamente como te gusta.
                </span>
              </h1>
              <p className="text-lg md:text-xl mb-10 max-w-lg leading-relaxed font-medium text-[var(--c-text-muted)]">
                Descubre la aplicación más amigable y potente para audiófilos. Ajusta el sonido de tus auriculares y organiza tu equipo con una sonrisa.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4">
                <Link to="/dashboard" className={cn(
                  "flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-bold text-white shadow-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl active:translate-y-0",
                  "bg-linear-to-r from-[var(--c-secondary)] to-[var(--c-primary)]"
                )}>
                  Explorar App Web
                </Link>
                <button className={cn(
                  "flex items-center justify-center gap-2 px-8 py-4 rounded-2xl font-bold transition-all duration-300 hover:-translate-y-1",
                  "bg-[var(--c-card-bg)] hover:bg-[var(--c-card-bg-hover)] text-[var(--c-text)] shadow-sm border border-[var(--c-border)] hover:shadow-md"
                )}>
                  <Download className="w-5 h-5" />
                  App Desktop
                </button>
              </div>
            </motion.div>

            {/* Imagen Ilustrativa y Tarjeta Flotante */}
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, rotate: -2 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ duration: 0.8, delay: 0.2, type: "spring", stiffness: 100 }}
              className="relative"
            >
              <div className={cn(
                "relative rounded-[2.5rem] p-3 backdrop-blur-md",
                "bg-[var(--c-card-bg)] border border-[var(--c-border)] shadow-2xl"
              )} style={{ boxShadow: `0 20px 50px var(--c-shadow)` }}>
                <img 
                  src={FOTO_PORTADA}
                  alt="Persona disfrutando música con auriculares" 
                  className="rounded-[2rem] w-full h-[500px] object-cover"
                />
                
                <div className={cn(
                  "absolute -bottom-6 -left-6 p-4 rounded-2xl flex items-center gap-4 transition-transform hover:-translate-y-1 cursor-default",
                  "bg-[var(--c-bg)] border border-[var(--c-border)] shadow-xl"
                )}>
                  <div className={cn(
                    "w-12 h-12 rounded-[14px] flex items-center justify-center shadow-inner",
                    "bg-[var(--c-primary-light)] text-[var(--c-primary)]"
                  )}>
                    <Headphones className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--c-text-muted)]">NSWER Preset</p>
                    <p className="font-extrabold text-sm text-[var(--c-text)]">MIXX POP Dynamics 🎲</p>
                  </div>
                </div>
              </div>
            </motion.div>

          </div>
        </section>

        {/* ----------------------------------------------------------------- */}
        {/* 4. SECCIÓN DE CARACTERÍSTICAS                      */}
        {/* ----------------------------------------------------------------- */}
        <section id="features" className="py-24 px-6 relative">
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-20">
              <h2 className="text-3xl md:text-5xl font-extrabold mb-6">Hecho para disfrutar</h2>
              <p className="text-lg md:text-xl max-w-2xl mx-auto font-medium text-[var(--c-text-muted)]">
                MixxMatch convierte los ajustes técnicos complejos en una experiencia visual, sencilla y muy placentera.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <FeatureCard 
                icon={<SlidersHorizontal />}
                title="Ajustes Mágicos"
                description="Ecualizador paramétrico intuitivo. Arrastra las curvas de frecuencia de forma visual para lograr tu sonido ideal sin ser un ingeniero de sonido."
                colorType="secondary"
              />
              <FeatureCard 
                icon={<Library />}
                title="Librería Integrada"
                description="Explora miles de perfiles pre-configurados. Con un solo clic, corrige imperfecciones y resalta lo mejor de tu música, ideal para esos géneros que mezclan dos mundos."
                colorType="primary"
              />
              <FeatureCard 
                icon={<Monitor />}
                title="Tu Rincón Hi-Fi"
                description="Guarda tus diferentes equipos (DACs, amplificadores y auriculares) en un inventario visual hermoso. Cambiar de perfil es tan sorprendente como un 'O.O'."
                colorType="accent"
              />
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------------- */}
        {/* 5. SECCIÓN COMPARATIVA (DESKTOP VS WEB)                          */}
        {/* ----------------------------------------------------------------- */}
        <section id="comparison" className="py-24 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-5xl font-extrabold mb-6">¿Por qué la App de Escritorio?</h2>
              <p className="text-lg md:text-xl max-w-2xl mx-auto font-medium text-[var(--c-text-muted)]">
                La web es fantástica para explorar, pero la aplicación instalada desata el verdadero poder de tu hardware.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Tarjeta Versión Web */}
              <div className={cn(
                "p-10 rounded-[2.5rem] border transition-all duration-300 hover:shadow-lg",
                "bg-[var(--c-card-bg)] border-[var(--c-border)] shadow-sm"
              )}>
                <div className="flex items-center gap-4 mb-8">
                  <div className="p-4 rounded-2xl bg-[var(--c-bg)] border border-[var(--c-border)]">
                    <Globe className="w-7 h-7 text-[var(--c-text-muted)]" />
                  </div>
                  <h3 className="text-2xl font-bold">MixxMatch Web</h3>
                </div>
                
                <ul className="space-y-5">
                  <ComparisonItem text="Acceso rápido y sin instalación" active={true} />
                  <ComparisonItem text="Explorar perfiles" active={true} />
                  <ComparisonItem text="Ecualización a nivel de Windows/Mac" active={false} />
                  <ComparisonItem text="Control nativo de DAC por USB" active={false} />
                  <ComparisonItem text="Modo Audio Bit-Perfect" active={false} />
                </ul>
              </div>

              {/* Tarjeta Versión Escritorio */}
              <div className={cn(
                "p-10 rounded-[2.5rem] relative overflow-hidden transition-all duration-300 hover:-translate-y-2 hover:shadow-2xl",
                "bg-[var(--c-card-bg)] border border-[var(--c-primary-light)]"
              )} style={{ boxShadow: `0 20px 60px var(--c-shadow)` }}>
                <div className={cn(
                  "absolute top-0 left-0 w-full h-1.5",
                  "bg-linear-to-r from-[var(--c-primary)] to-[var(--c-secondary)]"
                )} />
                <div className="flex items-center gap-4 mb-8">
                  <div className="p-4 rounded-2xl shadow-inner bg-[var(--c-secondary-light)] text-[var(--c-secondary-dark)]">
                    <Monitor className="w-7 h-7" />
                  </div>
                  <h3 className={cn(
                    "text-2xl font-extrabold text-transparent bg-clip-text bg-linear-to-r",
                    "from-[var(--c-primary)] to-[var(--c-secondary)]"
                  )}>
                    MixxMatch Desktop
                  </h3>
                </div>
                
                <ul className="space-y-5">
                  <ComparisonItem text="Acceso rápido y sin instalación" active={true} highlight={true} />
                  <ComparisonItem text="Explorar perfiles" active={true} highlight={true} />
                  <ComparisonItem text="Ecualización a nivel de Windows/Mac" active={true} highlight={true} />
                  <ComparisonItem text="Control nativo de DAC por USB" active={true} highlight={true} />
                  <ComparisonItem text="Modo Audio Bit-Perfect" active={true} highlight={true} />
                </ul>

                <button className={cn(
                  "w-full mt-10 py-4 rounded-2xl font-bold transition-all duration-300 hover:scale-[1.02]",
                  "bg-[var(--c-primary-light)] hover:opacity-80 text-[var(--c-primary-dark)] shadow-sm border border-[var(--c-primary-light)]"
                )}>
                  Descárgala Gratis
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------------- */}
        {/* 6. SECCIÓN SOBRE MÍ                                    */}
        {/* ----------------------------------------------------------------- */}
        <section id="about" className="py-24 px-6 relative">
          <div className="max-w-6xl mx-auto">
            <div className={cn(
              "rounded-[3rem] p-8 md:p-16 flex flex-col md:flex-row gap-12 items-center transition-all duration-300",
              "bg-[var(--c-card-bg)] shadow-xl border border-[var(--c-border)]"
            )}>
              <div className="w-48 h-48 md:w-64 md:h-64 shrink-0 relative group">
                <div className={cn(
                  "absolute inset-0 rounded-full blur-2xl opacity-40 transition-opacity group-hover:opacity-70", 
                  "bg-[var(--c-primary)]"
                )} />
                {FOTO_DESARROLLADOR ? (
                  <img
                    src={FOTO_DESARROLLADOR}
                    alt="Retrato del desarrollador"
                    className={cn(
                      "relative w-full h-full object-cover rounded-[2rem] md:rounded-full border-[6px] transition-transform duration-500 group-hover:scale-105",
                      "border-[var(--c-card-bg)] shadow-xl"
                    )}
                  />
                ) : (
                  <div
                    role="img"
                    aria-label="Avatar del desarrollador"
                    className={cn(
                      "relative w-full h-full flex items-center justify-center rounded-[2rem] md:rounded-full border-[6px] transition-transform duration-500 group-hover:scale-105",
                      "border-[var(--c-card-bg)] shadow-xl bg-[var(--c-primary-light)] text-[var(--c-primary)]"
                    )}
                  >
                    <Headphones className="w-20 h-20 md:w-28 md:h-28" strokeWidth={1.5} />
                  </div>
                )}
              </div>
              
              <div className="flex-1 text-center md:text-left">
                <div className="flex items-center justify-center md:justify-start gap-2 mb-5">
                  <div className="p-2 rounded-xl bg-[var(--c-secondary-light)] text-[var(--c-secondary-dark)]">
                    <Terminal className="w-5 h-5" />
                  </div>
                  <span className="font-bold text-sm tracking-widest uppercase opacity-70 text-[var(--c-text-muted)]">Creador & Desarrollador</span>
                </div>
                <h2 className="text-3xl md:text-5xl font-extrabold mb-6">¡Hola! Soy el Desarrollador 👋</h2>
                <p className="text-lg md:text-xl mb-8 leading-relaxed font-medium text-[var(--c-text-muted)]">
                  Quería una herramienta que combinara mi amor por el buen sonido con mi obsesión por las interfaces estéticas. 
                  Así nació MixxMatch: un proyecto hecho con muchísimo cariño para que todos podamos disfrutar de una experiencia de audio premium sin dolores de cabeza.
                </p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4">
                  <Badge icon={<Code className="w-4 h-4"/>} text="Desarrollador de Software" />
                  <Badge icon={<AudioLines className="w-4 h-4" />} text="Amante de la Música" />
                  <Badge icon={<FishSymbol className="w-4 h-4"/>} text="Pasionado por la Tecnología" />
                </div>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* ----------------------------------------------------------------- */}
      {/* 7. PIE DE PÁGINA (FOOTER)                                        */}
      {/* ----------------------------------------------------------------- */}
      <footer className={cn(
        "py-16 text-center border-t mt-12",
        "border-[var(--c-border)] text-[var(--c-text-muted)] bg-[var(--c-bg)]"
      )}>
        <div className="max-w-7xl mx-auto px-6 flex flex-col items-center">
          <div className="flex items-center gap-2 mb-6 group cursor-pointer text-[var(--c-text)] hover:text-[var(--c-primary)] transition-colors">
            <Activity className="w-6 h-6" />
            <span className="font-extrabold text-xl tracking-tight text-current">MixxMatch</span>
          </div>
          <p className="text-base font-medium max-w-sm text-[var(--c-text)]">
            Diseñado con corazón para la comunidad amante del buen sonido.
          </p>
          <p className="text-sm mt-6 opacity-60">
            © {new Date().getFullYear()} MixxMatch. Todos los derechos reservados.
          </p>
        </div>
      </footer>
    </>
  );
}

// =========================================================================
// SUB-COMPONENTES AUXILIARES
// =========================================================================

// Link del menú superior que baja hasta una sección
function NavLink({ label, onClick }: { label: string, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className="text-[15px] font-bold transition-all duration-200 hover:-translate-y-0.5 text-[var(--c-text-muted)] hover:text-[var(--c-primary)]"
    >
      {label}
    </button>
  );
}

// Tarjeta de una función del programa
function FeatureCard({ icon, title, description, colorType }: { icon: React.ReactNode, title: string, description: string, colorType: 'primary' | 'secondary' | 'accent' }) {
  const getColors = () => {
    if (colorType === 'secondary') return "bg-[var(--c-secondary-light)] text-[var(--c-secondary-dark)] border-[var(--c-secondary-light)]";
    if (colorType === 'primary') return "bg-[var(--c-primary-light)] text-[var(--c-primary-dark)] border-[var(--c-primary-light)]";
    return "bg-[var(--c-accent-light)] text-[var(--c-accent)] border-[var(--c-accent-light)]";
  };

  return (
    <div className={cn(
      "p-8 rounded-[2.5rem] border transition-all duration-500 hover:-translate-y-3 group",
      "bg-[var(--c-card-bg)] border-[var(--c-border)] shadow-sm hover:shadow-xl hover:bg-[var(--c-card-bg-hover)]"
    )}>
      <div className={cn(
        "w-16 h-16 rounded-[1.25rem] flex items-center justify-center mb-8 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 border",
        getColors()
      )}>
        {React.cloneElement(icon as React.ReactElement<any>, { className: "w-8 h-8" })}
      </div>
      <h3 className="text-2xl font-extrabold mb-4">{title}</h3>
      <p className="leading-relaxed font-medium text-lg text-[var(--c-text-muted)]">
        {description}
      </p>
    </div>
  );
}

// Fila de la comparación web / escritorio (incluida o no)
function ComparisonItem({ text, active, highlight = false }: { text: string, active: boolean, highlight?: boolean }) {
  return (
    <li className="flex items-center gap-4">
      <div className={cn(
        "shrink-0 w-6 h-6 rounded-full flex items-center justify-center transition-transform hover:scale-110",
        active 
          ? (highlight 
              ? "bg-[var(--c-card-bg)] shadow-sm text-[var(--c-primary)]" 
              : "bg-[var(--c-bg)] text-[var(--c-text-muted)] border border-[var(--c-border)]")
          : "bg-red-50 text-red-500"
      )}>
        {active ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : <X className="w-3.5 h-3.5" strokeWidth={3} />}
      </div>
      <span className={cn(
        "text-base md:text-lg font-semibold",
        active 
          ? (highlight ? "text-[var(--c-text)]" : "text-[var(--c-text-muted)]")
          : "text-[var(--c-text-muted)] line-through opacity-50"
      )}>
        {text}
      </span>
    </li>
  );
}

// Etiqueta chica con ícono
function Badge({ icon, text }: { icon: React.ReactNode, text: string }) {
  return (
    <div className={cn(
      "flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold border transition-all hover:scale-105 cursor-default",
      "bg-[var(--c-badge-bg)] border-[var(--c-badge-border)] text-[var(--c-text-muted)] shadow-sm hover:shadow-md"
    )}>
      {icon}
      {text}
    </div>
  );
}