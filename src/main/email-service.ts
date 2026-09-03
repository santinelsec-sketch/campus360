import { Resend } from 'resend';
import { validateEmail } from './security';

export interface SendVerificationEmailOptions {
  to: string;
  code: string;
  recipientName?: string;
}

export interface EmailSendResult {
  success: boolean;
  error?: string;
  id?: string;
}

export interface ResendVerifyResult {
  success: boolean;
  error?: string;
}

/**
 * Redacts any occurrence of the API key from a string or error message
 * to ensure secrets are never leaked in logs or error dialogs.
 */
export function redactSecrets(message: string): string {
  if (!message) return '';
  const apiKey = process.env.RESEND_API_KEY?.trim();
  let sanitized = message;
  if (apiKey && apiKey.length > 4) {
    sanitized = sanitized.split(apiKey).join('[REDACTED_API_KEY]');
  }
  // Also redact standard Resend key pattern re_[a-zA-Z0-9_]{20,}
  sanitized = sanitized.replace(/re_[a-zA-Z0-9_-]{20,}/g, '[REDACTED_API_KEY]');
  return sanitized;
}

/**
 * Checks whether the Resend API key is properly configured in process.env.
 * Never exposes the key.
 */
export function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY?.trim();
  return Boolean(key && key.length > 5 && !key.includes('your_api_key_here'));
}

/**
 * Returns the configured sender email address.
 * Falls back to the Resend testing sandbox address if not configured.
 */
export function getSenderAddress(): string {
  const configured = process.env.RESEND_FROM?.trim();
  if (configured && configured.length > 0) {
    return configured;
  }
  return 'Campus360 <onboarding@resend.dev>';
}

/**
 * Creates an instance of the Resend client using the environment API key.
 * Throws a clean error if not configured.
 */
function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey.includes('your_api_key_here')) {
    throw new Error('La clé RESEND_API_KEY est manquante ou invalide dans le fichier .env.');
  }
  return new Resend(apiKey);
}

/**
 * Parses and translates Resend / HTTP errors into user-friendly French messages.
 */
function formatResendError(error: any): string {
  if (!error) return "Une erreur inconnue est survenue lors de l'envoi de l'email.";
  
  const rawMessage = typeof error === 'string' 
    ? error 
    : (error.message || error.name || JSON.stringify(error));
  const cleanMsg = redactSecrets(rawMessage);

  const lower = cleanMsg.toLowerCase();
  const statusCode = error.statusCode || error.status;

  if (statusCode === 401 || lower.includes('api_key_invalid') || lower.includes('unauthorized') || lower.includes('invalid api key')) {
    return 'Clé API Resend non valide. Vérifiez la variable RESEND_API_KEY dans votre fichier .env.';
  }
  if (statusCode === 403 || lower.includes('domain') || lower.includes('restricted') || lower.includes('not verified') || lower.includes('can only send testing emails to your own email address')) {
    return "Expéditeur ou destinataire restreint par Resend. En mode test (onboarding@resend.dev), vous ne pouvez envoyer des emails qu'à l'adresse liée à votre compte Resend, ou vous devez vérifier votre domaine dans le tableau de bord Resend.";
  }
  if (statusCode === 422 || lower.includes('invalid_from_address') || lower.includes('validation_error')) {
    return `Adresse d'expédition ou de destination invalide (${cleanMsg}).`;
  }
  if (statusCode === 429 || lower.includes('rate_limit') || lower.includes('too many requests')) {
    return 'Limite de requêtes atteinte sur Resend. Veuillez patienter quelques instants avant de réessayer.';
  }
  if (lower.includes('enotfound') || lower.includes('econnrefused') || lower.includes('fetch failed') || lower.includes('network')) {
    return 'Impossible de joindre les serveurs Resend. Vérifiez votre connexion Internet.';
  }

  return `Échec de l'envoi de l'email : ${cleanMsg}`;
}

/**
 * Verifies Resend configuration without logging any sensitive secrets.
 */
export async function verifyResendConfiguration(): Promise<ResendVerifyResult> {
  if (!isResendConfigured()) {
    return {
      success: false,
      error: 'Clé RESEND_API_KEY non configurée dans le fichier .env.',
    };
  }

  const apiKey = process.env.RESEND_API_KEY!.trim();
  if (!apiKey.startsWith('re_')) {
    return {
      success: false,
      error: 'Format de clé RESEND_API_KEY invalide (doit commencer par "re_").',
    };
  }

  return { success: true };
}

/**
 * Builds the HTML content for the OTP verification email.
 */
function buildOtpEmailHtml(code: string, recipientName?: string): string {
  const greeting = recipientName?.trim() ? `Bonjour <strong>${escapeHtml(recipientName.trim())}</strong>,` : 'Bonjour,';
  const currentYear = new Date().getFullYear();

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Code de confirmation Campus360</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #f1f5f9;
      color: #0f172a;
      margin: 0;
      padding: 32px 16px;
      -webkit-font-smoothing: antialiased;
    }
    .wrapper {
      max-width: 540px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      border: 1px solid #e2e8f0;
      padding: 40px 32px;
      box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -2px rgba(0, 0, 0, 0.025);
    }
    .header {
      text-align: center;
      margin-bottom: 28px;
    }
    .brand-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 14px;
      font-weight: 700;
      padding: 6px 14px;
      border-radius: 9999px;
      margin-bottom: 12px;
    }
    .title {
      font-size: 22px;
      font-weight: 800;
      color: #1e293b;
      margin: 0;
    }
    .content {
      font-size: 15px;
      color: #334155;
      line-height: 1.6;
      margin-bottom: 24px;
    }
    .code-container {
      background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
      border: 2px dashed #3b82f6;
      border-radius: 12px;
      padding: 24px;
      text-align: center;
      margin: 28px 0;
    }
    .code-label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      color: #1e40af;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .otp-code {
      font-size: 38px;
      font-weight: 900;
      letter-spacing: 10px;
      color: #1d4ed8;
      font-family: 'Courier New', Courier, monospace;
      margin: 0;
    }
    .timer-badge {
      display: inline-block;
      margin-top: 10px;
      font-size: 12px;
      color: #475569;
      background: rgba(255, 255, 255, 0.8);
      padding: 4px 10px;
      border-radius: 6px;
      font-weight: 600;
    }
    .warning-box {
      background-color: #fffbeb;
      border-left: 4px solid #f59e0b;
      padding: 12px 16px;
      border-radius: 6px;
      font-size: 13px;
      color: #92400e;
      margin-bottom: 24px;
      line-height: 1.5;
    }
    .footer {
      border-top: 1px solid #f1f5f9;
      padding-top: 20px;
      font-size: 12px;
      color: #94a3b8;
      text-align: center;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="brand-badge">🏫 Campus360</div>
      <h1 class="title">Vérification de votre adresse e-mail</h1>
    </div>
    
    <div class="content">
      <p style="margin-top: 0;">${greeting}</p>
      <p>
        Merci de faire confiance à <strong>Campus360</strong>. Pour sécuriser votre compte et finaliser la configuration de votre établissement, veuillez saisir le code de vérification à 6 chiffres ci-dessous :
      </p>
    </div>

    <div class="code-container">
      <div class="code-label">Code de sécurité à usage unique</div>
      <div class="otp-code">${code}</div>
      <div class="timer-badge">⏱ Valable pendant <strong>10 minutes</strong> (5 tentatives max)</div>
    </div>

    <div class="warning-box">
      <strong>⚠️ Sécurité :</strong> Ne partagez ce code avec personne. L'équipe Campus360 ne vous demandera jamais votre code OTP. Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail en toute sécurité.
    </div>

    <div class="footer">
      Cet email a été envoyé automatiquement par Campus360.<br>
      © ${currentYear} Campus360 — Plateforme de gestion scolaire professionnelle
    </div>
  </div>
</body>
</html>
  `.trim();
}

function escapeHtml(str: string): string {
  return str.replace(/[&<>'"]/g, (tag) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  }[tag] || tag));
}

/**
 * Sends a 6-digit OTP email using Resend API.
 * Guarantees that:
 * - process.env.RESEND_API_KEY is used.
 * - RESEND_FROM is used for sender address.
 * - API key is NEVER leaked in logs or return values.
 * - Clean error messages are returned on failure.
 */
export async function sendVerificationEmail(
  options: SendVerificationEmailOptions,
): Promise<EmailSendResult> {
  const { to, code, recipientName } = options;

  // 1. Strict validation of recipient email
  const trimmedTo = to?.trim().toLowerCase();
  if (!trimmedTo || !validateEmail(trimmedTo)) {
    return {
      success: false,
      error: 'Adresse e-mail destinataire invalide.',
    };
  }

  // 2. Strict validation of OTP code format
  if (!code || !/^\d{6}$/.test(code.trim())) {
    return {
      success: false,
      error: 'Le code de vérification doit être composé de 6 chiffres.',
    };
  }

  // 3. Check Resend configuration
  if (!isResendConfigured()) {
    console.warn(
      `[EmailService] ⚠️ Resend non configuré (RESEND_API_KEY manquante). Code OTP pour <${trimmedTo}> non envoyé.`,
    );
    return {
      success: false,
      error: "Service d'email Resend non configuré. Veuillez renseigner RESEND_API_KEY dans le fichier .env.",
    };
  }

  const from = getSenderAddress();
  const subject = `🔐 Votre code de confirmation Campus360 : ${code}`;
  const html = buildOtpEmailHtml(code, recipientName);
  const text = `Bonjour${recipientName ? ' ' + recipientName : ''},\n\nVotre code de confirmation Campus360 est : ${code}\n\nCe code est valable pendant 10 minutes (maximum 5 tentatives).\n\nNe partagez ce code avec personne.\n\nL'équipe Campus360`;

  try {
    const resend = getResendClient();

    const response = await resend.emails.send({
      from,
      to: [trimmedTo],
      subject,
      html,
      text,
    });

    if (response.error) {
      const formattedError = formatResendError(response.error);
      console.error(
        `[EmailService] ❌ Erreur Resend lors de l'envoi à <${trimmedTo}>:`,
        redactSecrets(response.error.message || JSON.stringify(response.error)),
      );
      return {
        success: false,
        error: formattedError,
      };
    }

    console.log(
      `[EmailService] ✅ Email OTP envoyé avec succès via Resend à <${trimmedTo}> (ID: ${response.data?.id || 'OK'})`,
    );

    return {
      success: true,
      id: response.data?.id,
    };
  } catch (err: any) {
    const formattedError = formatResendError(err);
    console.error(
      `[EmailService] ❌ Exception Resend lors de l'envoi à <${trimmedTo}>:`,
      redactSecrets(err?.message || 'Erreur inconnue'),
    );
    return {
      success: false,
      error: formattedError,
    };
  }
}
