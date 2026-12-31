import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Inicia · ByP Solutions — Entrena la IA desde casa",
  description:
    "Completa tu registro en Inicia: verifica tu equipo y tu cédula, descubre tu ruta de trabajo y activa tu unidad con ByP Solutions.",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#f1f6fc",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-[#f1f6fc] text-[#233a52] antialiased">{children}</body>
    </html>
  );
}
