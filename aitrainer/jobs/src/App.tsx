import { useCallback, useState } from "react";
import { ActivityGrid } from "./components/ActivityGrid";
import { SelectionBar } from "./components/SelectionBar";
import { LandingSection } from "./components/LandingSection";
import { ApplicationForm } from "./components/ApplicationForm";
import { SuccessScreen } from "./components/SuccessScreen";
import { isSupabaseConfigured } from "./lib/supabase";

type AppStep = "catalog" | "form" | "success";

export default function App() {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [step, setStep] = useState<AppStep>("catalog");

  // Show Supabase warning once
  const [warned, setWarned] = useState(false);
  if (!warned && !isSupabaseConfigured) {
    console.warn("[Jobs] Supabase not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env");
    setWarned(true);
  }

  const handleToggle = useCallback((title: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  }, []);

  const handleClear = useCallback(() => setSelected(new Set()), []);
  const handleContinue = useCallback(() => { if (selected.size >= 2) setStep("form"); }, [selected.size]);
  const handleAplicar = useCallback(() => { if (selected.size >= 2) setStep("form"); }, [selected.size]);
  const handleBackToCatalog = useCallback(() => setStep("catalog"), []);
  const handleSuccess = useCallback(() => setStep("success"), []);
  const handleReset = useCallback(() => { setSelected(new Set()); setStep("catalog"); }, []);

  return (
    <div className="min-h-screen bg-[#0b0d15] text-slate-100 selection:bg-emerald-500/30">
      {step === "catalog" && (
        <>
          <ActivityGrid selected={selected} onToggle={handleToggle} />
          <LandingSection onAplicar={handleAplicar} />
          <footer className="border-t border-white/5 py-8">
            <div className="mx-auto max-w-6xl px-6 text-center text-sm text-slate-500">
              ByP Solutions · Catálogo de actividades
            </div>
          </footer>
          <SelectionBar selected={selected} onClear={handleClear} onContinue={handleContinue} />
        </>
      )}

      {step === "form" && (
        <ApplicationForm
          selectedActivities={Array.from(selected)}
          onSuccess={handleSuccess}
          onBack={handleBackToCatalog}
        />
      )}

      {step === "success" && <SuccessScreen onReset={handleReset} />}
    </div>
  );
}