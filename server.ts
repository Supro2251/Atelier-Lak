import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import {
  escapeHtml,
  formatSlovakDate,
  generateReservationCode,
  getServiceTitle,
  sanitizeHeader,
  validateBookingInput,
  type BookingInput,
} from './src/utils/bookingValidation.ts';

interface StoredReservation {
  id: string;
  createdAt: string;
  booking: BookingInput;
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

// In-memory store keeping track of reservations for the running server
const reservations: StoredReservation[] = [];

// Lightweight in-memory per-IP rate limiter for reservation endpoint
const rateLimitWindowMs = 10 * 60 * 1000;
const rateLimitMaxRequests = 12;
const ipRequests = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (ipRequests.get(ip) || []).filter(
    (ts) => now - ts < rateLimitWindowMs
  );
  if (timestamps.length >= rateLimitMaxRequests) {
    ipRequests.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipRequests.set(ip, timestamps);
  return false;
}

function getSmtpConfig() {
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  if (!pass) return null;

  const user = (process.env.SMTP_USER || OWNER_NOTIFY_EMAIL).trim();
  const isGmail = user.toLowerCase().endsWith('@gmail.com');
  const host = (process.env.SMTP_HOST || (isGmail ? 'smtp.gmail.com' : '')).trim();
  if (!host) return null;

  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const from = sanitizeHeader(process.env.SMTP_FROM || `${STUDIO_NAME} <${user}>`);

  return { host, port, secure, user, pass, from };
}

async function dispatchEmailPair(
  ownerEmail: OutgoingEmail,
  customerEmail: OutgoingEmail
): Promise<{ configured: boolean; ownerMailSent: boolean; customerMailSent: boolean }> {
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
    console.error('[reservations] Owner SMTP send failed:', (ownerResult.reason as { code?: string })?.code || 'ERROR');
  }
  if (customerResult.status === 'rejected') {
    console.error('[reservations] Customer SMTP send failed:', (customerResult.reason as { code?: string })?.code || 'ERROR');
  }

  return {
    configured: true,
    ownerMailSent: ownerResult.status === 'fulfilled',
    customerMailSent: customerResult.status === 'fulfilled',
  };
}

function buildOwnerEmail(id: string, booking: BookingInput): OutgoingEmail {
  const fullName = `${booking.firstName} ${booking.lastName}`;
  const formattedDate = formatSlovakDate(booking.date, true);
  const serviceTitle = getServiceTitle(booking.serviceId);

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

function buildCustomerConfirmationEmail(id: string, booking: BookingInput): OutgoingEmail {
  const fullName = `${booking.firstName} ${booking.lastName}`;
  const formattedDate = formatSlovakDate(booking.date, true);
  const serviceTitle = getServiceTitle(booking.serviceId);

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
    const suffix = String(crypto.randomInt(1000, 9999));
    const reservationId = generateReservationCode(new Date(), suffix);
    const ownerMail = buildOwnerEmail(reservationId, booking);
    const customerMail = buildCustomerConfirmationEmail(reservationId, booking);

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

    reservations.push({
      id: reservationId,
      createdAt: new Date().toISOString(),
      booking,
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
    console.info(`Atelier Lak server running on http://0.0.0.0:${PORT}`);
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
