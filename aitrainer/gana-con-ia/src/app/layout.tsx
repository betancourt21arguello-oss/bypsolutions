import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Verifica si tu empresa califica | ByP Solutions",
  description:
    "Descubre en 60 segundos si tu operación califica para generar $3 USD por hora documentando el trabajo que ya haces. Celulares en comodato si tu Fit es 90% o más.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className={`${jakarta.variable} bg-[#e7f4f9] text-[#14313e] antialiased`}>
        {children}
      </body>
    </html>
  );
}
