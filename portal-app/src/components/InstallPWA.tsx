import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function InstallPWA() {
  const { canInstall, hasNativePrompt, isIOS, promptInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  if (!canInstall || dismissed) return null;

  const handleClick = async () => {
    if (hasNativePrompt) {
      const handled = await promptInstall();
      if (!handled) setShowGuide(true);
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="pwa-install-banner" role="dialog" aria-label="Instalar aplicación">
        <div className="pwa-install-icon">
          <svg viewBox="0 0 24 24" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <path d="m7 10 5 5 5-5" />
            <path d="M12 15V3" />
          </svg>
        </div>
        <div className="pwa-install-text">
          <b>Instala la app en 1 Clic</b>
          <span>Acceso rápido directo desde tu pantalla de inicio</span>
        </div>
        <button
          onClick={handleClick}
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

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm fade-in"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="glass rounded-2xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl relative"
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--card-bg, #161B22)', border: '1px solid var(--border, #30363D)' }}
          >
            <div className="w-12 h-12 rounded-full bg-violet-600/20 text-violet-400 mx-auto flex items-center justify-center text-2xl font-bold">
              📲
            </div>
            <h3 className="text-lg font-bold text-white">Instalar Portal ByP</h3>

            {isIOS ? (
              <div className="text-sm text-gray-300 space-y-3 text-left bg-black/30 p-4 rounded-xl border border-white/5">
                <p className="flex items-center gap-2">
                  <span className="font-bold text-violet-400">1.</span> Toca el botón <b>Compartir</b>
                  <svg className="w-5 h-5 inline-block text-blue-400 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                  </svg> En Safari.
                </p>
                <p className="flex items-center gap-2">
                  <span className="font-bold text-violet-400">2.</span> Selecciona <b>"Añadir a la pantalla de inicio"</b> ➕.
                </p>
                <p className="flex items-center gap-2">
                  <span className="font-bold text-violet-400">3.</span> Toca <b>"Añadir"</b> en la esquina superior derecha.
                </p>
              </div>
            ) : (
              <div className="text-sm text-gray-300 space-y-3 text-left bg-black/30 p-4 rounded-xl border border-white/5">
                <p className="flex items-center gap-2">
                  <span className="font-bold text-violet-400">1.</span> Abre el menú de tu navegador (los 3 puntos <b>⋮</b>).
                </p>
                <p className="flex items-center gap-2">
                  <span className="font-bold text-violet-400">2.</span> Elige <b>"Instalar aplicación"</b> o <b>"Añadir a pantalla principal"</b>.
                </p>
              </div>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="btn btn-primary w-full py-2.5 rounded-xl font-semibold mt-2"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}