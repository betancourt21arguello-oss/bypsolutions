"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const LINKS = [
  { href: "/", label: "Manual", tag: "00" },
  { href: "/b2c", label: "Vender B2C", tag: "01" },
  { href: "/b2b", label: "Vender B2B", tag: "02" },
  { href: "/calculadora", label: "Tu dinero", tag: "03" },
  { href: "/prospeccion", label: "Bitácora", tag: "04" },
  { href: "/certificacion", label: "Certificación", tag: "05" },
];

export default function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#1b2531] bg-[#05070a]/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded border border-[#1b2531] bg-[#0b1016] text-[11px] tape acid">
            BYP
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold text-white">Manual del Vendedor</span>
            <span className="block text-[10px] tape text-slate-500">Calle · B2C · B2B</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded px-3 py-2 text-xs tape transition ${
                  active
                    ? "bg-acid text-black"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                {l.tag} · {l.label}
              </Link>
            );
          })}
        </nav>

        <button
          onClick={() => setOpen((v) => !v)}
          className="rounded border border-[#1b2531] px-3 py-2 text-xs tape text-slate-300 md:hidden"
        >
          {open ? "Cerrar" : "Menú"}
        </button>
      </div>

      {open && (
        <div className="border-t border-[#1b2531] px-4 py-2 md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`block rounded px-3 py-2 text-xs tape ${
                pathname === l.href ? "bg-acid text-black" : "text-slate-300"
              }`}
            >
              {l.tag} · {l.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
