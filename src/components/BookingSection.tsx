import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Tag, X } from 'lucide-react';
import { DETAILING_SERVICES, STUDIO_PHONE_DISPLAY, STUDIO_PHONE_HREF } from '../data/services';
import {
  formatEur,
  getServicePrice,
  getServiceTitle,
  normalizePromoCode,
  validateBookingInput,
  type BookingFieldErrors,
  type BookingInput,
} from '../utils/bookingValidation';
import { verifyPromoCodeLocally } from '../utils/promoHash';
import { BookingCalendar } from './BookingCalendar';

interface BookingSectionProps {
  selectedServiceId: string;
  onChangeServiceId: (serviceId: string) => void;
}

interface ReservationConfirmation {
  reservationId: string;
  deliveryMode: 'sent' | 'not_configured';
  summary: {
    fullName: string;
    phone: string;
    email: string;
    date: string;
    formattedDate: string;
    serviceTitle: string;
    vehicle: string | null;
    originalPriceEur: number;
    discountEur: number;
    finalPriceEur: number;
    appliedPromoCode: string | null;
  };
}

const EMPTY_FORM: BookingInput = {
  firstName: '',
  lastName: '',
  phone: '',
  email: '',
  date: '',
  serviceId: 'complete-interior',
  vehicle: '',
  note: '',
};

export function BookingSection({
  selectedServiceId,
  onChangeServiceId,
}: BookingSectionProps) {
  const [form, setForm] = useState<BookingInput>({
    ...EMPTY_FORM,
    serviceId: selectedServiceId || EMPTY_FORM.serviceId,
  });
  const [errors, setErrors] = useState<BookingFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<ReservationConfirmation | null>(null);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoStatus, setPromoStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  useEffect(() => {
    if (selectedServiceId) {
      setForm((prev) => ({ ...prev, serviceId: selectedServiceId }));
      setErrors((prev) => ({ ...prev, serviceId: undefined }));
    }
  }, [selectedServiceId]);

  function updateField<K extends keyof BookingInput>(field: K, value: BookingInput[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitError) setSubmitError(null);
  }

  async function handleApplyPromo() {
    const normalized = normalizePromoCode(promoInput);
    if (!normalized) {
      setPromoStatus({ type: 'error', message: 'Zadajte zľavový kód.' });
      return;
    }

    setCheckingPromo(true);
    setPromoStatus(null);
    setErrors((prev) => {
      if (!prev.promoCode) return prev;
      const next = { ...prev };
      delete next.promoCode;
      return next;
    });

    try {
      const response = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: normalized, serviceId: form.serviceId }),
      });
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : null;

      if (data) {
        if (!response.ok || !data.valid) {
          setAppliedPromoCode(null);
          setPromoStatus({
            type: 'error',
            message: data.message || 'Zadaný zľavový kód nie je platný.',
          });
          return;
        }

        setAppliedPromoCode(data.code);
        setPromoInput(data.code);
        setPromoStatus({
          type: 'success',
          message: data.message || 'Zľavový kód bol uplatnený.',
        });
        return;
      }

      // Server endpoint returned non-JSON (e.g. static preview/host): fall back to SHA-256 check
      const localCheck = await verifyPromoCodeLocally(normalized);
      if (localCheck.valid && localCheck.code) {
        setAppliedPromoCode(localCheck.code);
        setPromoInput(localCheck.code);
        setPromoStatus({
          type: 'success',
          message: 'Zľavový kód bol uplatnený.',
        });
        return;
      }

      setAppliedPromoCode(null);
      setPromoStatus({
        type: 'error',
        message: localCheck.unavailable
          ? 'Overenie zľavového kódu na serveri momentálne nie je dostupné.'
          : 'Zadaný zľavový kód nie je platný.',
      });
    } catch {
      const localCheck = await verifyPromoCodeLocally(normalized);
      if (localCheck.valid && localCheck.code) {
        setAppliedPromoCode(localCheck.code);
        setPromoInput(localCheck.code);
        setPromoStatus({
          type: 'success',
          message: 'Zľavový kód bol uplatnený.',
        });
        return;
      }
      setAppliedPromoCode(null);
      setPromoStatus({
        type: 'error',
        message: localCheck.unavailable
          ? 'Nepodarilo sa overiť zľavový kód. Skúste to prosím znova.'
          : 'Zadaný zľavový kód nie je platný.',
      });
    } finally {
      setCheckingPromo(false);
    }
  }

  function handleRemovePromo() {
    setAppliedPromoCode(null);
    setPromoInput('');
    setPromoStatus(null);
    setErrors((prev) => {
      if (!prev.promoCode) return prev;
      const next = { ...prev };
      delete next.promoCode;
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const effectivePromo = appliedPromoCode || (promoInput.trim() ? normalizePromoCode(promoInput) : undefined);
    const payload: BookingInput = { ...form, promoCode: effectivePromo };

    const validation = validateBookingInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      setSubmitError(
        'Rezerváciu nie je možné odoslať. Skontrolujte a doplňte prosím všetky povinné polia označené nižšie.'
      );
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.sanitized),
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : null;

      if (!data) {
        setSubmitError(
          `Rezervačný server momentálne nie je na tejto adrese dostupný. Obnovte prosím stránku alebo nás kontaktujte telefonicky na ${STUDIO_PHONE_DISPLAY}.`
        );
        return;
      }

      if (!response.ok || !data.success) {
        if (data.errors && typeof data.errors === 'object') {
          setErrors(data.errors as BookingFieldErrors);
          if ((data.errors as BookingFieldErrors).promoCode) {
            setAppliedPromoCode(null);
            setPromoStatus({
              type: 'error',
              message: (data.errors as BookingFieldErrors).promoCode as string,
            });
          }
        }
        setSubmitError(
          data.message ||
            'Nepodarilo sa odoslať rezerváciu. Skontrolujte údaje a skúste to prosím znova.'
        );
        return;
      }

      setConfirmation({
        reservationId: data.reservationId,
        deliveryMode: data.deliveryMode === 'sent' ? 'sent' : 'not_configured',
        summary: {
          ...data.summary,
          originalPriceEur: data.summary?.originalPriceEur ?? getServicePrice(form.serviceId),
          discountEur: data.summary?.discountEur ?? 0,
          finalPriceEur: data.summary?.finalPriceEur ?? getServicePrice(form.serviceId),
          appliedPromoCode: data.summary?.appliedPromoCode ?? null,
        },
      });
    } catch {
      setSubmitError(
        `Nastala chyba pri spojení so serverom. Skúste to prosím znova alebo zavolajte na ${STUDIO_PHONE_DISPLAY}.`
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setConfirmation(null);
    setForm({
      ...EMPTY_FORM,
      serviceId: selectedServiceId || EMPTY_FORM.serviceId,
    });
    setErrors({});
    setSubmitError(null);
    setPromoInput('');
    setAppliedPromoCode(null);
    setPromoStatus(null);
  }

  const basePriceEur = getServicePrice(form.serviceId);
  const discountEur = appliedPromoCode ? basePriceEur : 0;
  const finalPriceEur = basePriceEur - discountEur;
  const selectedServiceTitle = getServiceTitle(form.serviceId);

  const errorMessages = Object.values(errors).filter(Boolean) as string[];

  return (
    <section id="rezervacia" className="scroll-mt-16 border-b border-[#26262C] bg-[#0A0A0B] py-16 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12 lg:items-start">
          {/* Left editorial intro */}
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <p className="text-sm font-medium text-[#D49A3A]">Online rezervácia</p>
            <h2
              className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#F4F3EF] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              Rezervujte si svoj termín
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#B8B8C0]">
              Vyplňte svoje kontaktné údaje a v kalendári si zvoľte vyhovujúci dátum.
              Po odoslaní vašu objednávku spracujeme a na zadaný e-mail vám odošleme potvrdenie.
            </p>

            <div className="mt-8 space-y-4 border-t border-[#26262C] pt-6 text-sm text-[#A7A7B0]">
              <div>
                <div className="font-medium text-[#F4F3EF]">Ako rezervácia prebieha</div>
                <ol className="mt-2 space-y-1.5 leading-relaxed">
                  <li><span className="text-[#D49A3A] font-medium">1.</span> Zvolíte službu a dátum v kalendári.</li>
                  <li><span className="text-[#D49A3A] font-medium">2.</span> Odošlete formulár so svojimi údajmi.</li>
                  <li><span className="text-[#D49A3A] font-medium">3.</span> Potvrdenie objednávky príde na váš e-mail.</li>
                </ol>
              </div>
              <div className="border-t border-[#26262C] pt-4">
                <div className="text-xs text-[#91919B]">Potrebujete poradiť telefonicky?</div>
                <a
                  href={STUDIO_PHONE_HREF}
                  className="mt-1 inline-flex min-h-[44px] items-center font-mono text-base font-medium text-[#F4F3EF] underline decoration-[#D49A3A]/45 underline-offset-4 tabular-nums transition-colors hover:text-[#D49A3A] touch-manipulation"
                >
                  {STUDIO_PHONE_DISPLAY}
                </a>
              </div>
            </div>
          </div>

          {/* Right booking form or confirmation */}
          <div className="lg:col-span-8">
            <div className="rounded-lg border border-[#26262C] bg-[#121215] p-5 sm:p-8 lg:p-10">
              {confirmation ? (
                <div role="status" aria-live="polite" className="space-y-6">
                  {confirmation.deliveryMode === 'sent' ? (
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#D49A3A]" />
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-[#F4F3EF]">
                          Rezervácia bola úspešne odoslaná
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#C4C4CC]">
                          Potvrdenie objednávky sme automaticky odoslali na váš e-mail {confirmation.summary.email}.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-[#F4F3EF]">
                          E-mail sa zatiaľ neodoslal
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[#C4C4CC]">
                          Rezervácia je zaznamenaná pod číslom {confirmation.reservationId}, ale na serveri zatiaľ nie je nastavená e-mailová služba na automatické odosielanie správ. Pre potvrdenie termínu nás prosím kontaktujte na {STUDIO_PHONE_DISPLAY}.
                        </p>
                      </div>
                    </div>
                  )}

                  <dl className="divide-y divide-[#26262C] rounded-lg border border-[#26262C] bg-[#0E0E11] px-5 text-sm">
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">Číslo rezervácie</dt>
                      <dd className="font-mono font-medium text-[#D49A3A] tabular-nums">
                        {confirmation.reservationId}
                      </dd>
                    </div>
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">Termín</dt>
                      <dd className="font-medium text-[#F4F3EF]">
                        {confirmation.summary.formattedDate}
                      </dd>
                    </div>
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">Služba</dt>
                      <dd className="text-[#F4F3EF]">{confirmation.summary.serviceTitle}</dd>
                    </div>
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">Pôvodná cena</dt>
                      <dd className={`font-mono tabular-nums ${confirmation.summary.appliedPromoCode ? 'text-[#7D7D87] line-through' : 'text-[#F4F3EF]'}`}>
                        {formatEur(confirmation.summary.originalPriceEur)}
                      </dd>
                    </div>
                    {confirmation.summary.appliedPromoCode && (
                      <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                        <dt className="text-[#A7A7B0]">Zľavový kód</dt>
                        <dd className="font-mono text-[#D49A3A] tabular-nums">
                          {confirmation.summary.appliedPromoCode} (-{formatEur(confirmation.summary.discountEur)})
                        </dd>
                      </div>
                    )}
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="font-medium text-[#F4F3EF]">K úhrade</dt>
                      <dd className="font-mono font-semibold text-[#D49A3A] tabular-nums">
                        {confirmation.summary.finalPriceEur === 0
                          ? `${formatEur(0)} (zadarmo)`
                          : formatEur(confirmation.summary.finalPriceEur)}
                      </dd>
                    </div>
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">Meno a priezvisko</dt>
                      <dd className="text-[#F4F3EF]">{confirmation.summary.fullName}</dd>
                    </div>
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">Telefón</dt>
                      <dd className="font-mono tabular-nums text-[#F4F3EF]">
                        {confirmation.summary.phone}
                      </dd>
                    </div>
                    <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                      <dt className="text-[#A7A7B0]">E-mail zákazníka</dt>
                      <dd className="text-[#F4F3EF]">{confirmation.summary.email}</dd>
                    </div>
                    {confirmation.summary.vehicle && (
                      <div className="flex flex-col justify-between gap-1 py-3.5 sm:flex-row">
                        <dt className="text-[#A7A7B0]">Vozidlo</dt>
                        <dd className="text-[#F4F3EF]">{confirmation.summary.vehicle}</dd>
                      </div>
                    )}
                  </dl>

                  <div className="flex flex-wrap items-center gap-4 pt-2">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#3A3A44] px-5 text-sm font-medium text-[#F4F3EF] transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] cursor-pointer touch-manipulation"
                    >
                      Vytvoriť ďalšiu rezerváciu
                    </button>
                  </div>
                </div>
              ) : (
                <form noValidate onSubmit={handleSubmit} className="space-y-6">
                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-md border border-red-500/50 bg-red-950/35 p-4 text-sm text-red-200"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                        <div className="space-y-1.5">
                          <p className="font-medium text-red-100">{submitError}</p>
                          {errorMessages.length > 0 && (
                            <ul className="list-disc pl-4 text-xs text-red-200/90 space-y-0.5">
                              {errorMessages.map((msg) => (
                                <li key={msg}>{msg}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="booking-firstName"
                        className="block text-sm font-medium text-[#F4F3EF] mb-2"
                      >
                        Meno <span className="text-[#D49A3A]">*</span>
                      </label>
                      <input
                        id="booking-firstName"
                        name="firstName"
                        type="text"
                        autoComplete="given-name"
                        placeholder="Napr. Peter"
                        value={form.firstName}
                        onChange={(e) => updateField('firstName', e.target.value)}
                        aria-invalid={Boolean(errors.firstName)}
                        aria-describedby={errors.firstName ? 'error-firstName' : undefined}
                        className={`h-11 w-full rounded-md border bg-[#0E0E11] px-3.5 text-base sm:text-sm text-[#F4F3EF] placeholder:text-[#6B6B74] transition-colors focus:border-[#D49A3A] focus:outline-none ${
                          errors.firstName ? 'border-red-500/80' : 'border-[#26262C]'
                        }`}
                      />
                      {errors.firstName && (
                        <p id="error-firstName" className="mt-1.5 text-xs font-medium text-red-400">
                          {errors.firstName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="booking-lastName"
                        className="block text-sm font-medium text-[#F4F3EF] mb-2"
                      >
                        Priezvisko <span className="text-[#D49A3A]">*</span>
                      </label>
                      <input
                        id="booking-lastName"
                        name="lastName"
                        type="text"
                        autoComplete="family-name"
                        placeholder="Napr. Kováč"
                        value={form.lastName}
                        onChange={(e) => updateField('lastName', e.target.value)}
                        aria-invalid={Boolean(errors.lastName)}
                        aria-describedby={errors.lastName ? 'error-lastName' : undefined}
                        className={`h-11 w-full rounded-md border bg-[#0E0E11] px-3.5 text-base sm:text-sm text-[#F4F3EF] placeholder:text-[#6B6B74] transition-colors focus:border-[#D49A3A] focus:outline-none ${
                          errors.lastName ? 'border-red-500/80' : 'border-[#26262C]'
                        }`}
                      />
                      {errors.lastName && (
                        <p id="error-lastName" className="mt-1.5 text-xs font-medium text-red-400">
                          {errors.lastName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="booking-phone"
                        className="block text-sm font-medium text-[#F4F3EF] mb-2"
                      >
                        Telefón <span className="text-[#D49A3A]">*</span>
                      </label>
                      <input
                        id="booking-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="Napr. 0905 123 456"
                        value={form.phone}
                        onChange={(e) => updateField('phone', e.target.value)}
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? 'error-phone' : undefined}
                        className={`h-11 w-full rounded-md border bg-[#0E0E11] px-3.5 text-base sm:text-sm text-[#F4F3EF] placeholder:text-[#6B6B74] tabular-nums transition-colors focus:border-[#D49A3A] focus:outline-none ${
                          errors.phone ? 'border-red-500/80' : 'border-[#26262C]'
                        }`}
                      />
                      {errors.phone && (
                        <p id="error-phone" className="mt-1.5 text-xs font-medium text-red-400">
                          {errors.phone}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="booking-email"
                        className="block text-sm font-medium text-[#F4F3EF] mb-2"
                      >
                        E-mail <span className="text-[#D49A3A]">*</span>
                      </label>
                      <input
                        id="booking-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        placeholder="vas@email.sk"
                        value={form.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? 'error-email' : undefined}
                        className={`h-11 w-full rounded-md border bg-[#0E0E11] px-3.5 text-base sm:text-sm text-[#F4F3EF] placeholder:text-[#6B6B74] transition-colors focus:border-[#D49A3A] focus:outline-none ${
                          errors.email ? 'border-red-500/80' : 'border-[#26262C]'
                        }`}
                      />
                      {errors.email && (
                        <p id="error-email" className="mt-1.5 text-xs font-medium text-red-400">
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="booking-service"
                        className="block text-sm font-medium text-[#F4F3EF] mb-2"
                      >
                        Požadovaná služba <span className="text-[#D49A3A]">*</span>
                      </label>
                      <select
                        id="booking-service"
                        name="serviceId"
                        value={form.serviceId}
                        onChange={(e) => {
                          updateField('serviceId', e.target.value);
                          onChangeServiceId(e.target.value);
                        }}
                        aria-invalid={Boolean(errors.serviceId)}
                        aria-describedby={errors.serviceId ? 'error-serviceId' : undefined}
                        className={`h-11 w-full rounded-md border bg-[#0E0E11] px-3.5 text-base sm:text-sm text-[#F4F3EF] transition-colors focus:border-[#D49A3A] focus:outline-none ${
                          errors.serviceId ? 'border-red-500/80' : 'border-[#26262C]'
                        }`}
                      >
                        {DETAILING_SERVICES.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.title} — {formatEur(service.priceEur)}
                          </option>
                        ))}
                        <option value="complete-interior">
                          Kompletný vnútorný detailing — {formatEur(getServicePrice('complete-interior'))}
                        </option>
                      </select>
                      {errors.serviceId && (
                        <p id="error-serviceId" className="mt-1.5 text-xs font-medium text-red-400">
                          {errors.serviceId}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="booking-vehicle"
                        className="block text-sm font-medium text-[#F4F3EF] mb-2"
                      >
                        Značka a model vozidla <span className="text-[#91919B] font-normal">(nepovinné)</span>
                      </label>
                      <input
                        id="booking-vehicle"
                        name="vehicle"
                        type="text"
                        placeholder="Napr. Audi A6, čierna metalíza"
                        value={form.vehicle ?? ''}
                        onChange={(e) => updateField('vehicle', e.target.value)}
                        className="h-11 w-full rounded-md border border-[#26262C] bg-[#0E0E11] px-3.5 text-base sm:text-sm text-[#F4F3EF] placeholder:text-[#6B6B74] transition-colors focus:border-[#D49A3A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="border-t border-[#26262C] pt-6">
                    <BookingCalendar
                      selectedDate={form.date}
                      onSelectDate={(isoDate) => updateField('date', isoDate)}
                      dateError={errors.date}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="booking-note"
                      className="block text-sm font-medium text-[#F4F3EF] mb-2"
                    >
                      Poznámka <span className="text-[#91919B] font-normal">(nepovinné)</span>
                    </label>
                    <textarea
                      id="booking-note"
                      name="note"
                      rows={3}
                      placeholder="Špecifické požiadavky k čisteniu interiéru alebo typ znečistenia…"
                      value={form.note ?? ''}
                      onChange={(e) => updateField('note', e.target.value)}
                      className="w-full rounded-md border border-[#26262C] bg-[#0E0E11] px-3.5 py-3 text-base sm:text-sm text-[#F4F3EF] placeholder:text-[#6B6B74] transition-colors focus:border-[#D49A3A] focus:outline-none resize-y"
                    />
                  </div>

                  {/* Košík / súhrn objednávky a zľavový kód */}
                  <div className="rounded-lg border border-[#26262C] bg-[#0E0E11] p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display text-base font-semibold text-[#F4F3EF]">
                        Košík a zľavový kód
                      </h3>
                      <Tag className="h-4 w-4 shrink-0 text-[#D49A3A]" aria-hidden="true" />
                    </div>

                    <div className="space-y-2 border-t border-[#1F1F25] pt-3 text-sm">
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-[#C4C4CC]">{selectedServiceTitle}</span>
                        <span
                          className={`font-mono tabular-nums whitespace-nowrap ${
                            appliedPromoCode ? 'text-[#6D6D76] line-through' : 'text-[#F4F3EF]'
                          }`}
                        >
                          {formatEur(basePriceEur)}
                        </span>
                      </div>

                      {appliedPromoCode && (
                        <div className="flex items-baseline justify-between gap-4 text-[#D49A3A]">
                          <span className="font-mono text-xs sm:text-sm">
                            Zľava ({appliedPromoCode})
                          </span>
                          <span className="font-mono tabular-nums whitespace-nowrap">
                            -{formatEur(discountEur)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-baseline justify-between gap-4 border-t border-[#1F1F25] pt-2.5">
                        <span className="font-medium text-[#F4F3EF]">Spolu k úhrade</span>
                        <span
                          data-testid="cart-total-price"
                          className="font-mono text-lg font-semibold text-[#D49A3A] tabular-nums whitespace-nowrap"
                        >
                          {finalPriceEur === 0 ? `${formatEur(0)} (zadarmo)` : formatEur(finalPriceEur)}
                        </span>
                      </div>
                    </div>

                    <div className="border-t border-[#1F1F25] pt-3.5">
                      <label
                        htmlFor="booking-promoCode"
                        className="block text-xs font-medium text-[#A7A7B0] mb-2"
                      >
                        Máte zľavový kód?
                      </label>
                      <div className="flex flex-col gap-2.5 sm:flex-row">
                        <input
                          id="booking-promoCode"
                          name="promoCode"
                          type="text"
                          autoCapitalize="characters"
                          autoCorrect="off"
                          spellCheck={false}
                          placeholder="Napr. AL-XXXX-XXXX"
                          value={promoInput}
                          disabled={Boolean(appliedPromoCode) || checkingPromo}
                          onChange={(e) => {
                            setPromoInput(e.target.value);
                            if (promoStatus) setPromoStatus(null);
                            if (errors.promoCode) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.promoCode;
                                return next;
                              });
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (!appliedPromoCode) void handleApplyPromo();
                            }
                          }}
                          className={`h-11 flex-1 rounded-md border bg-[#121215] px-3.5 font-mono text-base sm:text-sm uppercase text-[#F4F3EF] placeholder:normal-case placeholder:font-sans placeholder:text-[#6B6B74] transition-colors focus:border-[#D49A3A] focus:outline-none disabled:opacity-70 ${
                            promoStatus?.type === 'error' || errors.promoCode
                              ? 'border-red-500/80'
                              : appliedPromoCode
                              ? 'border-[#D49A3A]/70'
                              : 'border-[#26262C]'
                          }`}
                        />

                        {appliedPromoCode ? (
                          <button
                            type="button"
                            onClick={handleRemovePromo}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[#3A3A44] bg-transparent px-4 text-sm font-medium text-[#E4E4E7] whitespace-nowrap transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] cursor-pointer touch-manipulation"
                          >
                            <X className="h-4 w-4" />
                            <span>Odstrániť</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={checkingPromo}
                            onClick={() => void handleApplyPromo()}
                            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-[#D49A3A]/70 bg-transparent px-5 text-sm font-medium text-[#D49A3A] whitespace-nowrap transition-colors hover:bg-[#D49A3A] hover:text-[#0A0A0B] active:scale-[0.98] disabled:opacity-60 cursor-pointer disabled:cursor-wait touch-manipulation"
                          >
                            {checkingPromo && <Loader2 className="h-4 w-4 animate-spin" />}
                            <span>{checkingPromo ? 'Overujem…' : 'Uplatniť'}</span>
                          </button>
                        )}
                      </div>

                      {promoStatus && (
                        <p
                          role={promoStatus.type === 'error' ? 'alert' : 'status'}
                          className={`mt-2 text-xs font-medium ${
                            promoStatus.type === 'success' ? 'text-[#D49A3A]' : 'text-red-400'
                          }`}
                        >
                          {promoStatus.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-[#26262C] pt-6 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-[#91919B]">
                      Polia označené <span className="text-[#D49A3A]">*</span> sú povinné.
                    </p>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#D49A3A] px-7 text-sm font-semibold text-[#0A0A0B] whitespace-nowrap transition-all duration-150 hover:bg-[#E1AB50] active:scale-[0.98] disabled:opacity-65 sm:w-auto cursor-pointer disabled:cursor-wait touch-manipulation"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {submitting ? 'Odosielam rezerváciu…' : 'Odoslať rezerváciu'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
