import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import {
  canonicalPromoKey,
  escapeHtml,
  formatEur,
  formatSlovakDate,
  generateReservationCode,
  getServicePrice,
  getServiceTitle,
  normalizePromoCode,
  sanitizeHeader,
  validateBookingInput,
  type BookingInput,
} from './src/utils/bookingValidation.ts';

interface PricingBreakdown {
  originalPriceEur: number;
  discountEur: number;
  finalPriceEur: number;
  appliedPromoCode: string | null;
}

interface StoredReservation {
  id: string;
  createdAt: string;
  booking: BookingInput;
  pricing: PricingBreakdown;
  ownerMailSent: boolean;
  customerMailSent: boolean;
}

interface OutgoingEmail {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

const PORT = Number(process.env.PORT || 3000);
const OWNER_NOTIFY_EMAIL = sanitizeHeader(
  process.env.BOOKING_NOTIFY_EMAIL || 'atelier.lak.detailing@gmail.com'
);
const STUDIO_PHONE = '0911 638 221';
const STUDIO_NAME = 'Atelier Lak';

// 10 unique server-side discount codes (100% discount -> 0 € free service).
// Kept strictly on the server so they are never exposed in client-side JS bundles.
const PROMO_CODES = [
  'AL-3TAH-BGA8',
  'AL-9BYD-J469',
  'AL-YB73-M6H4',
  'AL-BQ7Q-KHNG',
  'AL-X4B2-VG2X',
  'AL-QVHB-EYUF',
  'AL-KEVP-LJKL',
  'AL-XMB3-NYHZ',
  'AL-4XLQ-RANX',
  'AL-9EJ2-BXA6',
] as const;
const PROMO_CODE_BY_KEY = new Map<string, string>(
  PROMO_CODES.map((code) => [canonicalPromoKey(code), code])
);
const usedPromoCodes = new Set<string>();

function evaluatePromoCode(
  rawCode: string,
  serviceId: string
): { valid: boolean; status: number; code?: string; pricing?: PricingBreakdown; message: string } {
  const normalized = normalizePromoCode(rawCode);
  const key = canonicalPromoKey(rawCode);
  if (!normalized || !key) {
    return { valid: false, status: 400, message: 'Zadajte zľavový kód.' };
  }
  const canonicalCode = PROMO_CODE_BY_KEY.get(key);
  if (!canonicalCode) {
    return { valid: false, status: 404, message: 'Zadaný zľavový kód nie je platný.' };
  }
  if (usedPromoCodes.has(canonicalCode)) {
    return { valid: false, status: 409, message: 'Tento zľavový kód už bol použitý.' };
  }
  const originalPriceEur = getServicePrice(serviceId);
  return {
    valid: true,
    status: 200,
    code: canonicalCode,
    pricing: {
      originalPriceEur,
      discountEur: originalPriceEur,
      finalPriceEur: 0,
      appliedPromoCode: canonicalCode,
    },
    message: 'Zľavový kód bol uplatnený.',
  };
}

// In-memory store keeping track of reservations for the running server
const reservations: StoredReservation[] = [];

// Lightweight in-memory per-IP rate limiters
const rateLimitWindowMs = 10 * 60 * 1000;
const rateLimitMaxRequests = 12;
const promoRateLimitMaxRequests = 25;
const ipRequests = new Map<string, number[]>();
const promoIpRequests = new Map<string, number[]>();

function checkRateLimit(store: Map<string, number[]>, ip: string, maxRequests: number): boolean {
  const now = Date.now();
  const timestamps = (store.get(ip) || []).filter((ts) => now - ts < rateLimitWindowMs);
  if (timestamps.length >= maxRequests) {
    store.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  store.set(ip, timestamps);
  return false;
}

function isRateLimited(ip: string): boolean {
  return checkRateLimit(ipRequests, ip, rateLimitMaxRequests);
}

function isPromoRateLimited(ip: string): boolean {
  return checkRateLimit(promoIpRequests, ip, promoRateLimitMaxRequests);
}

function cleanEnv(value: string | undefined): string {
  const trimmed = (value || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function resolveSmtpEnv():
  | {
      configured: true;
      config: {
        host: string;
        port: number;
        secure: boolean;
        user: string;
        pass: string;
        from: string;
      };
    }
  | { configured: false; reason: 'missing_smtp_pass' | 'missing_smtp_host' } {
  const rawPass =
    process.env.SMTP_PASS ||
    process.env.SMTP_PASSWORD ||
    process.env.GMAIL_APP_PASSWORD ||
    process.env.EMAIL_PASS ||
    '';
  const pass = cleanEnv(rawPass).replace(/\s+/g, '');
  if (!pass) {
    return { configured: false, reason: 'missing_smtp_pass' };
  }

  const user =
    cleanEnv(process.env.SMTP_USER || process.env.EMAIL_USER) || OWNER_NOTIFY_EMAIL;
  const isGmail = user.toLowerCase().endsWith('@gmail.com');
  const host = cleanEnv(process.env.SMTP_HOST) || (isGmail ? 'smtp.gmail.com' : '');
  if (!host) {
    return { configured: false, reason: 'missing_smtp_host' };
  }

  const rawPort = Number.parseInt(cleanEnv(process.env.SMTP_PORT), 10);
  const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 465;

  const rawSecure = cleanEnv(process.env.SMTP_SECURE).toLowerCase();
  const secure = rawSecure
    ? ['true', '1', 'yes'].includes(rawSecure)
    : port === 465;

  const from = sanitizeHeader(cleanEnv(process.env.SMTP_FROM) || `${STUDIO_NAME} <${user}>`);

  return {
    configured: true,
    config: { host, port, secure, user, pass, from },
  };
}

function resolveBrevoEnv():
  | {
      configured: true;
      config: {
        apiKey: string;
        senderEmail: string;
        senderName: string;
      };
    }
  | { configured: false } {
  const apiKey = cleanEnv(process.env.BREVO_API_KEY);
  if (!apiKey) return { configured: false };

  const senderEmail =
    cleanEnv(process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER) || OWNER_NOTIFY_EMAIL;
  const senderName = cleanEnv(process.env.BREVO_SENDER_NAME) || STUDIO_NAME;

  return {
    configured: true,
    config: { apiKey, senderEmail, senderName },
  };
}

function getSmtpConfig() {
  const resolved = resolveSmtpEnv();
  return resolved.configured ? resolved.config : null;
}

async function sendViaBrevo(
  config: { apiKey: string; senderEmail: string; senderName: string },
  email: OutgoingEmail
): Promise<boolean> {
  const payload: {
    sender: { name: string; email: string };
    to: Array<{ email: string }>;
    replyTo?: { email: string };
    subject: string;
    htmlContent: string;
    textContent: string;
  } = {
    sender: {
      name: sanitizeHeader(config.senderName),
      email: sanitizeHeader(config.senderEmail),
    },
    to: [{ email: sanitizeHeader(email.to) }],
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text,
  };

  if (email.replyTo) {
    payload.replyTo = { email: sanitizeHeader(email.replyTo) };
  }

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': config.apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      console.error('[reservations] Brevo API send failed:', { status: response.status });
      return false;
    }
    return true;
  } catch (err) {
    const name = err instanceof Error ? err.name : 'ERROR';
    console.error('[reservations] Brevo API request error:', { code: name });
    return false;
  }
}

async function dispatchEmailPair(
  ownerEmail: OutgoingEmail,
  customerEmail: OutgoingEmail
): Promise<{ configured: boolean; ownerMailSent: boolean; customerMailSent: boolean }> {
  const brevo = resolveBrevoEnv();
  if (brevo.configured) {
    const [ownerMailSent, customerMailSent] = await Promise.all([
      sendViaBrevo(brevo.config, ownerEmail),
      sendViaBrevo(brevo.config, customerEmail),
    ]);
    return {
      configured: true,
      ownerMailSent,
      customerMailSent,
    };
  }

  const smtp = getSmtpConfig();
  if (!smtp) {
    return {
      configured: false,
      ownerMailSent: false,
      customerMailSent: false,
    };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  const [ownerResult, customerResult] = await Promise.allSettled([
    transporter.sendMail({
      from: smtp.from,
      to: ownerEmail.to,
      replyTo: ownerEmail.replyTo,
      subject: ownerEmail.subject,
      text: ownerEmail.text,
      html: ownerEmail.html,
    }),
    transporter.sendMail({
      from: smtp.from,
      to: customerEmail.to,
      subject: customerEmail.subject,
      text: customerEmail.text,
      html: customerEmail.html,
    }),
  ]);

  if (ownerResult.status === 'rejected') {
    const err = ownerResult.reason as { code?: string; responseCode?: number } | undefined;
    console.error('[reservations] Owner SMTP send failed:', {
      code: err?.code || 'ERROR',
      responseCode: err?.responseCode ?? null,
    });
  }
  if (customerResult.status === 'rejected') {
    const err = customerResult.reason as { code?: string; responseCode?: number } | undefined;
    console.error('[reservations] Customer SMTP send failed:', {
      code: err?.code || 'ERROR',
      responseCode: err?.responseCode ?? null,
    });
  }

  return {
    configured: true,
    ownerMailSent: ownerResult.status === 'fulfilled',
    customerMailSent: customerResult.status === 'fulfilled',
  };
}

function formatFinalPriceLabel(pricing: PricingBreakdown): string {
  return pricing.finalPriceEur === 0
    ? `${formatEur(0)} (zadarmo)`
    : formatEur(pricing.finalPriceEur);
}

function buildOwnerEmail(id: string, booking: BookingInput, pricing: PricingBreakdown): OutgoingEmail {
  const fullName = `${booking.firstName} ${booking.lastName}`;
  const formattedDate = formatSlovakDate(booking.date, true);
  const serviceTitle = getServiceTitle(booking.serviceId);
  const finalPriceLabel = formatFinalPriceLabel(pricing);

  const subject = sanitizeHeader(
    `Nová rezervácia ${id} – ${fullName} (${booking.date})`
  );

  const textLines = [
    `Nová rezervácia zo stránky ${STUDIO_NAME}`,
    `Číslo rezervácie: ${id}`,
    '',
    `Meno a priezvisko: ${fullName}`,
    `Telefón: ${booking.phone}`,
    `E-mail zákazníka: ${booking.email}`,
    `Termín: ${formattedDate}`,
    `Služba: ${serviceTitle}`,
    `Pôvodná cena: ${formatEur(pricing.originalPriceEur)}`,
    ...(pricing.appliedPromoCode
      ? [
          `Zľavový kód: ${pricing.appliedPromoCode}`,
          `Zľava: -${formatEur(pricing.discountEur)}`,
        ]
      : []),
    `K úhrade: ${finalPriceLabel}`,
    ...(booking.vehicle ? [`Vozidlo: ${booking.vehicle}`] : []),
    ...(booking.note ? [`Poznámka: ${booking.note}`] : []),
  ];

  const html = `<!doctype html>
<html lang="sk">
<body style="margin:0;padding:24px;background:#0A0A0B;color:#F4F3EF;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#141417;border:1px solid #26262B;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;border-bottom:1px solid #26262B;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D49A3A;">${escapeHtml(STUDIO_NAME)}</div>
        <h1 style="margin:8px 0 0;font-size:20px;font-weight:600;color:#F4F3EF;">Sumarizácia novej rezervácie</h1>
        <div style="margin-top:6px;font-size:13px;color:#A1A1AA;">Referencia: ${escapeHtml(id)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font-size:14px;">
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;width:160px;">Meno a priezvisko</td>
            <td style="color:#F4F3EF;font-weight:600;border-bottom:1px solid #232329;">${escapeHtml(fullName)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Telefón</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(booking.phone)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">E-mail zákazníka</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(booking.email)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Termín</td>
            <td style="color:#D49A3A;font-weight:600;border-bottom:1px solid #232329;">${escapeHtml(formattedDate)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Služba</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(serviceTitle)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Pôvodná cena</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(formatEur(pricing.originalPriceEur))}</td>
          </tr>
          ${
            pricing.appliedPromoCode
              ? `<tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Zľavový kód</td>
            <td style="color:#D49A3A;font-family:monospace;border-bottom:1px solid #232329;">${escapeHtml(pricing.appliedPromoCode)} (-${escapeHtml(formatEur(pricing.discountEur))})</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">K úhrade</td>
            <td style="color:#D49A3A;font-weight:600;border-bottom:1px solid #232329;">${escapeHtml(finalPriceLabel)}</td>
          </tr>
          ${
            booking.vehicle
              ? `<tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Vozidlo</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(booking.vehicle)}</td>
          </tr>`
              : ''
          }
          ${
            booking.note
              ? `<tr>
            <td style="color:#A1A1AA;vertical-align:top;">Poznámka</td>
            <td style="color:#F4F3EF;white-space:pre-line;">${escapeHtml(booking.note)}</td>
          </tr>`
              : ''
          }
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    to: OWNER_NOTIFY_EMAIL,
    replyTo: sanitizeHeader(booking.email),
    subject,
    text: textLines.join('\n'),
    html,
  };
}

function buildCustomerConfirmationEmail(
  id: string,
  booking: BookingInput,
  pricing: PricingBreakdown
): OutgoingEmail {
  const fullName = `${booking.firstName} ${booking.lastName}`;
  const formattedDate = formatSlovakDate(booking.date, true);
  const serviceTitle = getServiceTitle(booking.serviceId);
  const finalPriceLabel = formatFinalPriceLabel(pricing);

  const subject = sanitizeHeader(
    `Potvrdenie rezervácie ${id} – ${STUDIO_NAME}`
  );

  const textLines = [
    `Dobrý deň, ${booking.firstName},`,
    '',
    `ďakujeme za vašu rezerváciu v štúdiu ${STUDIO_NAME}. Vašu objednávku sme úspešne prijali.`,
    '',
    `Číslo rezervácie: ${id}`,
    `Termín: ${formattedDate}`,
    `Služba: ${serviceTitle}`,
    `Pôvodná cena: ${formatEur(pricing.originalPriceEur)}`,
    ...(pricing.appliedPromoCode
      ? [
          `Zľavový kód: ${pricing.appliedPromoCode}`,
          `Zľava: -${formatEur(pricing.discountEur)}`,
        ]
      : []),
    `K úhrade: ${finalPriceLabel}`,
    `Meno a priezvisko: ${fullName}`,
    `Telefón: ${booking.phone}`,
    ...(booking.vehicle ? [`Vozidlo: ${booking.vehicle}`] : []),
    '',
    `V prípade potreby zmeny termínu nás prosím kontaktujte telefonicky na čísle ${STUDIO_PHONE}.`,
    '',
    `S pozdravom,`,
    `${STUDIO_NAME}`,
  ];

  const html = `<!doctype html>
<html lang="sk">
<body style="margin:0;padding:24px;background:#0A0A0B;color:#F4F3EF;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#141417;border:1px solid #26262B;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;border-bottom:1px solid #26262B;">
        <div style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#D49A3A;">${escapeHtml(STUDIO_NAME)}</div>
        <h1 style="margin:8px 0 0;font-size:20px;font-weight:600;color:#F4F3EF;">Potvrdenie vašej rezervácie</h1>
        <div style="margin-top:6px;font-size:13px;color:#A1A1AA;">Referencia: ${escapeHtml(id)}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;font-size:14px;line-height:1.6;color:#E4E4E7;">
        <p style="margin:0 0 16px;">Dobrý deň, ${escapeHtml(booking.firstName)},</p>
        <p style="margin:0 0 20px;">ďakujeme za vašu rezerváciu v štúdiu ${escapeHtml(STUDIO_NAME)}. Nižšie nájdete súhrn vašej objednávky:</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font-size:14px;background:#0F0F12;border:1px solid #232329;">
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;width:160px;">Termín</td>
            <td style="color:#D49A3A;font-weight:600;border-bottom:1px solid #232329;">${escapeHtml(formattedDate)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Služba</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(serviceTitle)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Pôvodná cena</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(formatEur(pricing.originalPriceEur))}</td>
          </tr>
          ${
            pricing.appliedPromoCode
              ? `<tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Zľavový kód</td>
            <td style="color:#D49A3A;font-family:monospace;border-bottom:1px solid #232329;">${escapeHtml(pricing.appliedPromoCode)} (-${escapeHtml(formatEur(pricing.discountEur))})</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">K úhrade</td>
            <td style="color:#D49A3A;font-weight:600;border-bottom:1px solid #232329;">${escapeHtml(finalPriceLabel)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;border-bottom:1px solid #232329;">Zákazník</td>
            <td style="color:#F4F3EF;border-bottom:1px solid #232329;">${escapeHtml(fullName)}</td>
          </tr>
          <tr>
            <td style="color:#A1A1AA;">Telefón</td>
            <td style="color:#F4F3EF;">${escapeHtml(booking.phone)}</td>
          </tr>
          ${
            booking.vehicle
              ? `<tr>
            <td style="color:#A1A1AA;border-top:1px solid #232329;">Vozidlo</td>
            <td style="color:#F4F3EF;border-top:1px solid #232329;">${escapeHtml(booking.vehicle)}</td>
          </tr>`
              : ''
          }
        </table>
        <p style="margin:20px 0 0;color:#A1A1AA;font-size:13px;">Potrebujete termín upraviť? Zavolajte nám na <strong style="color:#F4F3EF;">${escapeHtml(STUDIO_PHONE)}</strong>.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    to: sanitizeHeader(booking.email),
    subject,
    text: textLines.join('\n'),
    html,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.post('/api/promo/validate', (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isPromoRateLimited(clientIp)) {
      res.status(429).json({
        valid: false,
        message: 'Skúšali ste príliš veľa kódov za krátky čas. Skúste to prosím neskôr.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawCode = typeof body.code === 'string' ? body.code : '';
    const rawServiceId = typeof body.serviceId === 'string' ? body.serviceId : 'complete-interior';
    const check = evaluatePromoCode(rawCode, rawServiceId);

    res.status(check.status).json({
      valid: check.valid,
      code: check.code ?? null,
      originalPriceEur: check.pricing?.originalPriceEur ?? null,
      discountEur: check.pricing?.discountEur ?? null,
      finalPriceEur: check.pricing?.finalPriceEur ?? null,
      message: check.message,
    });
  });

  app.post('/api/reservations', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        success: false,
        message: 'Odoslali ste príliš veľa žiadostí za krátky čas. Skúste to prosím o niekoľko minút.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const validation = validateBookingInput(body);

    if (!validation.valid || !validation.sanitized) {
      res.status(400).json({
        success: false,
        message: 'Niektoré povinné polia chýbajú alebo nie sú správne vyplnené.',
        errors: validation.errors,
      });
      return;
    }

    const booking = validation.sanitized;
    const basePrice = getServicePrice(booking.serviceId);
    let pricing: PricingBreakdown = {
      originalPriceEur: basePrice,
      discountEur: 0,
      finalPriceEur: basePrice,
      appliedPromoCode: null,
    };

    if (booking.promoCode) {
      const check = evaluatePromoCode(booking.promoCode, booking.serviceId);
      if (!check.valid || !check.pricing) {
        res.status(check.status === 409 ? 409 : 400).json({
          success: false,
          message: check.message,
          errors: { promoCode: check.message },
        });
        return;
      }
      pricing = check.pricing;
    }

    const suffix = String(crypto.randomInt(1000, 9999));
    const reservationId = generateReservationCode(new Date(), suffix);
    const ownerMail = buildOwnerEmail(reservationId, booking, pricing);
    const customerMail = buildCustomerConfirmationEmail(reservationId, booking, pricing);

    const dispatch = await dispatchEmailPair(ownerMail, customerMail);

    if (dispatch.configured && (!dispatch.ownerMailSent || !dispatch.customerMailSent)) {
      console.error(`[reservations] Email dispatch incomplete for ${reservationId}`, {
        ownerMailSent: dispatch.ownerMailSent,
        customerMailSent: dispatch.customerMailSent,
      });
      res.status(502).json({
        success: false,
        message: `Rezerváciu sa nepodarilo odoslať e-mailom. Skúste to prosím znova alebo zavolajte na ${STUDIO_PHONE}.`,
      });
      return;
    }

    if (pricing.appliedPromoCode) {
      usedPromoCodes.add(pricing.appliedPromoCode);
    }

    reservations.push({
      id: reservationId,
      createdAt: new Date().toISOString(),
      booking,
      pricing,
      ownerMailSent: dispatch.ownerMailSent,
      customerMailSent: dispatch.customerMailSent,
    });

    if (!dispatch.configured) {
      console.info(
        `[reservations] Recorded ${reservationId} (${booking.date}) - email provider not configured.`
      );
    }

    // Response strictly omits OWNER_NOTIFY_EMAIL so it is never exposed through the booking flow
    res.status(200).json({
      success: true,
      reservationId,
      deliveryMode: dispatch.configured ? 'sent' : 'not_configured',
      summary: {
        fullName: `${booking.firstName} ${booking.lastName}`,
        phone: booking.phone,
        email: booking.email,
        date: booking.date,
        formattedDate: formatSlovakDate(booking.date, true),
        serviceTitle: getServiceTitle(booking.serviceId),
        vehicle: booking.vehicle ?? null,
        originalPriceEur: pricing.originalPriceEur,
        discountEur: pricing.discountEur,
        finalPriceEur: pricing.finalPriceEur,
        appliedPromoCode: pricing.appliedPromoCode,
      },
    });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ success: false, message: 'Požadovaný endpoint neexistuje.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const serverDir = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(serverDir, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    console.error(`[server] Missing build directory at ${distDir}. Run "npm run build" first.`);
    app.get('*', (_req: Request, res: Response) => {
      res.status(503).send('Aplikácia nie je zostavená. Spustite prosím npm run build.');
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const brevoStatus = resolveBrevoEnv();
    const smtpStatus = resolveSmtpEnv();
    console.info(`Atelier Lak server running on http://0.0.0.0:${PORT}`);
    if (brevoStatus.configured) {
      console.info('[mail] provider=brevo_http configured=true');
    } else if (smtpStatus.configured) {
      console.info(
        `[mail] provider=smtp configured=true host=${smtpStatus.config.host} port=${smtpStatus.config.port} secure=${smtpStatus.config.secure}`
      );
    } else {
      console.info(`[mail] provider=none configured=false reason=${smtpStatus.reason}`);
    }
  });

  const shutdown = (signal: string) => {
    console.info(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
