import React, { useState, useEffect } from 'react';
import { Language } from '../types';

export type LegalTab = 'privacy' | 'terms';

interface LegalModalProps {
  initialTab?: LegalTab;
  language: Language;
  standalone?: boolean;
  onClose: () => void;
  onOpenFeedback?: () => void;
}

const OOTO_LOGO_SRC = '/assets/aistudio/Ooto_Wavelt_Logo-removebg-youtube_b7c44a62.png';
const EFFECTIVE_DATE = 'December 28, 2026';

const LegalModal: React.FC<LegalModalProps> = ({
  initialTab = 'privacy',
  language,
  standalone = false,
  onClose,
  onOpenFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);
  const isEs = language === 'es';

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const content = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={
        standalone
          ? 'w-full max-w-4xl mx-auto bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col my-6 text-slate-900 dark:text-slate-100'
          : 'bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-3xl max-h-full overflow-hidden flex flex-col text-slate-900 dark:text-slate-100'
      }
    >
      {/* Header with Ooto Logo */}
      <header className="px-5 py-4 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <img
            src={OOTO_LOGO_SRC}
            alt="Ooto Logo"
            className="h-7 w-auto object-contain brightness-0 dark:invert"
          />
          <div className="h-6 w-px bg-slate-300 dark:bg-navy-800" />
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
              {isEs ? 'AuraNav · Legal y Privacidad' : 'AuraNav · Legal & Privacy'}
            </h1>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {isEs ? `Vigente desde: ${EFFECTIVE_DATE}` : `Effective Date: ${EFFECTIVE_DATE}`} · ootoout.com
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className={
            standalone
              ? 'px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-white transition-colors'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-2xl leading-none px-1'
          }
          aria-label={isEs ? 'Cerrar' : 'Close'}
        >
          {standalone ? (isEs ? 'Volver a AuraNav' : 'Back to AuraNav') : '×'}
        </button>
      </header>

      {/* Tab Switcher + Direct Review Link */}
      <div className="px-5 py-2.5 bg-slate-50/70 dark:bg-navy-950/70 border-b border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'privacy'
                ? 'bg-cyan-600 text-white'
                : 'bg-white dark:bg-navy-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-800'
            }`}
          >
            <i className="fas fa-user-shield"></i>
            <span>{isEs ? 'Política de Privacidad' : 'Privacy Policy'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'terms'
                ? 'bg-cyan-600 text-white'
                : 'bg-white dark:bg-navy-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800 border border-slate-300 dark:border-navy-800'
            }`}
          >
            <i className="fas fa-file-contract"></i>
            <span>{isEs ? 'Términos de Servicio' : 'Terms of Service'}</span>
          </button>
        </div>
        <a
          href={activeTab === 'privacy' ? '/privacy' : '/terms'}
          className="text-[11px] font-mono text-cyan-700 hover:text-cyan-800 dark:text-cyan-400 dark:hover:text-cyan-300 underline"
        >
          {activeTab === 'privacy' ? '/privacy' : '/terms'}
        </a>
      </div>

      {/* Document Body */}
      <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        {activeTab === 'privacy' ? (
          <>
            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '1. Quiénes Somos y Alcance' : '1. Who We Are & Scope'}
              </h2>
              <p>
                {isEs
                  ? 'Esta Política de Privacidad explica cómo Ooto ("nosotros") recopila, utiliza y protege la información cuando utilizas la aplicación web AuraNav (disponible en https://ootoout.com y https://auranav.c36.airoapp.ai) para navegación básica marina/terrestre, recorridos y registro de Ciencia Ciudadana de flora y fauna en Baja California Sur, México.'
                  : 'This Privacy Policy explains how Ooto ("we", "our", "us") collects, uses, and protects information when you use the AuraNav web application (available at https://ootoout.com and https://auranav.c36.airoapp.ai) for basic marine/land navigation, touring, and Citizen Science flora and fauna notation in Baja California Sur, Mexico.'}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '2. Datos que Recopilamos y Cómo se Usan' : '2. Information We Collect & How It Is Used'}
              </h2>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong className="text-slate-900 dark:text-white">
                    {isEs ? 'Cuenta de Google (Opcional):' : 'Google Account Information (Optional):'}
                  </strong>{' '}
                  {isEs
                    ? 'Si decides iniciar sesión con Google mediante Firebase Authentication para sincronizar registros de Ciencia Ciudadana, recibimos tu nombre visible, correo electrónico y un token de acceso OAuth almacenado únicamente en memoria (nunca guardado en almacenamiento persistente del navegador).'
                    : 'If you choose to sign in with Google via Firebase Authentication to sync Citizen Science records, we receive your basic profile name, email address, and an OAuth access token kept strictly in browser memory (never persisted to localStorage or sessionStorage).'}
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">
                    {isEs ? 'Ubicación GPS del Dispositivo (WGS-84):' : 'Device GPS Location (WGS-84):'}
                  </strong>{' '}
                  {isEs
                    ? 'Solo cuando activas el modo GPS en vivo, las coordenadas se utilizan localmente en tu dispositivo para mostrar tu posición, grabar recorridos, alertar sobre áreas protegidas CONANP y estampar avistamientos de Ciencia Ciudadana. No rastreamos ni vendemos tu historial de ubicación en servidores externos.'
                    : 'Only when you enable Live GPS mode, coordinates are used locally on your device to display your position, record tracks, alert you to CONANP protected areas, and geotag Citizen Science sightings. We do not track or sell your background location history.'}
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">
                    {isEs ? 'Observaciones, Fotos y Bitácora Locales:' : 'Field Observations, Photos & Logbooks:'}
                  </strong>{' '}
                  {isEs
                    ? 'Tus avistamientos, fotografías, pistas GPS, listas de seguridad y bitácoras se almacenan primero de forma local en tu dispositivo (IndexedDB y localStorage) para trabajar sin conexión.'
                    : 'Your sightings, photos, GPS tracks, safety checklists, and expedition logbooks are stored locally on your device (IndexedDB and localStorage) so AuraNav works offline in the field.'}
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">
                    {isEs ? 'Clima y Funciones Opcionales de IA:' : 'Weather & Optional AI Assistance:'}
                  </strong>{' '}
                  {isEs
                    ? 'Al consultar el clima se envían coordenadas aproximadas a Open-Meteo. Si usas la identificación opcional de especies por foto o asesoría de ruta con IA, la foto o resumen de ruta se envía a nuestro servidor para análisis inmediato sin conservar la imagen ni usarla para entrenar modelos.'
                    : 'Live weather lookups send approximate coordinates to Open-Meteo. If you invoke optional AI species photo identification or route briefings, the submitted photo or route summary is processed through our server for immediate response without retaining your media.'}
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">
                    {isEs ? 'Formulario de Comentarios y Soporte:' : 'Feedback & Support Submissions:'}
                  </strong>{' '}
                  {isEs
                    ? 'Cuando envías un reporte de error, sugerencia o solicitud de actualización, usamos el nombre, correo y mensaje proporcionados únicamente para responderte y mejorar AuraNav.'
                    : 'When you submit an issue report, suggestion, or update request, we use your provided name, email, and message solely to respond and improve AuraNav.'}
                </li>
              </ul>
            </section>

            <section className="space-y-2 p-4 rounded-xl bg-cyan-50 dark:bg-cyan-950/35 border border-cyan-300 dark:border-cyan-500/30">
              <h2 className="text-base font-bold text-cyan-900 dark:text-cyan-200">
                {isEs
                  ? '3. Uso de APIs de Google y Política de Uso Limitado'
                  : '3. Google API Services & Limited Use Disclosure'}
              </h2>
              <p>
                {isEs
                  ? 'AuraNav solicita únicamente el permiso no sensible de Google Drive (https://www.googleapis.com/auth/drive.file), que limita el acceso exclusivamente a las hojas de cálculo de Google Sheets y fotos de avistamientos que tú creas o abres dentro de AuraNav. AuraNav nunca lee, modifica ni elimina otros archivos de tu Google Drive.'
                  : 'AuraNav requests only the non-sensitive Google Drive per-file scope (https://www.googleapis.com/auth/drive.file), which restricts access strictly to the Google Sheets logs and sighting photos that you create or open inside AuraNav. AuraNav never reads, modifies, or deletes any other files in your Google Drive.'}
              </p>
              <p className="font-medium text-cyan-950 dark:text-cyan-100">
                {isEs
                  ? 'El uso y la transferencia por parte de AuraNav de la información recibida de las APIs de Google a cualquier otra aplicación cumple estrictamente con la Política de Datos de Usuario de los Servicios API de Google, incluidos los requisitos de Uso Limitado.'
                  : "AuraNav's use and transfer to any other app of information received from Google APIs strictly adheres to the Google API Services User Data Policy, including the Limited Use requirements."}
              </p>
              <p>
                {isEs
                  ? 'Toda creación, modificación, eliminación o sincronización en Google Sheets/Drive requiere tu confirmación explícita dentro de la aplicación. No utilizamos datos de Google Workspace para publicidad, perfiles comerciales ni entrenamiento de modelos de IA.'
                  : 'Every creation, update, deletion, or bulk sync to Google Sheets or Drive requires your explicit in-app confirmation. We never use Google Workspace data for advertising, data brokering, or training generalized AI models.'}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '4. Servicios de Terceros' : '4. Third-Party Services'}
              </h2>
              <p>
                {isEs
                  ? 'AuraNav integra servicios de terceros necesarios para operar: Google Maps Platform (mapas interactivos), Firebase Authentication (inicio de sesión con Google), Google Drive/Sheets API (sincronización iniciada por el usuario), Open-Meteo (datos meteorológicos y marinos) y Google Gemini API (asistencia opcional de IA). Cada proveedor procesa datos según sus propias políticas de privacidad.'
                  : 'AuraNav relies on third-party infrastructure to operate: Google Maps Platform (interactive mapping), Firebase Authentication (Google sign-in), Google Drive/Sheets API (user-initiated field log sync), Open-Meteo (weather and marine conditions), and Google Gemini API (optional AI assistance). Each provider handles requests under its own privacy policy.'}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '5. Retención, Control y Eliminación de Datos' : '5. Data Retention, Control & Deletion'}
              </h2>
              <p>
                {isEs
                  ? 'No vendemos tus datos personales. Puedes cerrar sesión, borrar tus datos locales desde el navegador o la aplicación, eliminar tus hojas de cálculo directamente en tu Google Drive y revocar el acceso de AuraNav en cualquier momento desde https://myaccount.google.com/permissions. Para solicitar asistencia o eliminación de datos, escríbenos a ootoout@gmail.com.'
                  : 'We do not sell your personal information. You may sign out, clear local device data at any time, delete your AuraNav spreadsheets directly in your Google Drive, and revoke AuraNav access anytime at https://myaccount.google.com/permissions. For privacy inquiries or deletion requests, email ootoout@gmail.com.'}
              </p>
            </section>
          </>
        ) : (
          <>
            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '1. Aceptación de los Términos' : '1. Acceptance of Terms'}
              </h2>
              <p>
                {isEs
                  ? 'Al acceder o utilizar AuraNav (operado por Ooto en https://ootoout.com y https://auranav.c36.airoapp.ai), aceptas estos Términos de Servicio y nuestra Política de Privacidad. Si no estás de acuerdo, por favor no utilices la aplicación.'
                  : 'By accessing or using AuraNav (operated by Ooto at https://ootoout.com and https://auranav.c36.airoapp.ai), you agree to these Terms of Service and our Privacy Policy. If you do not agree, please discontinue use of the application.'}
              </p>
            </section>

            <section className="space-y-2 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/40">
              <h2 className="text-base font-bold text-amber-900 dark:text-amber-200">
                {isEs
                  ? '2. Aviso Crítico de Seguridad en Navegación'
                  : '2. Navigation & Field Safety Disclaimer'}
              </h2>
              <p className="text-amber-950 dark:text-amber-100/95">
                {isEs
                  ? 'AuraNav es una herramienta complementaria de conciencia situacional, turismo y registro de Ciencia Ciudadana. NO es un sistema ECDIS certificado, ni un instrumento primario de navegación marítima o terrestre, ni sustituye cartas náuticas oficiales, radio VHF, equipos de seguridad obligatorios ni el juicio profesional del capitán o conductor.'
                  : 'AuraNav is a supplementary situational awareness, touring, and Citizen Science field logging tool. It is NOT a certified ECDIS or primary marine/land navigation instrument, and does NOT replace official nautical charts, VHF marine radio, required safety equipment, or the professional judgment of the Captain or Driver.'}
              </p>
              <p>
                {isEs
                  ? 'El capitán, conductor, tripulación y observadores son los únicos responsables de la navegación segura, las condiciones meteorológicas reales, la precisión del GPS del dispositivo y la verificación independiente de peligros.'
                  : 'The Captain, Driver, Crew, and Observers remain solely responsible for safe operation, verifying real-world weather and depth conditions, checking GPS fix accuracy, and maintaining proper lookout.'}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs
                  ? '3. Ciencia Ciudadana y Cumplimiento Ambiental'
                  : '3. Citizen Science & Environmental Compliance'}
              </h2>
              <p>
                {isEs
                  ? 'Al operar en Baja California Sur, México, aceptas respetar todas las normativas de áreas naturales protegidas (CONANP), permisos aplicables y regulaciones de observación de vida silvestre (incluida la NOM-131-SEMARNAT para avistamiento de ballenas). Las sugerencias de identificación de especies generadas por IA son orientativas y deben ser verificadas por un observador humano.'
                  : 'When operating in Baja California Sur, Mexico, you agree to comply with all CONANP protected-area regulations, required permits, and wildlife viewing guidelines (including NOM-131-SEMARNAT whale-watching distance rules). AI-assisted species identifications are advisory only and must be verified by a human observer.'}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '4. Propiedad de Datos y Uso Aceptable' : '4. User Data Ownership & Acceptable Use'}
              </h2>
              <p>
                {isEs
                  ? 'Conservas la propiedad de tus observaciones, notas, pistas GPS y fotografías. Aceptas no utilizar la aplicación para actividades ilegales, abuso automatizado de APIs ni interferencia con el servicio.'
                  : 'You retain full ownership of the observations, notes, tracks, and photographs you record. You agree not to misuse the service, abuse backend APIs, or use AuraNav for unlawful activities.'}
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEs ? '5. Limitación de Responsabilidad y Contacto' : '5. Disclaimer of Warranties & Contact'}
              </h2>
              <p>
                {isEs
                  ? 'AuraNav se proporciona "tal cual" y "según disponibilidad", sin garantías expresas o implícitas sobre disponibilidad continua, exactitud de mapas o cobertura de señal en el mar o zonas remotas. En la máxima medida permitida por la ley, Ooto no será responsable de daños directos, indirectos o incidentales derivados del uso de la aplicación. Para dudas o avisos legales, contáctanos en ootoout@gmail.com.'
                  : 'AuraNav is provided "as is" and "as available" without warranties of any kind regarding uninterrupted availability, chart accuracy, or connectivity at sea or in remote desert areas. To the fullest extent permitted by law, Ooto is not liable for any direct, indirect, incidental, or consequential damages arising from use of the app. Questions or legal notices may be sent to ootoout@gmail.com.'}
              </p>
            </section>
          </>
        )}
      </div>

      {/* Footer */}
      <footer className="px-5 py-3 bg-slate-50 dark:bg-navy-950 border-t border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
        <span>
          © {new Date().getFullYear()} Ooto · AuraNav ·{' '}
          <a
            href="mailto:ootoout@gmail.com"
            className="text-cyan-700 hover:text-cyan-800 dark:text-cyan-400 dark:hover:text-cyan-300 underline"
          >
            ootoout@gmail.com
          </a>
        </span>
        <div className="flex items-center gap-2">
          {onOpenFeedback && (
            <button
              type="button"
              onClick={onOpenFeedback}
              className="px-3 py-1.5 rounded-md bg-white hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200 font-semibold transition-colors"
            >
              <i className="fas fa-envelope mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
              {isEs ? 'Enviar Comentarios' : 'Send Feedback'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold transition-colors"
          >
            {standalone ? (isEs ? 'Abrir App' : 'Open App') : isEs ? 'Cerrar' : 'Close'}
          </button>
        </div>
      </footer>
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen w-screen bg-white dark:bg-navy-950 text-slate-900 dark:text-slate-100 overflow-y-auto px-3 sm:px-6 py-4 transition-colors">
        {content}
      </div>
    );
  }

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4"
    >
      {content}
    </div>
  );
};

export default LegalModal;
