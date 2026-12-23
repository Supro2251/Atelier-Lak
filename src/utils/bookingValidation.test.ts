import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_SERVICE_IDS,
  buildCalendarMonth,
  canonicalPromoKey,
  escapeHtml,
  formatEur,
  formatSlovakDate,
  getServicePrice,
  isSunday,
  normalizePromoCode,
  sanitizeHeader,
  validateBookingInput,
} from './bookingValidation';

const TODAY = '2026-12-22';

test('validateBookingInput accepts a complete valid date-only reservation', () => {
  const result = validateBookingInput(
    {
      firstName: 'Peter',
      lastName: 'Kováč',
      phone: '0905 123 456',
      email: 'peter.kovac@example.sk',
      date: '2026-12-28',
      serviceId: 'complete-interior',
      vehicle: 'Porsche 911',
      note: 'Prosím aj o čistenie kufra.',
    },
    TODAY
  );

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
  assert.equal(result.sanitized?.firstName, 'Peter');
  assert.equal(result.sanitized?.lastName, 'Kováč');
  assert.equal(result.sanitized?.date, '2026-12-28');
  assert.equal(result.sanitized?.email, 'peter.kovac@example.sk');
});

test('validateBookingInput returns Slovak errors for every missing required field', () => {
  const result = validateBookingInput({}, TODAY);

  assert.equal(result.valid, false);
  assert.ok(result.errors.firstName);
  assert.ok(result.errors.lastName);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.email);
  assert.ok(result.errors.date);
  assert.ok(result.errors.serviceId);
});

test('validateBookingInput rejects invalid email and phone formats', () => {
  const result = validateBookingInput(
    {
      firstName: 'Jana',
      lastName: 'Nováková',
      phone: '123',
      email: 'jana-invalid-email',
      date: '2026-12-29',
      serviceId: 'cabin-detailing',
    },
    TODAY
  );

  assert.equal(result.valid, false);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.email);
  assert.equal(result.errors.firstName, undefined);
  assert.equal(result.errors.date, undefined);
});

test('validateBookingInput rejects past dates and Sundays', () => {
  const past = validateBookingInput(
    {
      firstName: 'Marek',
      lastName: 'Tóth',
      phone: '+421 911 222 333',
      email: 'marek@example.sk',
      date: '2026-12-20',
      serviceId: 'leather-care',
    },
    TODAY
  );
  assert.equal(past.valid, false);
  assert.ok(past.errors.date?.includes('minulosti'));

  // 2026-12-27 is Sunday
  assert.equal(isSunday('2026-12-27'), true);
  const sunday = validateBookingInput(
    {
      firstName: 'Marek',
      lastName: 'Tóth',
      phone: '+421 911 222 333',
      email: 'marek@example.sk',
      date: '2026-12-27',
      serviceId: 'textile-deep-clean',
    },
    TODAY
  );
  assert.equal(sunday.valid, false);
  assert.ok(sunday.errors.date?.includes('nedeľu'));
});

test('buildCalendarMonth creates a Monday-first 7-column grid with closed Sundays', () => {
  const cells = buildCalendarMonth(2026, 11, TODAY);
  assert.equal(cells.length % 7, 0);
  assert.equal(cells[0].isoDate, '2026-11-30');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].isoDate, '2026-12-01');
  assert.equal(cells[1].inCurrentMonth, true);

  const todayCell = cells.find((c) => c.isoDate === TODAY);
  assert.equal(todayCell?.isToday, true);
  assert.equal(todayCell?.isPast, false);

  const dec27 = cells.find((c) => c.isoDate === '2026-12-27');
  assert.equal(dec27?.isClosed, true);

  const dec21 = cells.find((c) => c.isoDate === '2026-12-21');
  assert.equal(dec21?.isPast, true);
});

test('formatSlovakDate formats dates cleanly in Slovak', () => {
  assert.equal(formatSlovakDate('2026-12-28'), '28. decembra 2026');
  assert.equal(formatSlovakDate('2026-12-28', true), 'Pondelok, 28. decembra 2026');
});

test('escapeHtml and sanitizeHeader block markup and CRLF injection', () => {
  assert.equal(
    escapeHtml('<script>alert("x")</script>&\''),
    '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;&#39;'
  );
  assert.equal(sanitizeHeader('Test\r\nBcc: evil@example.com'), 'Test Bcc: evil@example.com');
});

test('all service prices are within 50 to 100 EUR and format cleanly', () => {
  for (const id of ALLOWED_SERVICE_IDS) {
    const price = getServicePrice(id);
    assert.ok(price >= 50 && price <= 100, `Price for ${id} (${price}) must be between 50 and 100`);
  }
  assert.equal(formatEur(55), '55 €');
  assert.equal(formatEur(0), '0 €');
  assert.equal(formatEur(-10), '0 €');
});

test('normalizePromoCode and validateBookingInput handle promo codes cleanly', () => {
  assert.equal(normalizePromoCode('  al-3tah-bga8  '), 'AL-3TAH-BGA8');
  assert.equal(normalizePromoCode('1. `al–3tah bga8`\u200B'), 'AL-3TAH-BGA8');
  assert.equal(canonicalPromoKey('AL 3TAH BGA8'), 'AL3TAHBGA8');
  assert.equal(canonicalPromoKey('al3tahbga8'), 'AL3TAHBGA8');
  assert.equal(canonicalPromoKey('AL–3TAH—BGA8'), 'AL3TAHBGA8');

  const valid = validateBookingInput(
    {
      firstName: 'Peter',
      lastName: 'Kováč',
      phone: '0905 123 456',
      email: 'peter.kovac@example.sk',
      date: '2026-12-28',
      serviceId: 'leather-care',
      promoCode: '  al-3tah-bga8 ',
    },
    TODAY
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.sanitized?.promoCode, 'AL-3TAH-BGA8');

  const invalid = validateBookingInput(
    {
      firstName: 'Peter',
      lastName: 'Kováč',
      phone: '0905 123 456',
      email: 'peter.kovac@example.sk',
      date: '2026-12-28',
      serviceId: 'leather-care',
      promoCode: 'BAD CODE!@#',
    },
    TODAY
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.promoCode);
});
