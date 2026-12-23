export const ALLOWED_SERVICE_IDS = [
  'cabin-detailing',
  'textile-deep-clean',
  'leather-care',
  'complete-interior',
] as const;

export const SERVICE_TITLES: Record<string, string> = {
  'cabin-detailing': 'Detailné čistenie interiéru a dezinfekcia',
  'textile-deep-clean': 'Hĺbkové tepovanie a čistenie textílií',
  'leather-care': 'Čistenie a impregnácia kože',
  'complete-interior': 'Kompletný vnútorný detailing',
};

export const SERVICE_PRICES: Record<string, number> = {
  'cabin-detailing': 55,
  'textile-deep-clean': 70,
  'leather-care': 85,
  'complete-interior': 100,
};

export interface BookingInput {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  date: string; // YYYY-MM-DD
  serviceId: string;
  vehicle?: string;
  note?: string;
  promoCode?: string;
}

export interface BookingFieldErrors {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  date?: string;
  serviceId?: string;
  vehicle?: string;
  note?: string;
  promoCode?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: BookingFieldErrors;
  sanitized?: BookingInput;
}

export interface CalendarDayCell {
  isoDate: string;
  day: number;
  inCurrentMonth: boolean;
  isPast: boolean;
  isClosed: boolean;
  isToday: boolean;
}

const SLOVAK_MONTHS_NOMINATIVE = [
  'Január',
  'Február',
  'Marec',
  'Apríl',
  'Máj',
  'Jún',
  'Júl',
  'August',
  'September',
  'Október',
  'November',
  'December',
];

const SLOVAK_MONTHS_GENITIVE = [
  'januára',
  'februára',
  'marca',
  'apríla',
  'mája',
  'júna',
  'júla',
  'augusta',
  'septembra',
  'októbra',
  'novembra',
  'decembra',
];

const SLOVAK_WEEKDAYS_LONG = [
  'nedeľa',
  'pondelok',
  'utorok',
  'streda',
  'štvrtok',
  'piatok',
  'sobota',
];

export const SLOVAK_WEEKDAYS_SHORT = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'];

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getSlovakMonthName(monthIndex: number): string {
  return SLOVAK_MONTHS_NOMINATIVE[((monthIndex % 12) + 12) % 12];
}

export function isValidIsoDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isSunday(isoDate: string): boolean {
  if (!isValidIsoDate(isoDate)) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
}

export function formatSlovakDate(isoDate: string, includeWeekday = false): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const formatted = `${d}. ${SLOVAK_MONTHS_GENITIVE[m - 1]} ${y}`;
  if (!includeWeekday) return formatted;
  const weekday = SLOVAK_WEEKDAYS_LONG[dt.getUTCDay()];
  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capitalized}, ${formatted}`;
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const dt = new Date(Date.UTC(year, monthIndex, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildCalendarMonth(
  year: number,
  monthIndex: number,
  todayIso: string
): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayNumber = i - startOffset + 1;
    const cellDate = new Date(Date.UTC(year, monthIndex, dayNumber));
    const isoDate = toIsoDate(
      cellDate.getUTCFullYear(),
      cellDate.getUTCMonth(),
      cellDate.getUTCDate()
    );
    const inCurrentMonth =
      cellDate.getUTCMonth() === ((monthIndex % 12) + 12) % 12;
    const dayOfWeek = cellDate.getUTCDay();
    cells.push({
      isoDate,
      day: cellDate.getUTCDate(),
      inCurrentMonth,
      isPast: isoDate < todayIso,
      isClosed: dayOfWeek === 0,
      isToday: isoDate === todayIso,
    });
  }
  return cells;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function validateBookingInput(
  raw: Partial<Record<keyof BookingInput, unknown>>,
  todayIso: string = getTodayIso()
): ValidationResult {
  const str = (val: unknown) => (typeof val === 'string' ? val.trim() : '');

  const firstName = str(raw.firstName);
  const lastName = str(raw.lastName);
  const phone = str(raw.phone);
  const email = str(raw.email);
  const date = str(raw.date);
  const serviceId = str(raw.serviceId);
  const vehicle = str(raw.vehicle);
  const note = str(raw.note);
  const promoCode = normalizePromoCode(str(raw.promoCode));

  const errors: BookingFieldErrors = {};

  if (!firstName) {
    errors.firstName = 'Zadajte svoje meno.';
  } else if (firstName.length < 2) {
    errors.firstName = 'Meno musí mať aspoň 2 znaky.';
  } else if (firstName.length > 60) {
    errors.firstName = 'Meno nesmie byť dlhšie ako 60 znakov.';
  }

  if (!lastName) {
    errors.lastName = 'Zadajte svoje priezvisko.';
  } else if (lastName.length < 2) {
    errors.lastName = 'Priezvisko musí mať aspoň 2 znaky.';
  } else if (lastName.length > 60) {
    errors.lastName = 'Priezvisko nesmie byť dlhšie ako 60 znakov.';
  }

  if (!phone) {
    errors.phone = 'Zadajte telefónne číslo.';
  } else {
    const allowedChars = /^[+\d\s\-()/]+$/;
    const digits = normalizePhoneDigits(phone);
    if (!allowedChars.test(phone) || digits.length < 9 || digits.length > 15) {
      errors.phone = 'Zadajte platné telefónne číslo (napr. 0911 638 221).';
    }
  }

  if (!email) {
    errors.email = 'Zadajte e-mailovú adresu pre potvrdenie rezervácie.';
  } else {
    const emailPattern = /^[^\s@<>(),;:"'\\[\]]+@[^\s@<>(),;:"'\\[\]]+\.[^\s@<>(),;:"'\\[\]]{2,}$/;
    if (/[\r\n]/.test(email) || email.length > 120 || !emailPattern.test(email)) {
      errors.email = 'Zadajte platnú e-mailovú adresu (napr. meno@domena.sk).';
    }
  }

  if (!date) {
    errors.date = 'Vyberte si dátum rezervácie v kalendári.';
  } else if (!isValidIsoDate(date)) {
    errors.date = 'Zvolený dátum nemá platný formát.';
  } else if (date < todayIso) {
    errors.date = 'Nie je možné rezervovať termín v minulosti.';
  } else if (isSunday(date)) {
    errors.date = 'V nedeľu máme zatvorené. Vyberte prosím termín od pondelka do soboty.';
  }

  if (!serviceId) {
    errors.serviceId = 'Vyberte si požadovanú službu.';
  } else if (!(ALLOWED_SERVICE_IDS as readonly string[]).includes(serviceId)) {
    errors.serviceId = 'Vybraná služba neexistuje.';
  }

  if (vehicle.length > 100) {
    errors.vehicle = 'Označenie vozidla nesmie byť dlhšie ako 100 znakov.';
  }

  if (note.length > 500) {
    errors.note = 'Poznámka nesmie byť dlhšia ako 500 znakov.';
  }

  if (promoCode && (promoCode.length > 32 || !/^[A-Z0-9-]+$/.test(promoCode))) {
    errors.promoCode = 'Zľavový kód má neplatný formát.';
  }

  const valid = Object.keys(errors).length === 0;
  return valid
    ? {
        valid: true,
        errors: {},
        sanitized: {
          firstName,
          lastName,
          phone,
          email,
          date,
          serviceId,
          vehicle: vehicle || undefined,
          note: note || undefined,
          promoCode: promoCode || undefined,
        },
      }
    : { valid: false, errors };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export function getServiceTitle(serviceId: string): string {
  return SERVICE_TITLES[serviceId] ?? 'Vnútorný detailing';
}

export function getServicePrice(serviceId: string): number {
  return SERVICE_PRICES[serviceId] ?? SERVICE_PRICES['complete-interior'];
}

export function formatEur(amount: number): string {
  const safe = Math.max(0, Math.round(amount));
  return `${safe} €`;
}

export function normalizePromoCode(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[`'"„“”]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .trim()
    .replace(/^\d{1,2}[.)]\s+/, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toUpperCase();
}

export function canonicalPromoKey(raw: string): string {
  return normalizePromoCode(raw).replace(/[^A-Z0-9]/g, '');
}

export function generateReservationCode(now: Date = new Date(), suffix?: string): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const code = suffix ?? String(Math.floor(1000 + Math.random() * 9000));
  return `AL-${yy}${mm}-${code}`;
}
