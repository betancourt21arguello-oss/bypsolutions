import "./styles.css";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://gqairkxdsezjodrlvsue.supabase.co";
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";

const supabase = createClient(supabaseUrl, supabaseAnonKey);

// DOM Elements
const authSection = document.getElementById("authSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const recruiterName = document.getElementById("recruiterName");
const recruiterEmail = document.getElementById("recruiterEmail");
const affiliateLink = document.getElementById("affiliateLink");
const copyLinkBtn = document.getElementById("copyLinkBtn");

// Show/hide sections
function showDashboard(userData) {
  authSection.classList.add("hidden");
  dashboardSection.classList.remove("hidden");

  // Fetch recruiter data from database
  fetchRecruiterData(userData.user.id);
}

async function fetchRecruiterData(uid) {
  try {
    const { data, error } = await supabase
      .from("recruiters")
      .select("full_name, email, alias")
      .eq("id", uid)
      .single();

    if (error) throw error;

    if (data) {
      // Display recruiter name
      recruiterName.textContent = `hola ${data.full_name}`;
      recruiterEmail.textContent = data.email;

      // Generate affiliate link
      generateAffiliateLink(data.alias || uid);
    } else {
      showError("No encontrado en la tabla de reclutadores");
    }
  } catch (err) {
    console.error("Error fetching recruiter:", err);
    showError("Error al cargar datos del reclutador");
  }
}

function generateAffiliateLink(alias) {
  // Create the affiliate URL with the recruiter's alias as parameter
  const baseUrl = "https://bypsolutionsbpo.com/aitrainer/apply/?reclutador=" + encodeURIComponent(alias);
  affiliateLink.textContent = baseUrl;
  copyLinkBtn.classList.remove("hidden");

  // Also set as copyable text
  affiliateLink.dataset.url = baseUrl;
}

function showError(message) {
  loginError.classList.remove("hidden");
  loginError.textContent = message;
}

// Handle login
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = document.getElementById("emailInput").value;
  const password = document.getElementById("passwordInput").value;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      showError(error.message);
      return;
    }

    // Check if user exists in recruiters table
    if (data.user) {
      await showDashboard(data.user);
    } else {
      showError("Sesión iniciada pero sin datos de usuario");
    }
  } catch (err) {
    showError("Error de conexión. Por favor, verifica tus credenciales.");
  }
});

// Handle copy link
copyLinkBtn.addEventListener("click", () => {
  const url = affiliateLink.dataset.url;
  if (url) {
    navigator.clipboard.writeText(url).then(() => {
      copyLinkBtn.textContent = "Copiado!";
      setTimeout(() => (copyLinkBtn.textContent = "Copiar enlace"), 2000);
    });
  }
});

// Reveal-on-load animation
window.addEventListener("load", () => {
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visible"));
});
