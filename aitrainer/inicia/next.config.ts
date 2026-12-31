import type { NextConfig } from "next";

// Static export deployed under the /aitrainer/inicia subdirectory of
// bypsolutionsbpo.com (Cloudflare Pages, same pattern as aitrainer/reclutador).
// NOTE: do not use `import.meta.url` here — Next.js transpiles this config to
// CommonJS (next.config.compiled.js) and `import.meta` breaks that compilation.
const basePath = "/aitrainer/inicia";

const nextConfig: NextConfig = {
  // Solo desarrollo: permite el host de la vista previa (recursos HMR y fuentes).
  allowedDevOrigins: ["*.e2b.app"],
  output: "export",
  images: {
    unoptimized: true,
  },
  basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_SUPABASE_URL: "https://gqairkxdsezjodrlvsue.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk",
    // Site key pública de Cloudflare Turnstile; se inyecta en tiempo de build.
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
  },
};

export default nextConfig;