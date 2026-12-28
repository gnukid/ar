import type { Language } from '../types';

const translations = {
  en: {
    // Nav & Modes
    dashboard: 'Chart & Map',
    routePlanner: 'Routes & Transects',
    citizenScience: 'Flora & Fauna',
    safetyBrm: 'Safety & BRM',
    navLog: 'Expedition Log',
    settings: 'Settings',
    alerts: 'Alerts',
    marineMode: 'Marine',
    landMode: 'Land',
    liveGps: 'Live GPS',
    simMode: 'Demo Sim',
    roleCaptain: 'Captain / Driver',
    roleCrew: 'Crew / Guide',
    roleObserver: 'Observer',
    offlineBanner: 'Offline Field Mode — Observations & tracks save locally until signal returns.',
    markSightingHere: 'Mark Sighting',
    recordTrack: 'Rec Track',
    stopTrack: 'Stop Track',
    // Instruments
    speedMarine: 'SOG',
    speedLand: 'SPEED',
    heading: 'HDG',
    depth: 'DEPTH',
    elevation: 'ELEV',
    wind: 'WIND',
    temp: 'TEMP',
    waves: 'SWELL',
    gpsFix: 'GPS Fix',
    // Safety
    mob: 'Man Overboard',
    anchorWatch: 'Anchor Watch',
    emergencyCard: 'Baja Sur Emergency Card',
    brmChecklists: 'Pre-Departure BRM Checklist',
    wildlifeRules: 'NOM-131 & CONANP Wildlife Rules',
    // Citizen Science
    csTitle: 'Citizen Science — Flora & Fauna',
    csSubtitle: 'Offline-first field log with Google Sheets & Drive sync',
    saveLocally: 'Save Offline Draft',
    saveToSheet: 'Save to Google Sheet',
    syncPending: 'Sync Pending',
    identifyWithAi: 'Identify with AI',
    exportData: 'Export',
    // Onboarding
    welcomeTitle: 'Welcome to AuraNav Baja Field Navigator',
    welcomeSubtitle: 'Configure your vessel or vehicle, role, and language for Baja California Sur touring & Citizen Science.',
    startFieldSession: 'Launch Field Workspace',
  },
  es: {
    // Nav & Modes
    dashboard: 'Mapa y Carta',
    routePlanner: 'Rutas y Transectos',
    citizenScience: 'Flora y Fauna',
    safetyBrm: 'Seguridad y BRM',
    navLog: 'Bitácora',
    settings: 'Ajustes',
    alerts: 'Alertas',
    marineMode: 'Marino',
    landMode: 'Terrestre',
    liveGps: 'GPS Vivo',
    simMode: 'Simulación',
    roleCaptain: 'Capitán / Conductor',
    roleCrew: 'Tripulación / Guía',
    roleObserver: 'Observador',
    offlineBanner: 'Modo Sin Conexión — Los avistamientos y recorridos se guardan localmente hasta recuperar señal.',
    markSightingHere: 'Registrar Avistamiento',
    recordTrack: 'Grabar Ruta',
    stopTrack: 'Detener Ruta',
    // Instruments
    speedMarine: 'VEL',
    speedLand: 'VELOCIDAD',
    heading: 'RUMBO',
    depth: 'PROF',
    elevation: 'ELEV',
    wind: 'VIENTO',
    temp: 'TEMP',
    waves: 'OLEAJE',
    gpsFix: 'Señal GPS',
    // Safety
    mob: 'Hombre al Agua',
    anchorWatch: 'Vigía de Fondeo',
    emergencyCard: 'Tarjeta de Emergencias BCS',
    brmChecklists: 'Lista de Verificación BRM',
    wildlifeRules: 'Normas NOM-131 y CONANP',
    // Citizen Science
    csTitle: 'Ciencia Ciudadana — Flora y Fauna',
    csSubtitle: 'Registro de campo sin conexión con sincronización a Google Sheets y Drive',
    saveLocally: 'Guardar Borrador Local',
    saveToSheet: 'Guardar en Google Sheet',
    syncPending: 'Sincronizar Pendientes',
    identifyWithAi: 'Identificar con IA',
    exportData: 'Exportar',
    // Onboarding
    welcomeTitle: 'Bienvenido a AuraNav Baja',
    welcomeSubtitle: 'Configura tu embarcación o vehículo, rol e idioma para recorridos y Ciencia Ciudadana en Baja California Sur.',
    startFieldSession: 'Iniciar Sesión de Campo',
  },
} as const;

export type TranslationKey = keyof typeof translations.en;

export function t(lang: Language, key: TranslationKey): string {
  return translations[lang][key] ?? translations.en[key];
}
