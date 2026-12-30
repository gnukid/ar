import React, { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '../App';
import { LegalTab } from './LegalModal';

interface QuickStartGuideModalProps {
  onClose: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onOpenFeedback: () => void;
  onNavigateView: (view: 'dashboard' | 'route' | 'science' | 'safety') => void;
}

interface OutlinePoint {
  code: string;
  heading: string;
  detail: string;
}

interface GuideSection {
  id: string;
  number: string;
  shortTitle: string;
  title: string;
  summary: string;
  icon: string;
  points: OutlinePoint[];
  tip?: string;
  action?: {
    label: string;
    icon: string;
    onClick: () => void;
  };
}

const OOTO_LOGO_SRC = '/assets/aistudio/Ooto_Wavelt_Logo-removebg-youtube_b7c44a62.png';
const CONTACT_EMAIL = 'ootoout@gmail.com';

const QuickStartGuideModal: React.FC<QuickStartGuideModalProps> = ({
  onClose,
  onOpenLegal,
  onOpenFeedback,
  onNavigateView,
}) => {
  const nav = useContext(NavigationContext);
  const language = nav?.language ?? 'en';
  const isEs = language === 'es';

  const [expandedIds, setExpandedIds] = useState<string[]>([
    'intro',
    'how-it-works',
    'gps-offline',
    'quick-sighting',
    'binocular-notation',
    'resources',
  ]);
  const [activeSectionId, setActiveSectionId] = useState<string>('intro');

  // Close on Escape key for clean keyboard accessibility
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const sections: GuideSection[] = isEs
    ? [
        {
          id: 'intro',
          number: '01',
          shortTitle: 'Introducción a AuraNav',
          title: 'Introducción a AuraNav por Ooto',
          summary:
            'Qué es la aplicación AuraNav, para quién está diseñada y qué problemas resuelve en campo.',
          icon: 'fa-compass',
          points: [
            {
              code: '1.1',
              heading: 'Qué es AuraNav',
              detail:
                'AuraNav es una aplicación web progresiva (PWA) de navegación marina y terrestre y registro de Ciencia Ciudadana diseñada específicamente para Baja California Sur, el Mar de Cortés y la costa del Pacífico.',
            },
            {
              code: '1.2',
              heading: 'Para qué está diseñada',
              detail:
                'Brinda a capitanes, tripulación, conductores overland, guías naturalistas y observadores ciudadanos conciencia situacional en tiempo real, planificación de rutas y transectos, avisos de Áreas Naturales Protegidas (CONANP / NOM-131) y documentación estructurada de flora y fauna — incluso sin cobertura celular.',
            },
            {
              code: '1.3',
              heading: 'Uso seguro y complementario',
              detail:
                'AuraNav apoya recorridos de campo, observación de vida silvestre y respaldo situacional. Mantén siempre cartas náuticas oficiales y equipo de seguridad reglamentario como referencia primaria en navegación.',
            },
          ],
        },
        {
          id: 'how-it-works',
          number: '02',
          shortTitle: 'Cómo Funciona',
          title: 'Cómo Funciona el Espacio de Trabajo AuraNav',
          summary:
            'Arquitectura intuitiva de barra superior, panel lateral y almacenamiento local sin conexión.',
          icon: 'fa-layer-group',
          points: [
            {
              code: '2.1',
              heading: 'Barra Superior de Control',
              detail:
                'Cambia entre modo Marino (nudos, millas náuticas, profundidad, AIS, fondeo y MOB) y modo Terrestre (km/h, km, elevación), selecciona tu rol de expedición, alterna entre pantalla Light (fondo blanco) y Dark (azul profundo) y cambia entre inglés y español.',
            },
            {
              code: '2.2',
              heading: 'Menú Lateral de Módulos',
              detail:
                'Accede con un toque a Mapa y Carta (brújula), Rutas y Transectos (ruta), Ciencia Ciudadana de Flora y Fauna (binoculares) y Seguridad y BRM (escudo), además de alertas, bitácora, ajustes, comentarios y avisos legales.',
            },
            {
              code: '2.3',
              heading: 'Diseño Offline-First (Primero Sin Conexión)',
              detail:
                'Todos tus avistamientos, recorridos GPS (tracks), rutas y mapas descargados se guardan directamente en el almacenamiento local de tu dispositivo. Cuando regreses a puerto o Wi-Fi, podrás sincronizar o exportar sin perder datos.',
            },
          ],
        },
        {
          id: 'gps-offline',
          number: '03',
          shortTitle: 'GPS Real y Mapas Offline',
          title: 'Uso de GPS en Tiempo Real y Mapas Sin Conexión',
          summary:
            'Cómo activar el receptor GPS de tu dispositivo y preparar cartas antes de salir de cobertura.',
          icon: 'fa-satellite-dish',
          points: [
            {
              code: '3.1',
              heading: 'Activar GPS Real vs. Simulación',
              detail:
                'En la esquina superior izquierda del Mapa y Carta verás tu tarjeta de coordenadas WGS-84. Toca el botón "Simulación" / "GPS Real" (o configúralo en Ajustes) para leer la posición satelital en vivo de tu teléfono o tableta, junto con precisión (±m), velocidad y rumbo. El GPS satelital funciona sin datos móviles.',
            },
            {
              code: '3.2',
              heading: 'Grabar Track y Centrar Posición',
              detail:
                'Usa el botón "Track" en la esquina inferior izquierda para grabar tu trayectoria GPS en tiempo real y el botón de mira (esquina inferior derecha) para mantener el mapa centrado en tu embarcación o vehículo.',
            },
            {
              code: '3.3',
              heading: 'Descargar Mapas y Cartas Sin Conexión',
              detail:
                'Antes de zarpar o entrar a brechas sin señal, abre "Opciones Mapa" (arriba a la derecha) y toca "Regiones y Cartas Offline". Descarga paquetes de mosaicos para zonas de Baja California Sur (La Paz, Espíritu Santo, Cabo Pulmo, Bahía Magdalena) o importa tus propias cartas georreferenciadas.',
            },
            {
              code: '3.4',
              heading: 'Cambiar a Carta Offline en Campo',
              detail:
                'En "Opciones Mapa", cambia el Mapa Base de "Google Maps" a "Carta Offline" para navegar con tus regiones descargadas, contornos de profundidad, marcas OpenSeaMap y polígonos de áreas protegidas sin depender de internet. También puedes abrir tu posición actual en la app nativa de Google Maps.',
            },
          ],
          tip: 'Consejo de campo: descarga tus regiones offline en Wi-Fi antes de salir y prueba el modo "Carta Offline" en puerto para verificar la cobertura.',
          action: {
            label: 'Ir a Mapa y Carta',
            icon: 'fa-compass',
            onClick: () => {
              onClose();
              onNavigateView('dashboard');
            },
          },
        },
        {
          id: 'quick-sighting',
          number: '04',
          shortTitle: 'Marcar Avistamiento',
          title: 'Marcar Avistamiento Rápido (Herramienta Offline)',
          summary:
            'Captura rápida en segundos directamente sobre el mapa mientras navegas o recorres sin señal.',
          icon: 'fa-map-pin',
          points: [
            {
              code: '4.1',
              heading: 'Botón Rápido en el Mapa',
              detail:
                'Toca el botón azul "Marcar Avistamiento" en la parte inferior izquierda del Mapa y Carta. AuraNav captura automáticamente tus coordenadas WGS-84 exactas y la hora UTC/local en ese instante.',
            },
            {
              code: '4.2',
              heading: 'Marcar en Cualquier Punto del Mapa',
              detail:
                'También puedes hacer clic derecho (o pulsación larga en táctil) en cualquier ubicación del mapa y elegir "Registrar Avistamiento Aquí" para fijar un avistamiento a distancia.',
            },
            {
              code: '4.3',
              heading: 'Registro Offline Instantáneo',
              detail:
                'Selecciona la categoría (mamíferos marinos, tortugas, tiburones y rayas, aves, peces o flora costera/desértica), especie, conteo y nota breve. Al guardar, el pin aparece de inmediato en el mapa y queda en cola segura hasta recuperar señal.',
            },
          ],
          action: nav
            ? {
                label: 'Probar Marcar Avistamiento',
                icon: 'fa-binoculars',
                onClick: () => {
                  onClose();
                  nav.openQuickSighting();
                },
              }
            : undefined,
        },
        {
          id: 'binocular-notation',
          number: '05',
          shortTitle: 'Menú Binoculares',
          title: 'Notación Detallada en el Menú de Binoculares',
          summary:
            'Cuaderno científico completo de Flora y Fauna para documentación profunda, fotos y sincronización.',
          icon: 'fa-binoculars',
          points: [
            {
              code: '5.1',
              heading: 'Abrir el Menú de Binoculares',
              detail:
                'Toca el ícono de Binoculares en la barra lateral izquierda para abrir el módulo de Ciencia Ciudadana — Flora y Fauna. Un contador ámbar indica cuántos registros locales están pendientes de sincronizar.',
            },
            {
              code: '5.2',
              heading: 'Notación Científica Profunda',
              detail:
                'Registra o amplía cualquier avistamiento con taxonomía detallada (nombre común y científico), tamaño de grupo, crías o juveniles, comportamiento observado, estado del mar o hábitat, distancia/marcación y metadatos de observador y embarcación/vehículo.',
            },
            {
              code: '5.3',
              heading: 'Evidencia Fotográfica e Identificación con IA',
              detail:
                'Adjunta fotografías de campo a cada registro. Cuando dispongas de conexión, utiliza "Identificar con IA" para asistir en la identificación de especies y notas de conservación.',
            },
            {
              code: '5.4',
              heading: 'Sincronización con Google Sheets / Drive y Exportación',
              detail:
                'Conecta tu cuenta de Google para sincronizar los registros pendientes hacia tu hoja de cálculo de expedición y subir fotos a Drive, o exporta tu base de datos localmente en CSV, GeoJSON o JSON.',
            },
          ],
          action: {
            label: 'Abrir Menú Binoculares',
            icon: 'fa-binoculars',
            onClick: () => {
              onClose();
              onNavigateView('science');
            },
          },
        },
        {
          id: 'resources',
          number: '06',
          shortTitle: 'Uso Limitado y Legal',
          title: 'Declaración de Uso Limitado (Google), Privacidad, Términos y Contacto',
          summary:
            'Cumplimiento de Requisitos de Uso Limitado de Google Workspace para observaciones y fotos subidas, políticas y contacto.',
          icon: 'fa-life-ring',
          points: [
            {
              code: '6.1',
              heading: 'Declaración Afirmativa de Uso Limitado (Observaciones y Fotos Subidas)',
              detail:
                'AuraNav cumple estrictamente con la Política de Datos de Usuario de los Servicios API de Google, incluidos los requisitos de Uso Limitado, para todas las contribuciones de observaciones de campo y fotografías subidas mediante Google Sheets y Google Drive.',
            },
            {
              code: '6.2',
              heading: 'Política de Privacidad y Términos de Servicio',
              detail:
                'Consulta cómo AuraNav protege tus datos de ubicación, registros locales y permisos opcionales de Google Workspace, así como las condiciones de uso en campo.',
            },
            {
              code: '6.3',
              heading: 'Formulario de Comentarios y Soporte Directo',
              detail:
                'Envía sugerencias, reportes de especies o problemas técnicos mediante el Formulario de Comentarios integrado, o escribe directamente a ootoout@gmail.com.',
            },
          ],
        },
      ]
    : [
        {
          id: 'intro',
          number: '01',
          shortTitle: 'Meet AuraNav',
          title: 'Introduction to AuraNav by Ooto',
          summary:
            'What the AuraNav application is, what it is intended for, and how it supports Baja California Sur field work.',
          icon: 'fa-compass',
          points: [
            {
              code: '1.1',
              heading: 'What AuraNav Is',
              detail:
                'AuraNav is an offline-ready marine and overland field navigation and Citizen Science web application (PWA) built by Ooto for Baja California Sur, the Sea of Cortez, and Pacific coastal touring.',
            },
            {
              code: '1.2',
              heading: 'What It Is Intended For',
              detail:
                'Designed for vessel captains, crew, overland drivers, naturalist guides, and citizen science observers to combine live positioning, route and survey transect planning, CONANP / NOM-131 protected-area awareness, and structured Flora & Fauna logging—even miles beyond cellular coverage.',
            },
            {
              code: '1.3',
              heading: 'Field Navigation Companion',
              detail:
                'AuraNav provides streamlined situational awareness and field documentation. Always retain official nautical charts, VHF communications, and certified safety equipment as your primary navigation reference.',
            },
          ],
        },
        {
          id: 'how-it-works',
          number: '02',
          shortTitle: 'How It Works',
          title: 'How the AuraNav Workspace Works',
          summary:
            'A clean shell built around a top control ribbon, left module rail, and resilient offline-first storage.',
          icon: 'fa-layer-group',
          points: [
            {
              code: '2.1',
              heading: 'Top Expedition Ribbon',
              detail:
                'Switch seamlessly between Marine mode (knots, NM, depth, AIS, Anchor Watch, MOB) and Land mode (km/h, km, elevation), set your expedition role, toggle Light (white background) or Dark (deep blue) display for sun glare or night watch, and switch between English and Español.',
            },
            {
              code: '2.2',
              heading: 'Left Navigation Rail',
              detail:
                'Move between Chart & Map (compass), Routes & Transects (route), Flora & Fauna Citizen Science (binoculars), and Safety & BRM (shield), with instant access to Alerts, Expedition Log, Settings, Feedback, and Legal policies at the bottom.',
            },
            {
              code: '2.3',
              heading: 'Offline-First Data Persistence',
              detail:
                'Sightings, recorded GPS tracks, custom routes, and downloaded chart regions are stored locally on your device. You can work continuously offshore or off-grid and sync or export whenever connectivity returns.',
            },
          ],
        },
        {
          id: 'gps-offline',
          number: '03',
          shortTitle: 'GPS & Offline Maps',
          title: 'Using Real-Time GPS and Offline Maps',
          summary:
            'Connect to your device satellite GPS and pre-cache Baja Sur charts before leaving signal.',
          icon: 'fa-satellite-dish',
          points: [
            {
              code: '3.1',
              heading: 'Switch to Real-Time Device GPS',
              detail:
                'In the top-left coordinate card on Chart & Map, tap the "Demo Sim" / "Live GPS" toggle (or select Live Device GPS in Settings). AuraNav reads live WGS-84 coordinates, fix accuracy (±m), speed, and heading directly from your device GPS receiver—no cellular or Wi-Fi required for satellite lock.',
            },
            {
              code: '3.2',
              heading: 'Track Recording & Auto-Center',
              detail:
                'Tap "Rec Track" (bottom-left) to capture a live GPS breadcrumb trail of your passage or overland route, and tap the crosshair button (bottom-right) to lock the chart onto your live position.',
            },
            {
              code: '3.3',
              heading: 'Download Offline Map Regions Before Departure',
              detail:
                'While on Wi-Fi, open "Map Options" (top-right of Chart & Map) and select "Offline Regions & Charts". Download map tile packs for your Baja California Sur operating zones (e.g., La Paz Bay, Isla Espíritu Santo, Cabo Pulmo, Magdalena Bay) or import custom geo-referenced chart overlays.',
            },
            {
              code: '3.4',
              heading: 'Operate with the Offline Chart',
              detail:
                'Inside "Map Options", switch Base Map from "Google Maps" to "Offline Chart" to render cached tiles, depth contours, OpenSeaMap seamarks, and CONANP protected zones without internet. You can also hand off your live coordinate via "Open in Google Maps App" if you keep offline areas there.',
            },
          ],
          tip: 'Field tip: download your operating regions while on marina or hotel Wi-Fi, then briefly switch to "Offline Chart" to verify your cached coverage before departing.',
          action: {
            label: 'Open Chart & Map',
            icon: 'fa-compass',
            onClick: () => {
              onClose();
              onNavigateView('dashboard');
            },
          },
        },
        {
          id: 'quick-sighting',
          number: '04',
          shortTitle: 'Mark Sighting',
          title: 'Mark Sighting with the Quick Offline Tool',
          summary:
            'Capture time-stamped, GPS-tagged wildlife and flora encounters in seconds—even with zero signal.',
          icon: 'fa-map-pin',
          points: [
            {
              code: '4.1',
              heading: 'One-Tap "Mark Sighting" on the Chart',
              detail:
                'Tap the blue "Mark Sighting" button at the bottom-left of Chart & Map. AuraNav immediately locks in your current WGS-84 GPS position and timestamp so you never miss a fast-moving encounter.',
            },
            {
              code: '4.2',
              heading: 'Pin Any Location Directly on the Map',
              detail:
                'Right-click (or long-press on touchscreens) anywhere on the chart and choose "Log Sighting Here" to mark an offshore blow, reef site, or ridge observation away from your vessel or vehicle.',
            },
            {
              code: '4.3',
              heading: 'Instant Offline Queueing',
              detail:
                'Select the category (Marine Mammals, Sea Turtles, Sharks & Rays, Reef & Fish, Seabirds, Coastal/Desert Flora), species, count, and quick field note. Saving pins the sighting immediately to your chart and stores it safely offline until synced.',
            },
          ],
          action: nav
            ? {
                label: 'Try Mark Sighting',
                icon: 'fa-binoculars',
                onClick: () => {
                  onClose();
                  nav.openQuickSighting();
                },
              }
            : undefined,
        },
        {
          id: 'binocular-notation',
          number: '05',
          shortTitle: 'Binocular Menu',
          title: 'In-Depth Mark Sighting Notation via the Binocular Menu',
          summary:
            'Open the full Citizen Science Flora & Fauna notebook for rich scientific records, photos, and sync.',
          icon: 'fa-binoculars',
          points: [
            {
              code: '5.1',
              heading: 'Open the Binocular Menu',
              detail:
                'Click the Binoculars icon in the left navigation rail to enter the Flora & Fauna Citizen Science workspace. When offline sightings are waiting to upload, an amber counter badge appears on the binoculars icon.',
            },
            {
              code: '5.2',
              heading: 'Comprehensive Scientific Notation',
              detail:
                'Create new detailed logs or enrich existing quick marks with full taxonomic details (common and scientific names), group counts, calves/juveniles, observed behavior, sea state or habitat conditions, distance/bearing, and observer plus vessel or vehicle metadata.',
            },
            {
              code: '5.3',
              heading: 'Field Photos & Optional AI Species Assist',
              detail:
                'Attach field photographs to any sighting record. When online, use "Identify with AI" to assist with species verification and regional conservation notes.',
            },
            {
              code: '5.4',
              heading: 'Google Sheets & Drive Sync or Local Export',
              detail:
                'Sign in with Google when back in coverage to sync queued offline records into your expedition Google Sheet and Drive folder, or export your field dataset anytime as CSV, GeoJSON, or JSON.',
            },
          ],
          action: {
            label: 'Open Binocular Menu',
            icon: 'fa-binoculars',
            onClick: () => {
              onClose();
              onNavigateView('science');
            },
          },
        },
        {
          id: 'resources',
          number: '06',
          shortTitle: 'Limited Use & Links',
          title: 'Limited Use Compliance, Privacy, Terms & Contact',
          summary:
            'Affirmative Google Workspace Limited Use disclosure for contributed observations and uploaded photos, plus policies and contact.',
          icon: 'fa-life-ring',
          points: [
            {
              code: '6.1',
              heading: 'Google Workspace Limited Use Compliance (Observations & Uploaded Photos)',
              detail:
                'AuraNav strictly complies with the Google API Services User Data Policy, including the Limited Use requirements, for all user-contributed field observations and uploaded photos synced via Google Sheets and Google Drive.',
            },
            {
              code: '6.2',
              heading: 'Privacy Policy & Terms of Service',
              detail:
                'Inspect how AuraNav handles device GPS coordinates, offline local storage, and optional Google Workspace sync permissions, along with full Terms of Service.',
            },
            {
              code: '6.3',
              heading: 'Feedback Form & Direct Email Support',
              detail:
                'Use the built-in Feedback Form to report bugs, suggest Baja Sur layers, or share expedition feedback—or reach Ooto directly via email at ootoout@gmail.com.',
            },
          ],
        },
      ];

  const allExpanded = expandedIds.length === sections.length;

  const toggleSection = (id: string) => {
    setActiveSectionId(id);
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const jumpToSection = (id: string) => {
    setActiveSectionId(id);
    setExpandedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    const el = document.getElementById(`quickstart-section-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds([]);
    } else {
      setExpandedIds(sections.map((s) => s.id));
    }
  };

  const activeIndex = Math.max(
    0,
    sections.findIndex((s) => s.id === activeSectionId)
  );

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auranav-quickstart-title"
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 z-50 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-4xl max-h-full overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
      >
        {/* Branded Header */}
        <header className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={OOTO_LOGO_SRC}
              alt="Ooto Logo"
              className="h-7 sm:h-8 w-auto object-contain brightness-0 dark:invert shrink-0"
            />
            <div className="h-7 w-px bg-slate-300 dark:bg-navy-700 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="auranav-quickstart-title"
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-tight"
                >
                  {isEs ? 'Guía Rápida de Ayuda AuraNav' : 'AuraNav Quick Start Help Guide'}
                </h2>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                AuraNav by Ooto <span aria-hidden="true">·</span> Baja California Sur{' '}
                <span aria-hidden="true">·</span>{' '}
                {isEs ? 'Navegación y Ciencia Ciudadana' : 'Navigation & Citizen Science'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleExpandAll}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors whitespace-nowrap"
            >
              <i className={`fas ${allExpanded ? 'fa-compress-alt' : 'fa-expand-alt'} text-[11px]`}></i>
              <span>
                {allExpanded
                  ? isEs
                    ? 'Contraer todo'
                    : 'Collapse all'
                  : isEs
                    ? 'Expandir todo'
                    : 'Expand all'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEs ? 'Cerrar guía rápida' : 'Close quick start guide'}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-navy-800 hover:text-slate-900 dark:hover:text-white text-xl leading-none transition-colors"
            >
              &times;
            </button>
          </div>
        </header>

        {/* Body: Left Iterative Outline Index + Right Detailed Sections */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Desktop Left Outline Rail */}
          <nav
            aria-label={isEs ? 'Índice de la guía' : 'Guide outline'}
            className="hidden md:flex md:w-60 shrink-0 flex-col bg-slate-50/70 dark:bg-navy-950/60 border-r border-slate-200 dark:border-navy-800 p-3 overflow-y-auto"
          >
            <p className="px-2.5 pb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isEs ? 'Esquema Paso a Paso' : 'Step-by-Step Outline'}
            </p>
            <ol className="space-y-1">
              {sections.map((section) => {
                const isActive = activeSectionId === section.id;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      onClick={() => jumpToSection(section.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center gap-2.5 ${
                        isActive
                          ? 'bg-cyan-50 dark:bg-cyan-950/70 text-cyan-900 dark:text-cyan-200 font-semibold border border-cyan-300/80 dark:border-cyan-500/40'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-navy-800/80 border border-transparent'
                      }`}
                    >
                      <span className="font-mono text-[11px] tabular-nums text-cyan-700 dark:text-cyan-400 shrink-0">
                        {section.number}
                      </span>
                      <span className="truncate">{section.shortTitle}</span>
                    </button>
                  </li>
                );
              })}
            </ol>

            {/* Quick Support Links in Rail */}
            <div className="mt-auto pt-4 border-t border-slate-200 dark:border-navy-800 space-y-1.5">
              <p className="px-2.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {isEs ? 'Enlaces Rápidos' : 'Quick Links'}
              </p>
              <button
                type="button"
                onClick={() => onOpenLegal('limited-use')}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-navy-800 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors flex items-center gap-2"
              >
                <i className="fas fa-check-circle w-3.5 text-center text-cyan-600 dark:text-cyan-400"></i>
                <span>{isEs ? 'Uso Limitado (Google)' : 'Limited Use Statement'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-navy-800 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors flex items-center gap-2"
              >
                <i className="fas fa-user-shield w-3.5 text-center text-slate-500 dark:text-slate-400"></i>
                <span>{isEs ? 'Privacidad' : 'Privacy Policy'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-navy-800 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors flex items-center gap-2"
              >
                <i className="fas fa-file-contract w-3.5 text-center text-slate-500 dark:text-slate-400"></i>
                <span>{isEs ? 'Términos de Servicio' : 'Terms of Service'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenFeedback}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-navy-800 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors flex items-center gap-2"
              >
                <i className="fas fa-comment-dots w-3.5 text-center text-slate-500 dark:text-slate-400"></i>
                <span>{isEs ? 'Formulario de Comentarios' : 'Feedback Form'}</span>
              </button>
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('AuraNav Inquiry')}`}
                className="w-full text-left px-2.5 py-1.5 rounded-md text-xs text-cyan-700 dark:text-cyan-300 hover:bg-slate-200/60 dark:hover:bg-navy-800 transition-colors flex items-center gap-2 font-medium"
              >
                <i className="fas fa-envelope w-3.5 text-center"></i>
                <span className="truncate">{CONTACT_EMAIL}</span>
              </a>
            </div>
          </nav>

          {/* Mobile Compact Section Jump Strip */}
          <div className="md:hidden flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-navy-950/70 border-b border-slate-200 dark:border-navy-800 overflow-x-auto shrink-0">
            {sections.map((section) => {
              const isActive = activeSectionId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => jumpToSection(section.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-cyan-600 text-white'
                      : 'bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {section.number}. {section.shortTitle}
                </button>
              );
            })}
          </div>

          {/* Scrollable Outline Content */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
            {/* Brand Intro Banner */}
            <div className="rounded-xl bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <img
                    src={OOTO_LOGO_SRC}
                    alt="Ooto Brand Logo"
                    className="h-6 w-auto object-contain brightness-0 dark:invert"
                  />
                  <span className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                    AuraNav
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    <span aria-hidden="true">·</span> {isEs ? 'Guía Interactiva' : 'Interactive Field Manual'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed max-w-2xl">
                  {isEs
                    ? 'Sigue este esquema paso a paso para dominar la navegación con GPS en tiempo real, las cartas offline de Baja California Sur y el registro de avistamientos de flora y fauna.'
                    : 'Follow this step-by-step outline to navigate with real-time GPS or offline charts across Baja California Sur, mark sightings instantly offshore, and log in-depth Citizen Science observations.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    nav?.openOnboarding();
                  }}
                  className="px-3 py-2 rounded-lg bg-white dark:bg-navy-900 hover:bg-slate-100 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
                >
                  <i className="fas fa-sliders-h mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                  {isEs ? 'Configuración Rápida' : 'Quick Setup'}
                </button>
              </div>
            </div>

            {/* Iterative Outline Sections */}
            <div className="space-y-3">
              {sections.map((section) => {
                const isExpanded = expandedIds.includes(section.id);
                return (
                  <section
                    key={section.id}
                    id={`quickstart-section-${section.id}`}
                    className="rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950/50 overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(section.id)}
                      aria-expanded={isExpanded}
                      className="w-full px-4 py-3.5 text-left flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-navy-800/60 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono text-xs font-bold tabular-nums text-cyan-700 dark:text-cyan-400 mt-0.5 shrink-0">
                          {section.number}.
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                            {section.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {section.summary}
                          </p>
                        </div>
                      </div>
                      <span className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
                        <i
                          className={`fas fa-chevron-down text-xs transition-transform duration-150 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        ></i>
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-4 sm:px-5 pb-4 pt-1 border-t border-slate-100 dark:border-navy-800/80 space-y-3.5">
                        <ol className="space-y-3 pt-2">
                          {section.points.map((point) => (
                            <li
                              key={point.code}
                              className="grid grid-cols-[2.25rem_1fr] gap-2 items-baseline"
                            >
                              <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                                {point.code}
                              </span>
                              <div className="space-y-0.5">
                                <h4 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {point.heading}
                                </h4>
                                <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                                  {point.detail}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ol>

                        {section.tip && (
                          <div className="rounded-lg bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            <span className="font-semibold text-cyan-800 dark:text-cyan-300 mr-1.5">
                              {isEs ? 'Nota práctica:' : 'Field note:'}
                            </span>
                            {section.tip}
                          </div>
                        )}

                        {section.id === 'resources' && (
                          <div className="space-y-3 pt-1">
                            {/* Affirmative Google Workspace Limited Use Statement */}
                            <div
                              id="quickstart-limited-use-statement"
                              className="rounded-xl bg-cyan-50/90 dark:bg-cyan-950/40 border border-cyan-300 dark:border-cyan-500/40 p-3.5 sm:p-4 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <h4 className="text-xs sm:text-sm font-bold text-cyan-900 dark:text-cyan-200 flex items-center gap-1.5">
                                  <i className="fas fa-shield-alt text-cyan-700 dark:text-cyan-400"></i>
                                  <span>
                                    {isEs
                                      ? 'Declaración Afirmativa — Requisitos de Uso Limitado de Google Workspace'
                                      : 'Affirmative Compliance Statement — Google Workspace Limited Use'}
                                  </span>
                                </h4>
                                <a
                                  href="/limited-use"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-mono text-cyan-800 dark:text-cyan-300 underline hover:opacity-80 shrink-0"
                                >
                                  /limited-use <i className="fas fa-external-link-alt text-[9px] ml-0.5"></i>
                                </a>
                              </div>

                              <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white bg-white dark:bg-navy-900 border border-cyan-200 dark:border-cyan-500/30 rounded-lg px-3 py-2.5 leading-relaxed">
                                &ldquo;The use of raw or derived user data received from Workspace APIs will adhere to the{' '}
                                <a
                                  href="https://developers.google.com/terms/api-services-user-data-policy"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-cyan-700 dark:text-cyan-300 underline"
                                >
                                  Google User Data Policy
                                </a>
                                , including the Limited Use requirements.&rdquo;
                              </p>

                              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                {isEs
                                  ? 'Esta declaración afirmativa aplica a todas las contribuciones de observaciones de campo (avistamientos, coordenadas y notas) y fotografías subidas por los usuarios hacia sus propios archivos de Google Sheets y Google Drive mediante el alcance restringido drive.file. AuraNav nunca vende estos datos ni los usa para publicidad o entrenamiento de modelos de IA.'
                                  : 'This affirmative disclosure applies to all user contributions of field observations (sightings, coordinates, and notation) and uploaded photos synced to your own Google Sheets and Google Drive files via the restricted drive.file scope. AuraNav never sells this data or uses it for advertising or generalized AI/ML training.'}
                              </p>

                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenLegal('limited-use')}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
                                >
                                  <i className="fas fa-check-circle"></i>
                                  <span>
                                    {isEs
                                      ? 'Abrir Declaración de Uso Limitado'
                                      : 'View Full Limited Use Statement'}
                                  </span>
                                </button>
                                <a
                                  href="/limited-use"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-navy-900 hover:bg-slate-100 dark:hover:bg-navy-800 border border-cyan-300 dark:border-cyan-500/40 text-xs font-semibold text-cyan-900 dark:text-cyan-200 transition-colors"
                                >
                                  <i className="fas fa-external-link-alt text-[10px]"></i>
                                  <span>
                                    {isEs
                                      ? 'Página Pública (/limited-use)'
                                      : 'Public Web Link (/limited-use)'}
                                  </span>
                                </a>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenLegal('privacy')}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-navy-900 dark:hover:bg-navy-800 border border-slate-200 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                              >
                                <span className="flex items-center gap-2">
                                  <i className="fas fa-user-shield text-cyan-600 dark:text-cyan-400"></i>
                                  <span>{isEs ? 'Política de Privacidad' : 'Privacy Policy'}</span>
                                </span>
                                <i className="fas fa-arrow-right text-[11px] text-slate-400"></i>
                              </button>

                              <button
                                type="button"
                                onClick={() => onOpenLegal('terms')}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-navy-900 dark:hover:bg-navy-800 border border-slate-200 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                              >
                                <span className="flex items-center gap-2">
                                  <i className="fas fa-file-contract text-cyan-600 dark:text-cyan-400"></i>
                                  <span>{isEs ? 'Términos de Servicio' : 'Terms of Service'}</span>
                                </span>
                                <i className="fas fa-arrow-right text-[11px] text-slate-400"></i>
                              </button>

                              <button
                                type="button"
                                onClick={onOpenFeedback}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-navy-900 dark:hover:bg-navy-800 border border-slate-200 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                              >
                                <span className="flex items-center gap-2">
                                  <i className="fas fa-comment-dots text-cyan-600 dark:text-cyan-400"></i>
                                  <span>{isEs ? 'Abrir Formulario de Comentarios' : 'Open Feedback Form'}</span>
                                </span>
                                <i className="fas fa-arrow-right text-[11px] text-slate-400"></i>
                              </button>

                              <a
                                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('AuraNav Support & Field Inquiry')}`}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:hover:bg-cyan-900/70 border border-cyan-300 dark:border-cyan-500/50 text-xs font-semibold text-cyan-900 dark:text-cyan-200 transition-colors"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <i className="fas fa-envelope text-cyan-700 dark:text-cyan-400 shrink-0"></i>
                                  <span className="truncate">{CONTACT_EMAIL}</span>
                                </span>
                                <i className="fas fa-external-link-alt text-[10px] shrink-0"></i>
                              </a>
                            </div>
                          </div>
                        )}

                        {section.action && (
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={section.action.onClick}
                              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition-colors"
                            >
                              <i className={`fas ${section.action.icon}`}></i>
                              <span>{section.action.label}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer: Legal, Feedback, Email Contact & Iterative Step Controls */}
        <footer className="px-4 sm:px-6 py-3 bg-slate-50 dark:bg-navy-950 border-t border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => onOpenLegal('limited-use')}
              className="text-cyan-700 dark:text-cyan-300 hover:underline font-semibold"
            >
              {isEs ? 'Uso Limitado' : 'Limited Use'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-cyan-700 dark:hover:text-cyan-300 underline font-medium"
            >
              {isEs ? 'Privacidad' : 'Privacy'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="hover:text-cyan-700 dark:hover:text-cyan-300 underline font-medium"
            >
              {isEs ? 'Términos' : 'Terms'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenFeedback}
              className="hover:text-cyan-700 dark:hover:text-cyan-300 underline font-medium"
            >
              {isEs ? 'Comentarios' : 'Feedback Form'}
            </button>
            <span aria-hidden="true">·</span>
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('AuraNav Inquiry')}`}
              className="text-cyan-700 dark:text-cyan-300 hover:underline font-medium"
            >
              {CONTACT_EMAIL}
            </a>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => {
                if (activeIndex > 0) jumpToSection(sections[activeIndex - 1].id);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <i className="fas fa-arrow-left mr-1"></i>
              {isEs ? 'Anterior' : 'Prev'}
            </button>
            <button
              type="button"
              disabled={activeIndex >= sections.length - 1}
              onClick={() => {
                if (activeIndex < sections.length - 1) jumpToSection(sections[activeIndex + 1].id);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-navy-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              {isEs ? 'Siguiente' : 'Next'}
              <i className="fas fa-arrow-right ml-1"></i>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition-colors"
            >
              {isEs ? 'Cerrar' : 'Done'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default QuickStartGuideModal;
