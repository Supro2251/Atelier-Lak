import { useCallback, useState } from 'react';
import { BookingSection } from './components/BookingSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ServicesSection } from './components/ServicesSection';

export default function App() {
  const [selectedServiceId, setSelectedServiceId] = useState<string>('complete-interior');

  const scrollToBooking = useCallback(() => {
    const el = document.getElementById('rezervacia');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleSelectService = useCallback(
    (serviceId: string) => {
      setSelectedServiceId(serviceId);
      scrollToBooking();
    },
    [scrollToBooking]
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[#0A0A0B] text-[#F4F3EF]">
      <Header onNavigateBooking={scrollToBooking} />
      <main>
        <HeroSection onNavigateBooking={scrollToBooking} />
        <ServicesSection onSelectService={handleSelectService} />
        <BookingSection
          selectedServiceId={selectedServiceId}
          onChangeServiceId={setSelectedServiceId}
        />
        <ContactSection />
      </main>
      <Footer />
    </div>
  );
}
