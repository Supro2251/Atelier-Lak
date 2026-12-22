import { STUDIO_ADDRESS, STUDIO_PHONE_DISPLAY, STUDIO_PHONE_HREF } from '../data/services';

export function Footer() {
  return (
    <footer className="border-t border-[#26262C] bg-[#0A0A0B] pt-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-1">
          <a
            href="#uvod"
            className="inline-flex min-h-[36px] items-center font-display text-base font-semibold tracking-tight text-[#F4F3EF] touch-manipulation"
          >
            Atelier Lak
          </a>
          <span className="text-xs text-[#91919B]">
            {STUDIO_ADDRESS} · © 2026 Atelier Lak. Všetky práva vyhradené.
          </span>
        </div>

        <nav
          aria-label="Pätička navigácia"
          className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-[#A7A7B0]"
        >
          <a
            href="#sluzby"
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#F4F3EF] active:text-[#D49A3A] touch-manipulation"
          >
            Služby
          </a>
          <a
            href="#rezervacia"
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#F4F3EF] active:text-[#D49A3A] touch-manipulation"
          >
            Rezervácia
          </a>
          <a
            href="#kontakt"
            className="inline-flex min-h-[44px] items-center transition-colors hover:text-[#F4F3EF] active:text-[#D49A3A] touch-manipulation"
          >
            Kontakt
          </a>
          <a
            href={STUDIO_PHONE_HREF}
            className="inline-flex min-h-[44px] items-center font-mono text-[#F4F3EF] underline decoration-[#D49A3A]/45 underline-offset-4 tabular-nums transition-colors hover:text-[#D49A3A] active:text-[#E1AB50] touch-manipulation"
          >
            {STUDIO_PHONE_DISPLAY}
          </a>
        </nav>
      </div>
    </footer>
  );
}
