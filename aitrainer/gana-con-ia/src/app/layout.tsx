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
  title: "Verifica si tu empresa califica | ByP Solutions",
  description:
    "Descubre en 60 segundos si tu operacion califica para generar $3 USD por hora documentando el trabajo que ya haces. Celulares en comodato si tu Fit es 90% o mas.",
  icons: {
    icon: `${process.env.NEXT_PUBLIC_BASE_PATH}/favicon.ico`,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className={`${inter.variable} bg-[#e7f4f9] text-[#14313e] antialiased`}>
        {children}
      </body>
    </html>
  );
}
