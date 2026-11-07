import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Check global window object for pre-captured prompt event
    if ((window as any).deferredPWAInstallPrompt) {
      setDeferredPrompt((window as any).deferredPWAInstallPrompt);
    }

    // Detect mobile and iOS device
    const detectDevice = () => {
      const ua = navigator.userAgent;
      const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isMobileUA = /Android|iPhone|iPad|iPod|Mobile|Windows Phone|IEMobile/i.test(ua);
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setIsIOS(ios);
      setIsMobile(isMobileUA || isTouch);
    };
    detectDevice();

    // Check if already running as installed PWA (standalone)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;
    setIsInstalled(isStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      (window as any).deferredPWAInstallPrompt = e;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      delete (window as any).deferredPWAInstallPrompt;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Invoked from a click handler
  const promptInstall = async () => {
    const promptEvent = deferredPrompt || (window as any).deferredPWAInstallPrompt;
    if (!promptEvent) return false;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      delete (window as any).deferredPWAInstallPrompt;
      return true;
    } catch (err) {
      console.warn('PWA install prompt error:', err);
      return false;
    }
  };

  const hasNative = !!deferredPrompt || !!(window as any).deferredPWAInstallPrompt;

  return {
    // Solo se muestra el banner cuando hay un deferredPrompt real. Si el
    // navegador nunca dispara beforeinstallprompt (no cumple criterios de
    // instalabilidad, SW no registrado, etc.) no tiene sentido mostrar un
    // botón "1 Clic" que no puede hacer nada.
    canInstall: !isInstalled && hasNative,
    hasNativePrompt: hasNative,
    isInstalled,
    isMobile,
    isIOS,
    promptInstall,
  };
}
