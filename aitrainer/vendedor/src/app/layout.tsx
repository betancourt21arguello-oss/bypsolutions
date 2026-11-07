import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Manual del Vendedor · ByP Solutions",
  description: "Manual impreso para vendedores de calle B2C y B2B – Empowerlink BPO",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
