import type { Metadata } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { META_PIXEL_ID } from "@/lib/meta-pixel";
import "./globals.css";

export const metadata: Metadata = {
  title: "Entrena la IA · Minute Data — Quiz y plan semanal personalizado",
  description:
    "Gana en USDT grabando tus actividades del hogar en primera persona. Completa el quiz, califica tu perfil y recibe tu rutina semanal personalizada con headmount gratis.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-[#F5F9FE] font-sans text-slate-800 antialiased">
        {children}
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window,document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${META_PIXEL_ID}');
          fbq('track', 'PageView');`}
        </Script>
      </body>
    </html>
  );
}
