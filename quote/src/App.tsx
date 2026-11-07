import React from 'react';
import {
  ShieldCheck,
  BarChart3,
  Zap,
  Cpu,
  CheckCircle2,
  FileText,
  Clock,
  TrendingUp,
  UserCheck,
  Printer,
  Globe,
  MapPin,
  Star
} from 'lucide-react';
import { packages, valueProps } from './data';

const App: React.FC = () => {
  const currentDate = new Date().toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f5f0f0] via-[#f8f5f2] to-[#f0f2f5] text-[#3d3d3d] font-sans print:bg-white">
      {/* Print Button */}
      <button
        onClick={handlePrint}
        className="fixed bottom-6 right-6 z-50 bg-[#3d3d3d] text-white px-6 py-3 rounded-full shadow-lg hover:shadow-xl hover:bg-[#2d2d2d] transition-all duration-300 print:hidden flex items-center gap-2 font-medium text-sm"
      >
        <Printer size={16} />
        Guardar como PDF
      </button>

      {/* Print Styles */}
      <style>{`
        @media print {
          @page { size: 11in 17in; margin: 0.25in; }
          html, body, #root { margin: 0; padding: 0; width: 100%; min-height: 100%; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .print-full { 
            box-shadow: none !important; 
            border-radius: 0 !important; 
            width: 10.5in !important;
            max-width: 10.5in !important;
            min-height: auto !important;
            page-break-inside: avoid;
          }
          section, header, footer { page-break-inside: avoid; }
        }
      `}</style>

      <div className="max-w-[900px] mx-auto bg-white print-full shadow-xl print:shadow-none">

        {/* ═══════════ TOP BAR ═══════════ */}
        <div className="bg-[#d4e8d4] px-10 py-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-[0.15em] text-[#5a7a5a] uppercase">
            ByP Solutions — BPO Partners
          </span>
          <span className="text-[11px] text-[#6b8a6b] font-medium">
            Propuesta Comercial Confidencial
          </span>
        </div>

        {/* ═══════════ HEADER ═══════════ */}
        <header className="px-10 pt-7 pb-5 flex items-start justify-between">
          <div className="flex items-start gap-5">
            <img
              src="https://bypsolutionsbpo.com/img/logo.png"
              alt="ByP Solutions"
              className="h-12 w-auto object-contain"
            />
            <div className="pt-2">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-[#b0b0b0] uppercase">
                Aliado Estratégico de Reporting Pal
              </p>
              <div className="flex items-center gap-4 mt-1.5">
                <span className="flex items-center gap-1 text-[10px] text-[#9a9a9a]">
                  <MapPin size={10} /> Guatemala | LATAM
                </span>
                <span className="flex items-center gap-1 text-[10px] text-[#9a9a9a]">
                  <Globe size={10} /> bypsolutionsbpo.com
                </span>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-bold tracking-[0.2em] text-[#c0c0c0] uppercase mb-1">
              Cotización
            </div>
            <div className="text-[22px] font-extralight text-[#3d3d3d] tracking-tight">
              BYP-ELBPO-2024
            </div>
            <div className="text-[11px] text-[#a0a0a0] mt-2">
              {currentDate}
            </div>
          </div>
        </header>

        {/* ═══════════ CLIENT CARD ═══════════ */}
        <section className="mx-10 mb-7 bg-[#fafaf8] border border-[#ece8e3] rounded-2xl px-6 py-4 flex items-center justify-between">
          <div>
            <div className="text-[9px] font-bold tracking-[0.2em] text-[#c0b8a8] uppercase mb-1">
              Preparada para
            </div>
            <h3 className="text-lg font-semibold text-[#3d3d3d]">
              EmpowerLink BPO
            </h3>
            <p className="text-[12px] text-[#8a8a8a] mt-0.5">
              Elite SDR Squad · Especialistas en Cierre & Ventas
            </p>
          </div>
          <div className="flex items-center gap-2 bg-white rounded-full px-4 py-2 border border-[#ece8e3]">
            <UserCheck size={14} className="text-[#b8c4a8]" />
            <span className="text-[11px] font-medium text-[#6a6a6a]">
              Talento Bilingüe C1/C2
            </span>
          </div>
        </section>

        {/* ═══════════ WHY BYP ═══════════ */}
        <section className="px-10 mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-5 w-[3px] bg-[#d4e8d4] rounded-full" />
            <h2 className="text-[16px] font-semibold text-[#3d3d3d] tracking-tight">
              ¿Por qué ByP Solutions?
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {valueProps.map((prop, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#f7faf7] border border-[#e8efe8]"
              >
                <prop.icon className="text-[#a8bfa8] mb-2" size={18} />
                <h4 className="text-[12px] font-bold text-[#3d3d3d] mb-1.5">
                  {prop.title}
                </h4>
                <p className="text-[10px] text-[#7a7a7a] leading-snug">
                  {prop.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════ PRICING SECTION ═══════════ */}
        <section className="px-10 mb-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="h-5 w-[3px] bg-[#d8dde4] rounded-full" />
            <h2 className="text-[16px] font-semibold text-[#3d3d3d] tracking-tight">
              Planes de Inversión
            </h2>
            <span className="ml-auto text-[10px] text-[#b0b0b0] bg-[#f5f5f5] px-3 py-1 rounded-full">
              Precios por 6 meses
            </span>
          </div>

          <div className="grid grid-cols-3 gap-5">
            {packages.map((pkg, idx) => (
              <div
                key={idx}
                className={`relative rounded-2xl border-2 p-5 flex flex-col transition-shadow ${
                  pkg.isPopular
                    ? 'border-[#c4d8c4] bg-[#f7faf7] shadow-md'
                    : 'border-[#ece8e3] bg-white'
                }`}
              >
                {pkg.isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-[#b8d4b8] text-white text-[8px] font-bold px-3 py-1 rounded-full tracking-widest uppercase">
                    <Star size={9} /> Popular
                  </div>
                )}

                <h3 className="text-[15px] font-bold text-[#3d3d3d] mb-0.5">
                  {pkg.title}
                </h3>
                <p className="text-[10px] text-[#a0a0a0] mb-3">{pkg.subtitle}</p>

                <div className="flex items-baseline gap-0.5 mb-4">
                  <span className="text-[24px] font-extralight text-[#3d3d3d] tracking-tight">
                    ${pkg.price.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-[#a0a0a0]">/mes</span>
                </div>

                <ul className="space-y-2 mb-4 flex-grow">
                  {pkg.features.map((feat, fidx) => (
                    <li key={fidx} className="flex items-start gap-2.5">
                      <CheckCircle2
                        size={13}
                        className="text-[#a8bfa8] shrink-0 mt-0.5"
                      />
                      <span className="text-[10.5px] text-[#5a5a5a] leading-snug">
                        {feat}
                      </span>
                    </li>
                  ))}
                </ul>

                {pkg.savings && (
                  <div className="mt-auto bg-white border border-dashed border-[#c4d8c4] rounded-xl px-3 py-2 text-center">
                    <p className="text-[#6a8a6a] text-[10px] font-bold tracking-wide">
                      {pkg.savings}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════ PREMIUM BUNDLE ═══════════ */}
        <section className="mx-10 mb-8 bg-[#2a3038] rounded-2xl overflow-hidden">
          <div className="grid grid-cols-5">
            <div className="col-span-3 p-7 pr-6">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-[3px] h-5 bg-[#7a9a7a] rounded-full" />
                <span className="text-[9px] font-bold tracking-[0.2em] text-[#9aa89a] uppercase">
                  Recomendación Estratégica
                </span>
              </div>

              <h2 className="text-[20px] font-light text-white mb-1.5 tracking-tight">
                Squad 10 — Full Coverage
              </h2>
              <p className="text-[11px] text-[#8a9a8a] leading-snug mb-5 max-w-md">
                Máxima cobertura para EmpowerLink: 10 SDRs bilingües con soporte
                en fin de semana, gestión operativa total y supervisión dedicada
                incluida.
              </p>

              <div className="grid grid-cols-2 gap-y-2.5 gap-x-5">
                {[
                  { icon: Clock, label: 'Sábados incluidos' },
                  { icon: BarChart3, label: 'Dashboard real-time' },
                  { icon: Zap, label: '2 Supervisores GRATIS' },
                  { icon: ShieldCheck, label: 'Reemplazo inmediato' },
                  { icon: Cpu, label: 'Infraestructura incluida' },
                  { icon: TrendingUp, label: 'Pipeline reporting' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <item.icon size={14} className="text-[#8aaa8a]" />
                    <span className="text-[10.5px] text-[#c0c8c0] font-medium">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="col-span-2 bg-white/5 backdrop-blur-sm flex items-center justify-center p-7">
              <div className="text-center">
                <div className="text-[9px] tracking-[0.2em] text-[#8a9a8a] uppercase mb-2 font-semibold">
                  Inversión mensual
                </div>
                <div className="text-[40px] font-extralight text-white tracking-tight leading-none mb-1">
                  $7,900
                </div>
                <div className="w-8 h-[1px] bg-[#5a6a5a] mx-auto my-3" />
                <div className="space-y-1 text-[10.5px] text-[#a0b0a0]">
                  <p>10 SDRs Senior (L-V + Sáb)</p>
                  <p>2 Supervisores incluidos</p>
                  <p className="text-[#a8e6af] font-semibold pt-1">
                    + Ahorro de $1,800/mes
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════ TERMS ═══════════ */}
        <section className="px-10 mb-7">
          <div className="grid grid-cols-5 gap-6">
            <div className="col-span-3 space-y-4">
              <div className="flex items-center gap-2.5">
                <FileText size={16} className="text-[#c0c0c0]" />
                <h3 className="text-[14px] font-semibold text-[#3d3d3d]">
                  Términos del Compromiso
                </h3>
              </div>

              <div className="space-y-3">
                {[
                  {
                    num: '01',
                    title: 'Periodo de Prueba',
                    color: '#d4a0a0',
                    bg: '#fdf2f2',
                    desc: 'Primer mes con un ',
                    highlight: '20% de descuento',
                    suffix: ' para validación de procesos y ajuste operacional.',
                  },
                  {
                    num: '02',
                    title: 'Estructura de Costos',
                    color: '#a0b8d4',
                    bg: '#f2f5f8',
                    desc: 'Precios válidos por 6 meses. A partir del mes 7, se aplicará un ',
                    highlight: 'ajuste del 10%',
                    suffix: ' para garantizar la retención de talento senior.',
                  },
                  {
                    num: '03',
                    title: 'Cobertura Total ByP',
                    color: '#a8d4a8',
                    bg: '#f2f8f2',
                    desc: 'ByP asume ',
                    highlight: 'papelería, equipo técnico y respaldo energético',
                    suffix: '. El cliente solo se enfoca en resultados.',
                  },
                ].map((term, i) => (
                  <div key={i} className="flex gap-3">
                    <div
                      className="h-6 w-6 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: term.bg }}
                    >
                      <span
                        className="text-[9px] font-bold"
                        style={{ color: term.color }}
                      >
                        {term.num}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#5a5a5a] leading-snug">
                      <span className="font-semibold text-[#3d3d3d]">
                        {term.title}:
                      </span>{' '}
                      {term.desc}
                      <span
                        className="font-semibold"
                        style={{ color: term.color }}
                      >
                        {term.highlight}
                      </span>
                      {term.suffix}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Sidebar Value Add */}
            <div className="col-span-2 bg-[#f9f6f0] rounded-2xl border border-[#ece6d8] p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <Zap size={14} className="text-[#d4b896]" />
                  <h3 className="text-[13px] font-semibold text-[#3d3d3d]">
                    Valor Agregado ByP
                  </h3>
                </div>
                <p className="text-[10.5px] text-[#6a6a6a] leading-snug mb-4">
                  Los supervisores dedicados{' '}
                  <span className="font-semibold text-[#3d3d3d]">
                    ($900/unidad)
                  </span>{' '}
                  son cubiertos íntegramente por ByP en los paquetes bundle. Esto
                  significa un{' '}
                  <span className="font-semibold text-[#8a6a4a]">
                    ahorro real
                  </span>{' '}
                  para su operación desde el día uno.
                </p>
              </div>

              <div className="bg-white rounded-xl p-4 border border-[#e8e0d2]">
                <div className="flex items-center gap-3 mb-2">
                  <div className="h-8 w-8 rounded-full bg-[#f5f0e8] flex items-center justify-center">
                    <TrendingUp size={16} className="text-[#d4b896]" />
                  </div>
                  <div>
                    <div className="text-[9px] font-bold tracking-[0.15em] text-[#b0a898] uppercase">
                      Escalabilidad
                    </div>
                    <div className="text-[11px] font-semibold text-[#3d3d3d]">
                      Ajuste +10% a los 6 meses
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-[#8a8a8a] leading-snug">
                  Incremento basado en desempeño para asegurar continuidad de los
                  mejores talentos en su cuenta.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════ FOOTER ═══════════ */}
        <footer className="bg-[#fafaf8] border-t border-[#ece8e3] px-10 py-5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold text-[#3d3d3d] mb-0.5">
              ByP Solutions
            </p>
            <p className="text-[9px] text-[#a0a0a0]">
              Expertos en Operaciones BPO de Alto Impacto
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-[9px] text-[#b0b0b0]">
              Precios en USD · No incluyen impuestos locales
            </span>
            <div className="h-4 w-[1px] bg-[#e0e0e0]" />
            <span className="text-[9px] text-[#b0b0b0]">
              Comisiones de ventas pagadas por el cliente
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default App;
