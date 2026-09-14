import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Entrena la IA · Minute Data — Quiz y plan semanal personalizado",
  description:
    "Gana en USDT grabando tus actividades del hogar en primera persona. Completa el quiz, califica tu perfil y recibe tu rutina semanal personalizada con headmount gratis.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-[#F5F9FE] font-sans text-slate-800 antialiased">{children}</body>
    </html>
  );
}
