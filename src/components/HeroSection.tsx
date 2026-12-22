import { HERO_IMAGE } from '../data/services';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  onNavigateBooking: () => void;
}

export function HeroSection({ onNavigateBooking }: HeroSectionProps) {
  return (
    <section
      id="uvod"
      className="relative overflow-hidden border-b border-[#26262C] bg-[#0A0A0B]"
    >
      <div className="relative flex min-h-[min(100svh,680px)] items-end">
        <div className="absolute inset-0">
          <ResilientImage
            src={HERO_IMAGE.src}
            alt={HERO_IMAGE.alt}
            loading="eager"
            className="h-full w-full object-cover object-[center_58%]"
            containerClassName="h-full w-full"
          />
          {/* Measured scrim ensuring crisp text contrast while keeping the interior visible */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/35 to-[#0A0A0B]/15" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0B]/88 via-[#0A0A0B]/42 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-12 pt-20 sm:px-6 sm:pb-16 sm:pt-28 lg:px-8 lg:pb-24">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#D49A3A] tracking-wide">
              Vnútorný autodetailing
            </p>
            <h1
              className="mt-4 font-display font-semibold tracking-tight text-[#F4F3EF] leading-[1.06]"
              style={{ fontSize: 'clamp(2rem, 4.6vw, 4rem)', textWrap: 'balance' }}
            >
              Čistý a svieži interiér vášho vozidla do detailu.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#E4E4E7] sm:text-lg">
              Hĺbkové tepovanie textílií, šetrné čistenie a impregnácia kože, detailná úprava plastov
              a dezinfekcia kabíny. Vyberte si termín priamo v kalendári nižšie.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={onNavigateBooking}
                className="inline-flex min-h-[48px] items-center justify-center rounded-md bg-[#D49A3A] px-6 text-sm font-semibold text-[#0A0A0B] whitespace-nowrap transition-all duration-150 hover:bg-[#E1AB50] active:scale-[0.98] cursor-pointer touch-manipulation"
              >
                Rezervovať termín
              </button>
              <a
                href="#sluzby"
                className="inline-flex min-h-[44px] items-center text-sm font-medium text-[#F4F3EF] underline decoration-[#D49A3A]/70 underline-offset-8 whitespace-nowrap transition-colors duration-150 hover:text-[#D49A3A] active:text-[#E1AB50] touch-manipulation"
              >
                Pozrieť služby
              </a>
            </div>
          </div>

          <div className="mt-12 border-t border-[#F4F3EF]/15 pt-5 grid grid-cols-1 gap-2 text-sm text-[#C8C8D0] sm:mt-14 sm:grid-cols-2 sm:gap-x-4 md:flex md:flex-wrap md:items-center md:gap-x-4">
            <span>Tepovanie a parné čistenie</span>
            <span aria-hidden="true" className="hidden text-[#D49A3A] md:inline">·</span>
            <span>Čistenie kože a alcantary</span>
            <span aria-hidden="true" className="hidden text-[#D49A3A] md:inline">·</span>
            <span>Dezinfekcia kabíny</span>
            <span aria-hidden="true" className="hidden text-[#D49A3A] md:inline">·</span>
            <span>Pondelok – Sobota na objednávku</span>
          </div>
        </div>
      </div>
    </section>
  );
}
