import React, { useContext, useState } from 'react';
import { NavigationContext } from '../App';

interface FeedbackModalProps {
  onClose: () => void;
  onOpenLegal?: (tab: 'privacy' | 'terms') => void;
}

type FeedbackCategory = 'bug' | 'feedback' | 'suggestion' | 'update_request';

interface EmailDeliveryStatus {
  status: 'sent' | 'smtp-not-configured' | 'failed';
  messageId?: string;
  detail: string;
}

interface FeedbackTicketReceipt {
  ticketId: string;
  category: FeedbackCategory;
  categoryLabel: string;
  senderName: string;
  senderEmail: string;
  senderAffiliation: string;
  recipientName: string;
  recipientEmail: string;
  subject: string;
  message: string;
  diagnostics: string;
  createdAt: string;
  verifiedByServer: boolean;
  emailDelivery: EmailDeliveryStatus;
}

const OOTO_LOGO_SRC = '/assets/aistudio/Ooto_Wavelt_Logo-removebg-youtube_b7c44a62.png';
const FEEDBACK_RECIPIENT = 'ootoout@gmail.com';
const MAX_MESSAGE_CHARS = 4000;

const CATEGORY_OPTIONS: {
  id: FeedbackCategory;
  labelEn: string;
  labelEs: string;
  icon: string;
}[] = [
  { id: 'bug', labelEn: 'Report an Issue', labelEs: 'Reportar Problema', icon: 'fa-bug' },
  { id: 'feedback', labelEn: 'General Feedback', labelEs: 'Comentarios', icon: 'fa-comment-alt' },
  { id: 'suggestion', labelEn: 'Suggestion', labelEs: 'Sugerencia', icon: 'fa-lightbulb' },
  {
    id: 'update_request',
    labelEn: 'Update Request',
    labelEs: 'Solicitar Actualización',
    icon: 'fa-arrow-circle-up',
  },
];

const RECIPIENT_DESKS: {
  id: string;
  labelEn: string;
  labelEs: string;
}[] = [
  {
    id: 'support',
    labelEn: 'AuraNav Support & Ooto Team',
    labelEs: 'Soporte AuraNav y Equipo Ooto',
  },
  {
    id: 'navigation',
    labelEn: 'Navigation, Charts & GPS Desk',
    labelEs: 'Navegación, Cartas y GPS',
  },
  {
    id: 'science',
    labelEn: 'Citizen Science & BCS Marine Data',
    labelEs: 'Ciencia Ciudadana y Datos BCS',
  },
  {
    id: 'updates',
    labelEn: 'App Updates & Partnerships',
    labelEs: 'Actualizaciones y Alianzas',
  },
];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatReceiptText(ticket: FeedbackTicketReceipt): string {
  return [
    'AURANAV BY OOTO — FEEDBACK & REQUEST RECEIPT',
    '============================================',
    `Ticket ID:     ${ticket.ticketId}`,
    `Submitted UTC: ${ticket.createdAt}`,
    `Category:      ${ticket.categoryLabel}`,
    `Recipient:     ${ticket.recipientName} <${ticket.recipientEmail}>`,
    `Sender:        ${ticket.senderName} <${ticket.senderEmail}>`,
    ticket.senderAffiliation ? `Vessel / Role: ${ticket.senderAffiliation}` : null,
    `Subject:       ${ticket.subject}`,
    '',
    'Details / Comments:',
    ticket.message,
    ticket.diagnostics ? `\n---\nApp Diagnostics:\n${ticket.diagnostics}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

function buildAdminMailto(ticket: FeedbackTicketReceipt): string {
  const fullSubject = `[AuraNav ${ticket.categoryLabel}] ${ticket.subject} (${ticket.ticketId})`;
  const body = formatReceiptText(ticket);
  return `mailto:${ticket.recipientEmail}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(body)}`;
}

function downloadReceiptDoc(ticket: FeedbackTicketReceipt): void {
  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(ticket.ticketId)} — AuraNav Feedback Receipt</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; color: #0f172a; margin: 28px; }
    h1 { font-size: 18pt; color: #082f49; margin-bottom: 4px; }
    .sub { font-size: 10pt; color: #475569; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 10.5pt; }
    td { padding: 6px 8px; border: 1px solid #cbd5e1; vertical-align: top; }
    td.label { width: 150px; background: #f1f5f9; font-weight: bold; color: #334155; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 12px; white-space: pre-wrap; font-size: 10.5pt; line-height: 1.5; }
    .diag { margin-top: 12px; font-family: Consolas, monospace; font-size: 9pt; color: #475569; white-space: pre-wrap; }
  </style>
</head>
<body>
  <h1>AuraNav by Ooto — Feedback &amp; Request Receipt</h1>
  <div class="sub">Reference Ticket: <strong>${escapeHtml(ticket.ticketId)}</strong> &middot; ${escapeHtml(ticket.createdAt)}</div>
  <table>
    <tr><td class="label">Category</td><td>${escapeHtml(ticket.categoryLabel)}</td></tr>
    <tr><td class="label">Recipient Desk</td><td>${escapeHtml(ticket.recipientName)} (${escapeHtml(ticket.recipientEmail)})</td></tr>
    <tr><td class="label">Sender Name</td><td>${escapeHtml(ticket.senderName)}</td></tr>
    <tr><td class="label">Reply Email</td><td>${escapeHtml(ticket.senderEmail)}</td></tr>
    ${ticket.senderAffiliation ? `<tr><td class="label">Vessel / Org / Role</td><td>${escapeHtml(ticket.senderAffiliation)}</td></tr>` : ''}
    <tr><td class="label">Subject</td><td>${escapeHtml(ticket.subject)}</td></tr>
    <tr><td class="label">Delivery Status</td><td>${escapeHtml(ticket.emailDelivery.status)}</td></tr>
  </table>
  <div class="box">${escapeHtml(ticket.message)}</div>
  ${ticket.diagnostics ? `<div class="diag">${escapeHtml(ticket.diagnostics)}</div>` : ''}
</body>
</html>`;

  const blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${ticket.ticketId.toLowerCase()}-receipt.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const FeedbackModal: React.FC<FeedbackModalProps> = ({ onClose, onOpenLegal }) => {
  const nav = useContext(NavigationContext);
  const language = nav?.language ?? 'en';
  const operationMode = nav?.operationMode ?? 'marine';
  const userRole = nav?.userRole ?? 'captain';
  const isOnline = nav?.isOnline ?? true;
  const isEs = language === 'es';

  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [recipientDeskId, setRecipientDeskId] = useState<string>('support');
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [senderAffiliation, setSenderAffiliation] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [honeypot, setHoneypot] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<FeedbackTicketReceipt | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedDesk =
    RECIPIENT_DESKS.find((d) => d.id === recipientDeskId) ?? RECIPIENT_DESKS[0];

  const buildDiagnostics = () => {
    if (!includeDiagnostics) return '';
    const viewport =
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';
    return [
      'App: AuraNav (Ooto)',
      `Mode: ${operationMode} | Role: ${userRole} | Lang: ${language.toUpperCase()}`,
      `Online: ${isOnline ? 'Yes' : 'No'} | Viewport: ${viewport}`,
      `Origin: ${typeof window !== 'undefined' ? window.location.origin : ''}`,
    ].join('\n');
  };

  const handleClearFields = () => {
    setSenderName('');
    setSenderEmail('');
    setSenderAffiliation('');
    setSubject('');
    setMessage('');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim();
    const cleanAffiliation = senderAffiliation.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      setErrorMsg(
        isEs
          ? 'Por favor ingresa tu nombre (mínimo 2 caracteres).'
          : 'Please enter your name (at least 2 characters).'
      );
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        isEs
          ? 'Por favor ingresa un correo electrónico válido para poder responderte.'
          : 'Please enter a valid reply email address so we can follow up.'
      );
      return;
    }
    if (cleanSubject.length < 3) {
      setErrorMsg(
        isEs
          ? 'Por favor ingresa un asunto breve (mínimo 3 caracteres).'
          : 'Please enter a short subject (at least 3 characters).'
      );
      return;
    }
    if (cleanMessage.length < 10) {
      setErrorMsg(
        isEs
          ? 'Por favor describe tu comentario o problema (mínimo 10 caracteres).'
          : 'Please describe your issue, feedback, or request (at least 10 characters).'
      );
      return;
    }

    const catOption = CATEGORY_OPTIONS.find((c) => c.id === category) ?? CATEGORY_OPTIONS[0];
    const diagnostics = buildDiagnostics();

    const buildLocalFallbackTicket = (detail: string): FeedbackTicketReceipt => ({
      ticketId: `AURANAV-LOCAL-${Date.now().toString(36).toUpperCase()}`,
      category,
      categoryLabel: catOption.labelEn,
      senderName: cleanName,
      senderEmail: cleanEmail,
      senderAffiliation: cleanAffiliation,
      recipientName: selectedDesk.labelEn,
      recipientEmail: FEEDBACK_RECIPIENT,
      subject: cleanSubject,
      message: cleanMessage,
      diagnostics,
      createdAt: new Date().toISOString(),
      verifiedByServer: false,
      emailDelivery: {
        status: 'smtp-not-configured',
        detail,
      },
    });

    if (!isOnline) {
      setReceipt(
        buildLocalFallbackTicket(
          isEs
            ? 'Sin conexión a internet. Usa Abrir App de Correo o guarda tu recibo para enviarlo al reconectar.'
            : 'Offline mode detected. Use Open Email App or download your receipt to send when back online.'
        )
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          senderName: cleanName,
          senderEmail: cleanEmail,
          senderAffiliation: cleanAffiliation,
          recipientName: selectedDesk.labelEn,
          subject: cleanSubject,
          message: cleanMessage,
          diagnostics,
          website: honeypot,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(
          typeof data?.error === 'string'
            ? data.error
            : isEs
              ? 'No se pudo procesar el envío en este momento.'
              : 'Could not process submission right now.'
        );
        return;
      }

      setReceipt({
        ticketId:
          typeof data.ticketId === 'string'
            ? data.ticketId
            : `AURANAV-MSG-${Date.now().toString(36).toUpperCase()}`,
        category,
        categoryLabel:
          typeof data.categoryLabel === 'string' ? data.categoryLabel : catOption.labelEn,
        senderName: typeof data.senderName === 'string' ? data.senderName : cleanName,
        senderEmail: typeof data.senderEmail === 'string' ? data.senderEmail : cleanEmail,
        senderAffiliation:
          typeof data.senderAffiliation === 'string' ? data.senderAffiliation : cleanAffiliation,
        recipientName:
          typeof data.recipientName === 'string' ? data.recipientName : selectedDesk.labelEn,
        recipientEmail:
          typeof data.recipientEmail === 'string' ? data.recipientEmail : FEEDBACK_RECIPIENT,
        subject: typeof data.subject === 'string' ? data.subject : cleanSubject,
        message: typeof data.message === 'string' ? data.message : cleanMessage,
        diagnostics: typeof data.diagnostics === 'string' ? data.diagnostics : diagnostics,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
        verifiedByServer: Boolean(data.verifiedByServer),
        emailDelivery:
          data.emailDelivery && typeof data.emailDelivery.status === 'string'
            ? data.emailDelivery
            : {
                status: data.delivered ? 'sent' : 'smtp-not-configured',
                detail: data.delivered
                  ? `Delivered to ${FEEDBACK_RECIPIENT}.`
                  : 'Ready to send via your email client.',
              },
      });
    } catch {
      setReceipt(
        buildLocalFallbackTicket(
          isEs
            ? 'No se pudo contactar al servidor. Usa Abrir App de Correo o copia el recibo para enviarlo a ootoout@gmail.com.'
            : 'Could not reach the server. Use Open Email App or copy your receipt to email ootoout@gmail.com directly.'
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyReceipt = async (ticket: FeedbackTicketReceipt) => {
    try {
      await navigator.clipboard.writeText(formatReceiptText(ticket));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSendAnother = () => {
    setReceipt(null);
    setSubject('');
    setMessage('');
    setErrorMsg(null);
  };

  const isSent = receipt?.emailDelivery.status === 'sent';

  return (
    <div
      onClick={onClose}
      className="fixed top-12 right-0 bottom-0 left-14 sm:left-16 bg-slate-900/50 dark:bg-navy-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl shadow-2xl w-full max-w-xl max-h-full overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <header className="px-5 py-4 bg-slate-50 dark:bg-navy-950 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src={OOTO_LOGO_SRC}
              alt="Ooto Logo"
              className="h-6 w-auto object-contain brightness-0 dark:invert"
            />
            <div className="h-5 w-px bg-slate-300 dark:bg-navy-800" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                {isEs ? 'Comentarios, Reportes y Solicitudes' : 'Feedback & Request Desk'}
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {isEs ? `Destino: ${FEEDBACK_RECIPIENT}` : `Routes to ${FEEDBACK_RECIPIENT}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white text-2xl leading-none px-1"
            aria-label={isEs ? 'Cerrar' : 'Close'}
          >
            &times;
          </button>
        </header>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {receipt ? (
            <div className="space-y-4">
              {/* Ticket Status Banner */}
              <div
                className={`p-3.5 rounded-xl border space-y-1.5 ${
                  isSent
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/50'
                    : 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-300 dark:border-cyan-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p
                    className={`text-xs font-bold flex items-center gap-2 ${
                      isSent
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-cyan-800 dark:text-cyan-200'
                    }`}
                  >
                    <i
                      className={`fas ${isSent ? 'fa-check-circle' : 'fa-envelope-open-text'}`}
                    ></i>
                    {isSent
                      ? isEs
                        ? `Enviado por correo a ${receipt.recipientEmail}`
                        : `Emailed directly to ${receipt.recipientEmail}`
                      : isEs
                        ? `Ticket registrado — listo para enviar a ${receipt.recipientEmail}`
                        : `Ticket logged — ready to email ${receipt.recipientEmail}`}
                  </p>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 text-slate-800 dark:text-slate-200">
                    {receipt.ticketId}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {receipt.emailDelivery.detail}
                </p>
              </div>

              {/* Ticket Summary Card */}
              <div className="bg-slate-50 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 rounded-xl p-3.5 text-xs space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                  <div>
                    <span className="text-slate-500">{isEs ? 'Tipo: ' : 'Type: '}</span>
                    <span className="text-slate-900 dark:text-slate-200 font-semibold">{receipt.categoryLabel}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{isEs ? 'Área: ' : 'Desk: '}</span>
                    <span className="text-slate-800 dark:text-slate-200">{receipt.recipientName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{isEs ? 'De: ' : 'From: '}</span>
                    <span className="text-slate-800 dark:text-slate-200">
                      {receipt.senderName} ({receipt.senderEmail})
                    </span>
                  </div>
                  {receipt.senderAffiliation && (
                    <div>
                      <span className="text-slate-500">{isEs ? 'Embarcación / Rol: ' : 'Vessel / Role: '}</span>
                      <span className="text-slate-800 dark:text-slate-200">{receipt.senderAffiliation}</span>
                    </div>
                  )}
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-navy-800">
                  <div className="text-[11px] font-semibold text-slate-900 dark:text-white mb-1">{receipt.subject}</div>
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-36 overflow-y-auto leading-relaxed">
                    {receipt.message}
                  </p>
                </div>
              </div>

              {/* Primary & Export Actions */}
              <div className="flex flex-wrap items-center gap-2">
                {!isSent && (
                  <a
                    href={buildAdminMailto(receipt)}
                    className="flex-1 min-w-0 text-center px-3.5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white shadow-md transition-colors"
                  >
                    <i className="fas fa-paper-plane mr-1.5"></i>
                    {isEs ? 'Abrir App de Correo' : 'Open Email App'}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyReceipt(receipt)}
                  className="px-3.5 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <i
                    className={`fas ${copied ? 'fa-check text-emerald-600 dark:text-emerald-400' : 'fa-copy'} mr-1.5`}
                  ></i>
                  {copied
                    ? isEs
                      ? 'Copiado'
                      : 'Copied'
                    : isEs
                      ? 'Copiar Texto'
                      : 'Copy Text'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadReceiptDoc(receipt)}
                  className="px-3.5 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 border border-slate-300 dark:border-navy-700 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  <i className="fas fa-file-word mr-1.5 text-cyan-600 dark:text-cyan-400"></i>
                  {isEs ? 'Recibo (.doc)' : 'Receipt (.doc)'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-navy-800">
                <button
                  type="button"
                  onClick={handleSendAnother}
                  className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  ← {isEs ? 'Enviar otro mensaje' : 'Send another'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-white"
                >
                  {isEs ? 'Listo' : 'Done'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              {/* Submission Type */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isEs ? 'Tipo de Solicitud' : 'Submission Type'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {CATEGORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCategory(opt.id)}
                      className={`px-2.5 py-2 rounded-lg border text-left font-semibold transition-colors flex items-center gap-2 ${
                        category === opt.id
                          ? 'bg-cyan-50 dark:bg-cyan-600/20 border-cyan-500 dark:border-cyan-400 text-cyan-950 dark:text-white'
                          : 'bg-slate-50 dark:bg-navy-950 border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <i className={`fas ${opt.icon} text-cyan-600 dark:text-cyan-400 w-3.5 text-center`}></i>
                      <span>{isEs ? opt.labelEs : opt.labelEn}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Recipient Desk Selector */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  {isEs ? 'Equipo Destinatario' : 'Recipient Desk'}
                </label>
                <select
                  value={recipientDeskId}
                  onChange={(e) => setRecipientDeskId(e.target.value)}
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500"
                >
                  {RECIPIENT_DESKS.map((desk) => (
                    <option key={desk.id} value={desk.id}>
                      {isEs ? desk.labelEs : desk.labelEn} ({FEEDBACK_RECIPIENT})
                    </option>
                  ))}
                </select>
              </div>

              {/* Hidden Honeypot (anti-spam) */}
              <input
                type="text"
                name="website"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden="true"
              />

              {/* Sender Name & Reply Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    {isEs ? 'Tu Nombre *' : 'Your Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder={isEs ? 'Ej. Cap. Elena' : 'e.g. Capt. Elena'}
                    className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                    {isEs ? 'Tu Correo *' : 'Reply Email *'}
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={200}
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* Vessel / Organization / Role (optional) */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {isEs
                    ? 'Embarcación, Organización o Rol (opcional)'
                    : 'Vessel, Organization, or Role (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={senderAffiliation}
                  onChange={(e) => setSenderAffiliation(e.target.value)}
                  placeholder={
                    isEs
                      ? 'Ej. S/V Mar de Cortés · Capitán / Explorador'
                      : 'e.g. S/V Sea of Cortez · Captain / Overland Explorer'
                  }
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Subject */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  {isEs ? 'Asunto *' : 'Subject *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={
                    isEs
                      ? 'Resumen breve del problema, idea o actualización'
                      : 'Brief summary of your issue, idea, or update request'
                  }
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {/* Message */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 dark:text-slate-300 font-semibold">
                    {isEs ? 'Detalles *' : 'Details *'}
                  </label>
                  <span className="text-[10px] text-slate-500">
                    {message.length}/{MAX_MESSAGE_CHARS}
                  </span>
                </div>
                <textarea
                  required
                  rows={4}
                  maxLength={MAX_MESSAGE_CHARS}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={
                    isEs
                      ? 'Cuéntanos qué ocurrió, en qué dispositivo estabas o qué te gustaría ver en AuraNav...'
                      : 'Tell us what happened, what device/browser you used, or what feature/update you would like...'
                  }
                  className="w-full bg-white dark:bg-navy-950 border border-slate-300 dark:border-navy-700 rounded-lg px-3 py-2 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-cyan-500 resize-y"
                />
              </div>

              {/* Diagnostics Checkbox */}
              <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDiagnostics}
                  onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                  className="mt-0.5 rounded border-slate-400 dark:border-navy-700 bg-white dark:bg-navy-950 text-cyan-600 dark:text-cyan-500 focus:ring-cyan-500"
                />
                <span>
                  {isEs
                    ? 'Incluir diagnóstico básico de la app (modo Marino/Terrestre, idioma y tamaño de pantalla; sin coordenadas GPS ni datos privados).'
                    : 'Include basic app context (Marine/Land mode, language, and viewport size — no GPS coordinates or private account data).'}
                </span>
              </label>

              {errorMsg && (
                <p className="text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/40 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-navy-800 flex-wrap">
                <div className="flex items-center gap-3">
                  {onOpenLegal && (
                    <button
                      type="button"
                      onClick={() => onOpenLegal('privacy')}
                      className="text-[11px] text-slate-600 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 underline"
                    >
                      {isEs ? 'Privacidad' : 'Privacy'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClearFields}
                    className="text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                  >
                    {isEs ? 'Limpiar' : 'Clear'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 font-semibold text-slate-800 dark:text-slate-200"
                  >
                    {isEs ? 'Cancelar' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 font-bold text-white disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <i
                      className={`fas ${isSubmitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}
                    ></i>
                    <span>
                      {isSubmitting
                        ? isEs
                          ? 'Enviando...'
                          : 'Sending...'
                        : isEs
                          ? 'Enviar Solicitud'
                          : 'Submit Request'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default FeedbackModal;
