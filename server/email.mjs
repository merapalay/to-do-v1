const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email'

export class EmailNotConfiguredError extends Error {
  constructor() {
    super('No email provider is configured.')
    this.code = 'email_not_configured'
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function resolveEmailProvider() {
  const explicit = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase()
  if (explicit === 'resend' || explicit === 'brevo') return explicit
  if (explicit === 'console') {
    if (process.env.NODE_ENV !== 'production' || process.env.ALLOW_CONSOLE_EMAIL === 'true') {
      return 'console'
    }
    return null
  }
  if (process.env.RESEND_API_KEY) return 'resend'
  if (process.env.BREVO_API_KEY) return 'brevo'
  if (process.env.NODE_ENV !== 'production' || process.env.ALLOW_CONSOLE_EMAIL === 'true') {
    return 'console'
  }
  return null
}

function buildMessage({ code, link, mode }) {
  const safeCode = escapeHtml(code)
  const safeLink = escapeHtml(link)
  const subject =
    mode === 'link' ? 'Your TO_DO_v1 sign-in link' : `Your TO_DO_v1 sign-in code: ${code}`

  const text = [
    'Sign in to TO_DO_v1',
    '',
    `Your one-time code is ${code}.`,
    '',
    'Or open this link to sign in:',
    link,
    '',
    'This code and link expire in 10 minutes and can only be used once.',
    "If you didn't ask for this email, you can ignore it.",
  ].join('\n')

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:32px 16px;background:#f3faf6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#173a2e;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #d7ece1;border-radius:16px;padding:32px;">
      <p style="margin:0 0 6px;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#0f9d76;">TO_DO_v1</p>
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;">Sign in to your lists</h1>
      <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#456156;">Use this one-time code, or open the button below on the device where you started signing in.</p>
      <p style="margin:0 0 20px;padding:14px;border-radius:12px;background:#f3faf6;border:1px dashed #9ed9c0;text-align:center;font-size:30px;font-weight:800;letter-spacing:0.3em;color:#0b7a5c;">${safeCode}</p>
      <p style="margin:0 0 22px;text-align:center;">
        <a href="${safeLink}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#0f9d76;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Sign in to TO_DO_v1</a>
      </p>
      <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#6b8378;">The code and link expire in 10 minutes and can only be used once.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#6b8378;">If you didn't ask for this email, you can ignore it.</p>
    </div>
  </body>
</html>`

  return { subject, text, html }
}

async function sendWithResend({ to, subject, text, html }) {
  const from = process.env.RESEND_FROM || 'TO_DO_v1 <onboarding@resend.dev>'
  const response = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Resend responded ${response.status}: ${detail.slice(0, 500)}`)
  }
}

async function sendWithBrevo({ to, subject, text, html }) {
  const senderEmail = process.env.EMAIL_FROM
  if (!senderEmail) {
    throw new Error('EMAIL_FROM must be set when using the Brevo provider.')
  }
  const response = await fetch(BREVO_ENDPOINT, {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: process.env.EMAIL_FROM_NAME || 'TO_DO_v1', email: senderEmail },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`Brevo responded ${response.status}: ${detail.slice(0, 500)}`)
  }
}

/**
 * Sends a sign-in email. Returns the provider that handled it.
 * The console provider is for local development only and never delivers mail.
 */
export async function sendAuthEmail({ to, code, link, mode }) {
  const provider = resolveEmailProvider()
  if (!provider) throw new EmailNotConfiguredError()

  if (provider === 'console') {
    console.log(`[email:console] to=${to} code=${code} link=${link}`)
    return provider
  }

  const message = buildMessage({ code, link, mode })
  const payload = { to, ...message }

  if (provider === 'resend') await sendWithResend(payload)
  else if (provider === 'brevo') await sendWithBrevo(payload)
  else throw new EmailNotConfiguredError()

  console.log(`[email:${provider}] sent sign-in email to ${to}`)
  return provider
}
