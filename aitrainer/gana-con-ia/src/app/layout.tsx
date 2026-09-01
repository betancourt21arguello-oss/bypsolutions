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
  title: "Evalúe si su empresa califica | ByP Solutions",
  description:
    "Convierta parte del trabajo real de su empresa en nuevos ingresos: $3 USD por cada hora grabada y aprobada. Participación voluntaria, sin cambiar su operación y sin inversión inicial en dispositivos.",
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
