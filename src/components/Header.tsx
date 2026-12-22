import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';

interface HeaderProps {
  onNavigateBooking: () => void;
}

const NAV_LINKS = [
  { href: '#sluzby', label: 'Služby' },
  { href: '#rezervacia', label: 'Rezervácia' },
  { href: '#kontakt', label: 'Kontakt' },
];

export function Header({ onNavigateBooking }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    function handleResize() {
      if (window.innerWidth >= 768) setMenuOpen(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-[#26262C]/90 bg-[#0A0A0B]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#uvod"
          className="inline-flex min-h-[44px] items-center font-display text-lg font-semibold tracking-tight text-[#F4F3EF] whitespace-nowrap shrink-0 touch-manipulation"
        >
          Atelier Lak
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Hlavná navigácia"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A7A7B0]"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="inline-flex min-h-[44px] items-center whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-[#F4F3EF] active:text-[#D49A3A] touch-manipulation"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action + mobile menu trigger */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onNavigateBooking}
            className="hidden sm:inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#D49A3A] px-4 text-sm font-semibold text-[#0A0A0B] whitespace-nowrap shrink-0 transition-all duration-150 hover:bg-[#E1AB50] active:scale-[0.98] cursor-pointer touch-manipulation"
          >
            Rezervovať termín
          </button>

          <button
            type="button"
            aria-label={menuOpen ? 'Zavrieť menu' : 'Otvoriť menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-[#26262C] text-[#F4F3EF] transition-colors active:bg-[#1C1C22] md:hidden cursor-pointer touch-manipulation"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <nav
          id="mobile-nav"
          aria-label="Mobilná navigácia"
          className="border-t border-[#26262C] bg-[#0F0F12] px-4 py-4 sm:px-6 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center rounded-md px-2 text-base font-medium text-[#E4E4E7] transition-colors hover:text-[#D49A3A] active:bg-[#1C1C22] touch-manipulation"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onNavigateBooking();
              }}
              className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center rounded-md bg-[#D49A3A] px-4 text-base font-semibold text-[#0A0A0B] transition-all hover:bg-[#E1AB50] active:scale-[0.98] cursor-pointer touch-manipulation"
            >
              Rezervovať termín
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
