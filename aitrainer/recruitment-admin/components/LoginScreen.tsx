import { useState } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";

export default function LoginScreen() {
  const { login, error, loading } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!email.trim() || !password.trim()) {
      setLocalError("Completa email y contraseña.");
      return;
    }
    const result = await login(email, password);
    if (!result.ok) {
      setLocalError(result.error || "Error al iniciar sesión.");
    }
  };

  const isAccessDenied = error?.toLowerCase().includes("acceso denegado") || error?.toLowerCase().includes("rol");

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="glass rounded-3xl p-8 w-full max-w-md fade-in">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold grad-text mb-1">Recruitment Admin</h1>
          <p className="text-xs" style={{ color: "var(--muted)" }}>ByP Solutions</p>
        </div>
        {(error || localError) && (
          <div
            className="mb-4 p-4 rounded-xl text-sm"
            style={{
              background: isAccessDenied ? "rgba(199,119,0,0.12)" : "rgba(192,38,78,0.12)",
              border: `1px solid ${isAccessDenied ? "rgba(199,119,0,0.3)" : "rgba(192,38,78,0.3)"}`,
              color: isAccessDenied ? "var(--warn)" : "var(--bad)",
            }}
          >
            {error || localError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label block mb-1">Email</label>
            <input
              className="field"
              type="email"
              placeholder="admin@byp.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div>
            <label className="label block mb-1">Contraseña</label>
            <input
              className="field"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full justify-center"
          >
            {loading ? "Verificando..." : "Iniciar Sesión"}
          </button>
        </form>
        <p className="text-[10px] text-center mt-6" style={{ color: "var(--muted)" }}>
          Solo administradores autorizados pueden acceder.
        </p>
      </div>
    </div>
  );
}
