import { Resend } from 'resend';

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new Error('RESEND_API_KEY is not configured on the server.');
  return new Resend(apiKey);
}

function getFromAddress(): string {
  const from = process.env.RESEND_FROM?.trim();
  if (!from) throw new Error('RESEND_FROM is not configured on the server.');
  return from;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character] ?? character));
}

export async function sendActivationEmail(input: {
  recipientEmail: string;
  recipientName: string;
  activationUrl: string;
}): Promise<void> {
  const safeName = escapeHtml(input.recipientName);
  const safeUrl = escapeHtml(input.activationUrl);
  const result = await getResendClient().emails.send({
    from: getFromAddress(),
    to: [input.recipientEmail],
    subject: 'Confirmez votre adresse email - Campus360',
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033">
      <h1>Campus360</h1>
      <p>Bonjour <strong>${safeName}</strong>,</p>
      <p>Confirmez votre adresse email pour continuer l'activation de votre établissement.</p>
      <p><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#1b2a4a;color:#fff;text-decoration:none;border-radius:6px">Confirmer mon adresse email</a></p>
      <p>Ce lien expire dans 15 minutes et ne peut être utilisé qu'une seule fois.</p>
      <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>
    </div>`,
    text: `Bonjour ${input.recipientName},\n\nConfirmez votre adresse email Campus360 : ${input.activationUrl}\n\nCe lien expire dans 15 minutes et ne peut être utilisé qu'une seule fois.`,
  });
  if (result.error) throw new Error('Activation email could not be sent.');
}
