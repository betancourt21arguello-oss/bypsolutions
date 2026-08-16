import { useState } from "react";
import { useSupabaseAuth, supabase } from "@/hooks/useSupabaseAuth";
import { useRouter } from "next/router";

type Section = "login" | "dashboard" | "pool";

const NAV_ITEMS = [
  { id: "login", label: "Iniciar sesión", icon: "🔐" },
  { id: "dashboard", label: "Panel", icon: "📊" },
  { id: "pool", label: "Pool de Leads", icon: "📋" },
];

export default function App() {
  const { isAuthenticated, user, loading, login, logout } = useSupabaseAuth();
  const [section, setSection] = useState<Section>("login");
  const router = useRouter();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginSection onLogin={() => setSection("dashboard")} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="sticky top-0 z-40 bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-2">
              <span className="text-2xl">👑</span>
              <span className="text font-bold text-purple-600">Recruiters Portal</span>
            </div>
            <div className="flex items-center gap-2">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id as Section)}
                  className={`px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    section === item.id
                      ? "bg-purple-100 text-purple-600"
                      : "text-gray-600 hover:text-purple-600 hover:bg-purple-50"
                  }`}
                >
                  <span className="mr-1">{item.icon}</span>
                  {item.label}
                </button>
              ))}
              <button onClick={logout} className="ml-2 btn-ghost text-sm">
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {section === "login" ? <LoginSection onLogin={() => setSection("dashboard")} />
          : section === "pool" ? <PoolSection />
          : <DashboardSection user={user} />}
      </main>
    </div>
  );
}

function LoginSection({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleLogin = async () => {
    try {
      await supabase.auth.signInWithPassword({ email, password });
      onLogin();
    } catch (err: any) {
      setError(err.message || "Error de inicio de sesión");
    }
  };

  return (
    <div className="max-w-md w-full space-y-6 p-8">
      <div className="text-center">
        <div className="inline-block bg-purple-100 border border-purple-200 rounded-full px-4 py-2 mb-4">
          <span className="text-purple-600 text-sm font-medium">Portal de Reclutadores</span>
        </div>
        <h2 className="section-title text-2xl font-bold mb-2">Inicia sesión</h2>
        <p className="text-gray-500 text-center">Accede con tu cuenta de Supabase</p>
      </div>

      {error && <div className="error-msg bg-purple-100 border border-purple-200 rounded px-4 py-2 text-purple-600 text-sm mb-4">{error}</div>}

      <form onSubmit={e => { e.preventDefault(); handleLogin(); }} className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-2">Correo electrónico</label>
          <input 
            type="email" 
            value={email} 
            onChange={e => setEmail(e.target.value)} 
            className="input-field" 
            placeholder="tu@email.com" 
            required 
          />
        </div>
        <div>
          <label className="block text-sm font-medium mb-2">Contraseña</label>
          <input 
            type="password" 
            value={password} 
            onChange={e => setPassword(e.target.value)} 
            className="input-field" 
            placeholder="••••••••" 
            required 
          />
        </div>

        <button type="submit" className="btn-primary w-full">
          Iniciar sesión
        </button>
      </form>
    </div>
  );
}

interface DashboardProps {
  user: { id: string; email: string; user_metadata?: any };
}

function DashboardSection({ user }: DashboardProps) {
  const [recruiterName, setRecruiterName] = useState("");
  const [affiliateLink, setAffiliateLink] = useState("");

  // Fetch recruiter data from database
  const fetchRecruiterData = async () => {
    try {
      const { data, error } = await supabase
        .from("recruiters")
        .select("full_name")
        .eq("id", user.id)
        .single();

      if (error) throw error;
      if (data) {
        setRecruiterName(`hola ${data.full_name}`);
        setAffiliateLink(`${window.location.origin}/register?ref=${user.id}`);
      }
    } catch (err) {
      console.error("Error fetching recruiter:", err);
    }
  };

  // Run on mount
  useEffect(() => {
    fetchRecruiterData();
  }, []);

  return (
    <div className="max-w-2xl mx-auto">
      <div className="card p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center">
            <span className="text-purple-500 font-bold">R</span>
          </div>
          <div>
            <h3 className="font-semibold text-lg">{recruiterName}</h3>
            <p className="text-gray-500 text-sm">{user.email}</p>
          </div>
        </div>

        <p className="text-gray-500 text-sm mb-6">Bienvenido al portal de reclutadores ByP Solutions</p>

        <div>
          <h4 className="font-medium text-sm mb-2">Tu enlace de afiliado</h4>
          <div 
            className="affiliate-link rounded-md p-4 mt-2"
            id="affiliateLinkDisplay"
          >
            {affiliateLink || "Generando enlace..."}
          </div>
          <button 
            onClick={() => navigator.clipboard.writeText(affiliateLink || "")}
            className="btn-primary mt-3 w-full hidden"
            id="copyLinkBtn"
          >
            Copiar enlace
          </button>
          <p className="text-gray-500 text-xs mt-2">
            Comparte este enlace para que tus candidatos creen su perfil en el sistema
            desde ese link de registro.
          </p>
        </div>
      </div>
    </div>
  );
}

interface PoolLead {
  id: string;
  full_name: string;
  phone_model: string;
  status: string;
  score_test: number | null;
  created_at: string;
}

function PoolSection() {
  const [leads, setLeads] = useState<PoolLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const { user } = useSupabaseAuth();

  // Fetch available leads (where recruiter_id IS NULL)
  const fetchLeads = async () => {
    try {
      const { data, error } = await supabase
        .from("recruits")
        .select("*")
        .is("recruiter_id", null)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) throw error;
      setLeads(data || []);
    } catch (err) {
      console.error("Error fetching leads:", err);
    } finally {
      setLoading(false);
    }
  };

  // Claim a lead
  const claimLead = async (leadId: string) => {
    setClaiming(true);
    try {
      const { error } = await supabase
        .from("recruits")
        .update({ recruiter_id: user?.id })
        .eq("id", leadId);

      if (error) throw error;
      
      // Refresh leads list
      fetchLeads();
      
      // Show success message
      alert("¡Lead reclamado exitosamente!");
    } catch (err: any) {
      console.error("Error claiming lead:", err);
      alert("Error al reclamar el lead: " + err.message);
    } finally {
      setClaiming(false);
    }
  };

  // Format status
  const getStatusClass = (status: string) => {
    switch (status) {
      case "new": return "bg-gray-100 text-gray-800";
      case "contacted": return "bg-blue-100 text-blue-800";
      case "qualified": return "bg-green-100 text-green-800";
      case "rejected": return "bg-red-100 text-red-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "new": return "Nuevo";
      case "contacted": return "Contactado";
      case "qualified": return "Calificado";
      case "rejected": return "Rechazado";
      default: return status;
    }
  };

  if (loading) {
    return <div className="p-8">Cargando leads...</div>;
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="card p-8">
        <h3 className="section-title text-xl font-bold mb-4">Pool de Leads Disponibles</h3>
        
        {claiming ? (
          <div className="p-4 bg-blue-100 border border-blue-200 rounded-md mb-4">
            <p className="text-blue-700">Reclamando lead...</p>
          </div>
        ) : (
          leads.length === 0 ? (
            <p className="text-gray-500 text-sm mb-4">No hay leads disponibles en este momento.</p>
          ) : (
            <div className="space-y-3">
              {leads.map((lead) => (
                <div key={lead.id} className="p-4 border rounded-md hover:bg-gray-50 transition-colors">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-medium text-sm">{lead.full_name}</h4>
                      <p className="text-xs text-gray-500">Teléfono: {lead.phone_model}</p>
                      <p className="text-xs text-gray-500">Puntuación test: {lead.score_test !== null ? lead.score_test : 'N/A'}</p>
                      <p className="text-xs text-gray-500">Fecha: {new Date(lead.created_at).toLocaleDateString()}</p>
                    </div>
                    <div>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusClass(lead.status)}`}>
                        {getStatusText(lead.status)}
                      </span>
                      <button
                        onClick={() => claimLead(lead.id)}
                        disabled={claiming}
                        className="btn-primary mt-2 w-full text-sm px-3 py-2"
                      >
                        {claiming ? "Reclamando..." : "Reclamar Lead"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        )}
      </div>
    </div>
  );
}

interface PoolProps {
  user: { id: string; email: string; user_metadata?: any };
}