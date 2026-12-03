import { useCallback, useEffect, useState } from 'react';
import { MAX_UNITS, getCycle } from '@/lib/cycle';
import { clamp } from '@/lib/format';
import { Checkout, TermsDialog } from '@/components/Checkout';
import { FinalCta, Footer } from '@/components/Closing';
import { DashboardPreview } from '@/components/DashboardPreview';
import { Faq } from '@/components/Faq';
import { Hero } from '@/components/Hero';
import { HowItWorks } from '@/components/HowItWorks';
import { MobileBar, Nav } from '@/components/Nav';
import { Shield } from '@/components/Shield';
import { Simulator } from '@/components/Simulator';

const STORAGE_KEY = 'byp:equipos';

/** Cantidad inicial: ?equipos=3 en la URL (útil para campañas) o la última elegida en este navegador. */
function initialUnits() {
  try {
    const candidates = [new URLSearchParams(window.location.search).get('equipos'), localStorage.getItem(STORAGE_KEY)];
    for (const raw of candidates) {
      const n = Number(raw);
      if (raw && Number.isFinite(n) && n >= 1) return clamp(Math.round(n), 1, MAX_UNITS);
    }
  } catch {
    /* sin acceso a almacenamiento: se usa el valor por defecto */
  }
  return 1;
}

export default function App() {
  const [cycle, setCycle] = useState(() => getCycle());
  const [units, setUnitsRaw] = useState(initialUnits);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const setUnits = useCallback((n: number) => setUnitsRaw(clamp(Math.round(n), 1, MAX_UNITS)), []);
  const openCheckout = useCallback(() => setCheckoutOpen(true), []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(units));
    } catch {
      /* sin almacenamiento disponible */
    }
  }, [units]);

  // Si la página queda abierta durante el cambio de mes, todas las fechas pasan al nuevo ciclo.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (Date.now() >= cycle.closeAt) setCycle(getCycle());
    }, 30_000);
    return () => window.clearInterval(id);
  }, [cycle.closeAt]);

  return (
    <>
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <Nav onReserve={openCheckout} />

      <main id="contenido">
        <Hero units={units} setUnits={setUnits} onReserve={openCheckout} cycle={cycle} />
        <HowItWorks cycle={cycle} />
        <Simulator units={units} setUnits={setUnits} onReserve={openCheckout} />
        <Shield cycle={cycle} />
        <DashboardPreview cycle={cycle} />
        <Faq cycle={cycle} />
      </main>

      <div id="cierre">
        <FinalCta cycle={cycle} onReserve={openCheckout} />
        <Footer onTerms={() => setTermsOpen(true)} />
      </div>

      <MobileBar units={units} cycle={cycle} onReserve={openCheckout} />
      <Checkout
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        units={units}
        setUnits={setUnits}
        cycle={cycle}
      />
      <TermsDialog open={termsOpen} onClose={() => setTermsOpen(false)} />
    </>
  );
}
