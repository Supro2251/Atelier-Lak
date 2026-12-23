import { DETAILING_SERVICES } from '../data/services';
import { formatEur } from '../utils/bookingValidation';
import { ResilientImage } from './ResilientImage';

interface ServicesSectionProps {
  onSelectService: (serviceId: string) => void;
}

export function ServicesSection({ onSelectService }: ServicesSectionProps) {
  return (
    <section id="sluzby" className="scroll-mt-16 border-b border-[#26262C] bg-[#0E0E11] py-16 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-[#D49A3A]">Vnútorný detailing</p>
            <h2
              className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#F4F3EF] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              Čo zahŕňa starostlivosť o interiér
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-[#A7A7B0]">
            Venujeme sa výhradne čisteniu, oživeniu a ochrane vnútorného priestoru vozidla podľa typu materiálov a miery znečistenia.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:mt-14 md:grid-cols-2 lg:grid-cols-3">
          {DETAILING_SERVICES.map((service, index) => {
            const isTabletSpan = index === DETAILING_SERVICES.length - 1;
            return (
            <article
              key={service.id}
              className={`group flex flex-col overflow-hidden rounded-lg border border-[#26262C] bg-[#121215] transition-colors duration-200 hover:border-[#3A3A44] ${
                isTabletSpan ? 'md:col-span-2 md:grid md:grid-cols-2 lg:col-span-1 lg:flex lg:flex-col' : ''
              }`}
            >
              <div
                className={`aspect-[4/3] w-full overflow-hidden bg-[#18181C] ${
                  isTabletSpan ? 'md:aspect-auto md:h-full lg:aspect-[4/3] lg:h-auto' : ''
                }`}
              >
                <ResilientImage
                  src={service.image}
                  alt={service.imageAlt}
                  className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                  containerClassName="h-full w-full"
                />
              </div>

              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3 tabular-nums">
                  <span className="text-xs font-medium text-[#D49A3A]">{service.number}</span>
                  <span className="font-mono text-base font-semibold text-[#F4F3EF]">
                    {formatEur(service.priceEur)}
                  </span>
                </div>

                <h3 className="mt-3 font-display text-xl font-semibold tracking-tight text-[#F4F3EF]">
                  {service.title}
                </h3>

                <p className="mt-3 text-sm leading-relaxed text-[#B8B8C0]">
                  {service.description}
                </p>

                <ul className="mt-5 space-y-2 border-t border-[#26262C] pt-4 text-sm text-[#D4D4D8]">
                  {service.includes.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#D49A3A]"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-6">
                  <button
                    type="button"
                    onClick={() => onSelectService(service.id)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#3A3A44] bg-transparent px-4 text-sm font-medium text-[#F4F3EF] whitespace-nowrap transition-all duration-150 hover:border-[#D49A3A] hover:text-[#D49A3A] active:bg-[#1C1C22] sm:w-auto cursor-pointer touch-manipulation"
                  >
                    Vybrať službu
                  </button>
                </div>
              </div>
            </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
