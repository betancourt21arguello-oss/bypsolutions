import path from "path";
import type { NextConfig } from "next";

// Static export deployed under the /aitrainer/quiz subdirectory of
// bypsolutionsbpo.com (Cloudflare Pages, same pattern as aitrainer/reclutador).
const basePath = "/aitrainer/quiz";

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  basePath,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;