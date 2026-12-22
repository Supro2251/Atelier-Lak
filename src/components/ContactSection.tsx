import { useState } from 'react';
import { Check, Copy, Mail, MapPin, Phone } from 'lucide-react';
import { STUDIO_ADDRESS, STUDIO_PHONE_DISPLAY, STUDIO_PHONE_HREF } from '../data/services';

const CONTACT_EMAIL = 'atelier.lak.detailing@gmail.com';
const CONTACT_EMAIL_HREF = `mailto:${CONTACT_EMAIL}`;

export function ContactSection() {
  const [copiedKey, setCopiedKey] = useState<'phone' | 'email' | 'address' | null>(null);

  async function handleCopy(key: 'phone' | 'email' | 'address', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  return (
    <section id="kontakt" className="scroll-mt-16 bg-[#0E0E11] py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-[#D49A3A]">Kontakt</p>
            <h2
              className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#F4F3EF] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              Sme k dispozícii na dohodnutie detailov
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#B8B8C0]">
              Každé vozidlo prijímame individuálne po predchádzajúcej rezervácii.
              V prípade otázok k rozsahu prác alebo termínu nám zavolajte alebo napíšte.
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="divide-y divide-[#26262C] rounded-lg border border-[#26262C] bg-[#121215]">
              {/* Telefón - priamy odkaz na volanie */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#A7A7B0]">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#D49A3A]" />
                    <span>Telefón</span>
                  </div>
                  <a
                    href={STUDIO_PHONE_HREF}
                    aria-label={`Zavolať na číslo ${STUDIO_PHONE_DISPLAY}`}
                    className="mt-1 inline-flex min-h-[44px] items-center font-mono text-xl font-medium text-[#F4F3EF] underline decoration-[#D49A3A]/45 underline-offset-4 tabular-nums transition-colors hover:text-[#D49A3A] hover:decoration-[#D49A3A] active:text-[#E1AB50] touch-manipulation"
                  >
                    {STUDIO_PHONE_DISPLAY}
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy('phone', STUDIO_PHONE_DISPLAY)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-md border border-[#26262C] px-4 text-xs font-medium text-[#D4D4D8] whitespace-nowrap transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] sm:self-center cursor-pointer touch-manipulation"
                >
                  {copiedKey === 'phone' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#D49A3A]" />
                      <span>Skopírované</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Kopírovať</span>
                    </>
                  )}
                </button>
              </div>

              {/* E-mail - priamy odkaz mailto: otvorí e-mailovú aplikáciu s predvyplneným príjemcom */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#A7A7B0]">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#D49A3A]" />
                    <span>E-mail</span>
                  </div>
                  <a
                    href={CONTACT_EMAIL_HREF}
                    aria-label={`Napísať e-mail na ${CONTACT_EMAIL}`}
                    className="mt-1 inline-flex min-h-[44px] items-center break-all font-mono text-[15px] font-medium text-[#F4F3EF] underline decoration-[#D49A3A]/45 underline-offset-4 transition-colors hover:text-[#D49A3A] hover:decoration-[#D49A3A] active:text-[#E1AB50] sm:break-normal sm:text-lg touch-manipulation"
                  >
                    {CONTACT_EMAIL}
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy('email', CONTACT_EMAIL)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-md border border-[#26262C] px-4 text-xs font-medium text-[#D4D4D8] whitespace-nowrap transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] sm:self-center cursor-pointer touch-manipulation"
                >
                  {copiedKey === 'email' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#D49A3A]" />
                      <span>Skopírované</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Kopírovať</span>
                    </>
                  )}
                </button>
              </div>

              {/* Kde nás nájdete */}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#A7A7B0]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D49A3A]" />
                    <span>Kde nás nájdete</span>
                  </div>
                  <p className="mt-1.5 text-lg font-medium text-[#F4F3EF]">
                    {STUDIO_ADDRESS}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy('address', STUDIO_ADDRESS)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 self-start rounded-md border border-[#26262C] px-4 text-xs font-medium text-[#D4D4D8] whitespace-nowrap transition-colors hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] sm:self-center cursor-pointer touch-manipulation"
                >
                  {copiedKey === 'address' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#D49A3A]" />
                      <span>Skopírované</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Kopírovať</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6 text-sm">
                <div>
                  <div className="text-xs text-[#A7A7B0]">Prevádzkové dni</div>
                  <div className="mt-1.5 font-medium text-[#F4F3EF]">
                    Pondelok – Sobota: na objednávku
                  </div>
                  <div className="mt-0.5 text-[#91919B]">Nedeľa: zatvorené</div>
                </div>
                <div>
                  <div className="text-xs text-[#A7A7B0]">Príjem vozidiel</div>
                  <div className="mt-1.5 font-medium text-[#F4F3EF]">
                    Podľa rezervovaného termínu
                  </div>
                  <div className="mt-0.5 text-[#91919B]">
                    Osobná obhliadka interiéru pri prevzatí
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
