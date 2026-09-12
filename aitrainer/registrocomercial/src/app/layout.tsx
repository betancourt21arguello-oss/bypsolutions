import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Registro Comercial · ByP Solutions",
  description:
    "Registro comercial para el programa de entrenamiento de IA. $3 USD por hora aprobada.",
  icons: {
    icon: `${process.env.NEXT_PUBLIC_BASE_PATH}/../favicon.ico`,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className={`${inter.variable} antialiased`}>{children}</body>
    </html>
  );
}
