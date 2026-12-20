import dotenv from 'dotenv';
import nodemailer from 'nodemailer';

dotenv.config({ quiet: true });

const PLACEHOLDER_KEYS = new Set([
  '',
  'YOUR_BREVO_SMTP_KEY',
  'YOUR_VERIFIED_SENDER_EMAIL',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let cachedTransporter = null;
let cachedSignature = '';

function getSmtpSettings() {
  // Reload .env dynamically so editing .env works immediately on Retry Email without server restart
  dotenv.config({ override: true, quiet: true });
  const host = (process.env.SMTP_HOST || 'smtp-relay.brevo.com').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true';
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || '').trim();
  const apiKey = (
    process.env.BREVO_API_KEY ||
    (pass.startsWith('xkeysib-') ? pass : '')
  ).trim();
  return { host, port, secure, user, pass, from, apiKey };
}

export function validateEmailAddress(email) {
  return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
}

export function isMailerConfigured() {
  const { host, port, user, pass, from, apiKey } = getSmtpSettings();
  if (!from || PLACEHOLDER_KEYS.has(from) || !validateEmailAddress(from)) {
    return false;
  }
  if (apiKey && !PLACEHOLDER_KEYS.has(apiKey)) {
    return true;
  }
  if (!host || !Number.isFinite(port) || port <= 0) return false;
  if (!user || PLACEHOLDER_KEYS.has(user)) return false;
  if (!pass || PLACEHOLDER_KEYS.has(pass)) return false;
  return true;
}

export function getConfigurationErrorReason() {
  const { host, user, pass, from, apiKey } = getSmtpSettings();
  if (!from || PLACEHOLDER_KEYS.has(from) || !validateEmailAddress(from)) {
    return 'SMTP_FROM must be set to your verified Brevo sender email in .env.';
  }
  if (apiKey && !PLACEHOLDER_KEYS.has(apiKey)) {
    return null;
  }
  if (!host) return 'SMTP_HOST is not configured in .env.';
  if (!user || PLACEHOLDER_KEYS.has(user)) {
    return 'SMTP_USER is not configured in .env.';
  }
  if (!pass || PLACEHOLDER_KEYS.has(pass)) {
    return 'SMTP_PASS still contains the placeholder value. Set your Brevo SMTP key (or BREVO_API_KEY) in .env.';
  }
  return null;
}

export function getSenderAddress(libraryName = 'LIBRAVERSE Smart College Library') {
  const { from } = getSmtpSettings();
  if (!from || PLACEHOLDER_KEYS.has(from)) {
    return '';
  }
  return `${libraryName} <${from}>`;
}

/**
 * Returns the shared singleton Nodemailer transporter for Brevo SMTP.
 */
export function getMailer() {
  const { host, port, secure, user, pass } = getSmtpSettings();
  const signature = `${host}|${port}|${secure}|${user}|${pass}`;

  if (!cachedTransporter || cachedSignature !== signature) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure, // false for STARTTLS on port 587
      auth: {
        user,
        pass,
      },
      tls: {
        minVersion: 'TLSv1.2',
      },
    });
    cachedSignature = signature;
  }
  return cachedTransporter;
}

export async function verifySmtpConnection() {
  const { host, port } = getSmtpSettings();
  const configError = getConfigurationErrorReason();
  if (configError) {
    return {
      ok: false,
      configured: false,
      host,
      port,
      error: configError,
    };
  }

  try {
    const transporter = getMailer();
    await transporter.verify();
    return {
      ok: true,
      configured: true,
      host,
      port,
      error: null,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const { pass } = getSmtpSettings();
    const message =
      raw.includes('535') && pass.startsWith('xkeysib-')
        ? "Brevo rejected SMTP login (535 5.7.8): SMTP_PASS in .env starts with 'xkeysib-' (a Brevo API key). Generate an SMTP key starting with 'xsmtpsib-' under Brevo Settings -> SMTP & API -> SMTP tab and set it as SMTP_PASS."
        : raw;
    return {
      ok: false,
      configured: true,
      host,
      port,
      error: message,
    };
  }
}

async function sendViaBrevoHttpsApi({
  apiKey,
  fromEmail,
  fromName,
  to,
  subject,
  html,
  text,
}) {
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { email: fromEmail, name: fromName },
      to: [{ email: to.trim() }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(
      `Brevo HTTPS API error (${resp.status}): ${body.message || JSON.stringify(body)}`
    );
  }
  return {
    messageId: body.messageId || null,
    accepted: [to.trim()],
  };
}

export async function sendMailViaBrevo({
  to,
  subject,
  html,
  text,
  fromName = 'LIBRAVERSE Smart College Library',
}) {
  if (!validateEmailAddress(to)) {
    throw new Error(`Invalid recipient email address: "${to}"`);
  }
  const configError = getConfigurationErrorReason();
  if (configError) {
    const err = new Error(configError);
    err.code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  const { pass, from, apiKey } = getSmtpSettings();
  // Use Brevo HTTPS API automatically when BREVO_API_KEY (or xkeysib-) is set — works on Render/Railway free tiers where port 587 is blocked
  if (apiKey) {
    return sendViaBrevoHttpsApi({
      apiKey,
      fromEmail: from,
      fromName,
      to,
      subject,
      html,
      text,
    });
  }

  const transporter = getMailer();
  const fromHeader = getSenderAddress(fromName);
  try {
    const info = await transporter.sendMail({
      from: fromHeader,
      to: to.trim(),
      subject,
      html,
      text,
    });
    return {
      messageId: info.messageId || null,
      accepted: info.accepted || [],
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('535') && pass.startsWith('xkeysib-')) {
      throw new Error(
        "Brevo rejected SMTP login (535 5.7.8): SMTP_PASS in .env starts with 'xkeysib-' (API key). Replace it with an SMTP key starting with 'xsmtpsib-' or set BREVO_API_KEY."
      );
    }
    throw err;
  }
}
