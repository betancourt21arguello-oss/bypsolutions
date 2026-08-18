import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function InstallPWA() {
  const { canInstall, promptInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  if (!canInstall || dismissed) return null;

  return (
    <div className="pwa-install-banner" role="dialog" aria-label="Instalar aplicación">
      <div className="pwa-install-icon">
        <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <path d="m7 10 5 5 5-5" />
          <path d="M12 15V3" />
        </svg>
      </div>
      <div className="pwa-install-text">
        <b>Instala la app</b>
        <span>Acceso rápido desde tu pantalla de inicio</span>
      </div>
      <button
        onClick={promptInstall}
        className="pwa-install-btn"
        aria-label="Instalar aplicación"
      >
        Instalar
      </button>
      <button
        onClick={() => setDismissed(true)}
        className="pwa-install-close"
        aria-label="Cerrar aviso de instalación"
      >
        <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      </button>
    </div>
  );
}