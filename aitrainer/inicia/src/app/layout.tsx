import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Inicia · ByP Solutions — Gana en dólares grabando lo que ya haces en tu casa",
  description:
    "Postula a Inicia y graba tareas del hogar en primera persona con tu celular: verifica tu equipo y tu cédula, elige entre tres caminos de pago (VANGUARDIA, OVERCLOCK, STRIKER) y gana en USD por hora aprobada. Headmount propio, en comodato o compra con reintegro.",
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
