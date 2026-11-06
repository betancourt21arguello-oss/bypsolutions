import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { BYP_LOGO_URL, EMPOWERLINK_LOGO } from "../assets/logos";

export type LogoKey = "byp" | "empower";

type LogoContextValue = {
  sources: Record<LogoKey, string>;
  setLogo: (key: LogoKey, dataUrl: string) => void;
  resetLogo: (key: LogoKey) => void;
  failed: Record<LogoKey, boolean>;
  markFailed: (key: LogoKey) => void;
  darkPlate: Record<LogoKey, boolean>;
  toggleDarkPlate: (key: LogoKey) => void;
};

const DEFAULTS: Record<LogoKey, string> = {
  byp: BYP_LOGO_URL,
  empower: EMPOWERLINK_LOGO,
};

const STORAGE_KEY = "bps-el-aicap-2608-logos";

const LogoContext = createContext<LogoContextValue | null>(null);

export function LogoProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<Record<LogoKey, string>>(DEFAULTS);
  const [failed, setFailed] = useState<Record<LogoKey, boolean>>({ byp: false, empower: false });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<LogoKey, string>>;
        setSources((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      /* almacenamiento no disponible */
    }
  }, []);

  const persist = useCallback((next: Record<LogoKey, string>) => {
    try {
      const custom: Partial<Record<LogoKey, string>> = {};
      (Object.keys(next) as LogoKey[]).forEach((k) => {
        if (next[k] !== DEFAULTS[k]) custom[k] = next[k];
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
    } catch {
      /* almacenamiento no disponible */
    }
  }, []);

  const setLogo = useCallback(
    (key: LogoKey, dataUrl: string) => {
      setSources((prev) => {
        const next = { ...prev, [key]: dataUrl };
        persist(next);
        return next;
      });
      setFailed((prev) => ({ ...prev, [key]: false }));
    },
    [persist],
  );

  const resetLogo = useCallback(
    (key: LogoKey) => {
      setSources((prev) => {
        const next = { ...prev, [key]: DEFAULTS[key] };
        persist(next);
        return next;
      });
      setFailed((prev) => ({ ...prev, [key]: false }));
    },
    [persist],
  );

  const markFailed = useCallback((key: LogoKey) => {
    setFailed((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const [darkPlate, setDarkPlate] = useState<Record<LogoKey, boolean>>({ byp: false, empower: false });
  const toggleDarkPlate = useCallback((key: LogoKey) => {
    setDarkPlate((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const value = useMemo(
    () => ({ sources, setLogo, resetLogo, failed, markFailed, darkPlate, toggleDarkPlate }),
    [sources, setLogo, resetLogo, failed, markFailed, darkPlate, toggleDarkPlate],
  );

  return <LogoContext.Provider value={value}>{children}</LogoContext.Provider>;
}

export function useLogos() {
  const ctx = useContext(LogoContext);
  if (!ctx) {
    return {
      sources: DEFAULTS,
      setLogo: () => undefined,
      resetLogo: () => undefined,
      failed: { byp: false, empower: false },
      markFailed: () => undefined,
      darkPlate: { byp: false, empower: false },
      toggleDarkPlate: () => undefined,
    } satisfies LogoContextValue;
  }
  return ctx;
}
