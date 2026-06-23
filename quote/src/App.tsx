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
  ZapOff
} from 'lucide-react';
import { packages, valueProps } from './data';

const App: React.FC = () => {
  const currentDate = new Date().toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <div className="min-h-screen bg-[#fdfaf6] text-slate-800 font-sans p-4 md:p-8 print:p-0 print:bg-white">
      {/* Container for Print-friendly Layout */}
      <div className="max-w-5xl mx-auto bg-white shadow-xl rounded-2xl overflow-hidden print:shadow-none print:rounded-none">
        
        {/* Header Section */}
        <header className="bg-[#f0f4f8] p-8 md:p-12 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-4">
            <img 
              src="https://bypsolutionsbpo.com/img/logo.png" 
              alt="ByP Solutions Logo" 
              className="h-16 object-contain"
            />
            <div>
              <h2 className="text-sm font-bold tracking-widest text-slate-400 uppercase">Aliado Estratégico de Reporting Pal</h2>
              <p className="text-slate-500 font-medium">Guatemala | LATAM | www.bypsolutionsbpo.com</p>
            </div>
          </div>
          <div className="text-left md:text-right">
            <h1 className="text-3xl font-extrabold text-slate-900 mb-1 tracking-tight">PROPUESTA COMERCIAL</h1>
            <p className="text-slate-400 font-medium">Ref: BYP-2024-ELBPO</p>
            <p className="text-slate-500 mt-2">Fecha: {currentDate}</p>
          </div>
        </header>

        {/* Client Info */}
        <section className="px-8 md:px-12 py-8 bg-white border-b border-slate-50 flex flex-col md:flex-row justify-between gap-6">
          <div>
            <span className="text-xs font-bold text-[#b8c6db] uppercase tracking-wider">Propuesta preparada para:</span>
            <h3 className="text-xl font-bold text-slate-800 mt-1">EmpowerLink BPO (Colombia)</h3>
            <p className="text-slate-500">Elite SDR Squad: Especialistas en Cierre & Ventas</p>
          </div>
          <div className="bg-[#f9fbfc] p-4 rounded-xl border border-slate-100">
            <div className="flex items-center gap-2 text-[#7c99b8]">
              <UserCheck size={18} />
              <span className="font-semibold text-sm">Talento Bilingüe Seleccionado</span>
            </div>
          </div>
        </section>

        {/* Executive Summary & Differentiators */}
        <main className="p-8 md:p-12 space-y-12">
          <section>
            <div className="flex items-center gap-3 mb-6">
              <div className="h-8 w-1 bg-[#d4e2d4] rounded-full" />
              <h2 className="text-2xl font-bold text-slate-800">¿Por qué destacar con ByP Solutions?</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {valueProps.map((prop, idx) => (
                <div key={idx} className="p-5 rounded-2xl bg-[#f0f7f0] border border-[#e2eee2] transition-all hover:shadow-sm">
                  <prop.icon className="text-[#89a889] mb-4" size={24} />
                  <h4 className="font-bold text-slate-800 mb-2">{prop.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{prop.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Pricing Tables */}
          <section>
            <div className="flex items-center gap-3 mb-8">
              <div className="h-8 w-1 bg-[#d4dce2] rounded-full" />
              <h2 className="text-2xl font-bold text-slate-800">Planes de Inversión (0-6 meses)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {packages.map((pkg, idx) => (
                <div key={idx} className={`relative p-8 rounded-3xl border-2 flex flex-col ${pkg.isPopular ? 'border-[#d4e2d4] bg-[#f7faf7] shadow-lg scale-105 z-10' : 'border-slate-100 bg-white'}`}>
                  {pkg.isPopular && (
                    <span className="absolute -top-4 left-1/2 -translate-x-1/2 bg-[#89a889] text-white text-[10px] font-bold px-4 py-1.5 rounded-full uppercase tracking-widest shadow-sm whitespace-nowrap">
                      MÁS POPULAR
                    </span>
                  )}
                  <h3 className="text-xl font-bold text-slate-800 mb-1">{pkg.title}</h3>
                  <p className="text-slate-400 text-sm mb-6">{pkg.subtitle}</p>
                  <div className="flex items-baseline gap-1 mb-8">
                    <span className="text-3xl font-extrabold text-slate-900">${pkg.price}</span>
                    <span className="text-slate-500 font-medium">/mes</span>
                  </div>
                  <ul className="space-y-4 mb-8 flex-grow">
                    {pkg.features.map((feat, fidx) => (
                      <li key={fidx} className="flex items-start gap-3 text-sm text-slate-600">
                        <CheckCircle2 size={16} className="text-[#89a889] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                  {pkg.savings && (
                    <div className="mt-auto p-3 bg-white border border-dashed border-[#89a889] rounded-xl text-center">
                      <p className="text-[#6b856b] text-xs font-bold uppercase tracking-tight">{pkg.savings}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Premium Bundle Highlight */}
          <section className="bg-[#2d3748] rounded-3xl p-8 md:p-12 text-white overflow-hidden relative">
            <div className="absolute top-0 right-0 p-8 opacity-10">
              <TrendingUp size={160} />
            </div>
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
              <div>
                <span className="inline-block px-4 py-1 bg-[#4a5568] rounded-full text-xs font-bold mb-4 uppercase tracking-widest">Recomendación Estratégica</span>
                <h2 className="text-3xl font-bold mb-4">Squad 10 Agents (Full Coverage)</h2>
                <p className="text-slate-300 mb-8 leading-relaxed">
                  Diseñado para EmpowerLink: Máxima cobertura incluyendo soporte en fin de semana y gestión operativa total.
                </p>
                <div className="grid grid-cols-2 gap-6">
                  <div className="flex items-center gap-3 text-slate-200">
                    <Clock size={20} />
                    <span className="text-sm font-medium">Sábados Incluídos</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-200">
                    <BarChart3 size={20} />
                    <span className="text-sm font-medium">Dashboard Real-time</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-200">
                    <Zap size={20} />
                    <span className="text-sm font-medium">2 Supervisores GRATIS</span>
                  </div>
                  <div className="flex items-center gap-3 text-slate-200">
                    <Cpu size={20} />
                    <span className="text-sm font-medium">Infraestructura Pro</span>
                  </div>
                </div>
              </div>
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-8 border border-white/20 text-center">
                <span className="text-slate-300 text-sm block mb-2">Inversión Mensual Optimizada</span>
                <div className="text-5xl font-extrabold mb-4">$7,900</div>
                <div className="space-y-2 text-sm text-slate-200">
                  <p>• 10 SDRs Senior (Full Time + Sábados)</p>
                  <p>• 2 Supervisores Senior Incluidos</p>
                  <p className="text-[#a8e6cf] font-bold">Ahorro Directo: $1,800/mes</p>
                </div>
              </div>
            </div>
          </section>

          {/* Terms & Conditions / Fine Print */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 border-t border-slate-100 pt-12">
            <div className="space-y-6">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <FileText className="text-slate-400" size={20} />
                Términos del Compromiso
              </h3>
              <ul className="space-y-4">
                <li className="flex gap-4">
                  <div className="h-6 w-6 rounded-full bg-[#fdf2f2] flex items-center justify-center shrink-0">
                    <span className="text-[10px] font-bold text-[#c53030]">01</span>
                  </div>
                  <p className="text-sm text-slate-600">
                    <span className="font-bold text-slate-800">Periodo de Prueba:</span> Primer mes con un <span className="text-[#c53030] font-bold">20% de descuento</span> para validación de procesos.
                  </p>
                </li>
                <li className="flex gap-4">
                  <div className="h-6 w-6 rounded-full bg-[#ebf8ff] flex items-center justify-center shrink-0">
                    <span className="text-[10px] font-bold text-[#2b6cb0]">02</span>
                  </div>
                  <p className="text-sm text-slate-600">
                    <span className="font-bold text-slate-800">Estructura de Costos:</span> Precios válidos por 6 meses. A partir del mes 7, se renovará con un aumento del 30%.
                  </p>
                </li>
                <li className="flex gap-4">
                  <div className="h-6 w-6 rounded-full bg-[#f0fff4] flex items-center justify-center shrink-0">
                    <span className="text-[10px] font-bold text-[#2f855a]">03</span>
                  </div>
                  <p className="text-sm text-slate-600">
                    <span className="font-bold text-slate-800">Respaldo Total:</span> ByP Solutions se encarga de papelería, cumplimiento legal y garantía de equipo técnico apto con UPS.
                  </p>
                </li>
              </ul>
            </div>
            
            <div className="bg-[#fcf8f1] p-8 rounded-2xl border border-[#f5e8d3]">
              <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                <ZapOff className="text-orange-400" size={20} />
                Valor Agregado ByP
              </h3>
              <p className="text-sm text-slate-700 leading-relaxed mb-4">
                Nuestra propuesta prioriza la <span className="font-bold">retención de talento</span>. Los supervisores ($900/unidad) son cubiertos por ByP para garantizar calidad.
              </p>
              <div className="flex items-center gap-4 pt-4 border-t border-orange-200/50">
                <div className="h-10 w-10 rounded-full bg-white flex items-center justify-center">
                  <TrendingUp className="text-orange-400" size={20} />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400">Escalabilidad</p>
                  <p className="text-xs font-bold text-slate-800">Ajuste pro-activo a los 6 meses según desempeño para top performers.</p>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* Footer Signature */}
        <footer className="bg-slate-50 p-8 text-center border-t border-slate-100">
          <p className="text-slate-400 text-[10px] mb-4 uppercase tracking-widest">ByP Solutions • Alianzas Estratégicas de Alto Impacto • {new Date().getFullYear()}</p>
          <div className="h-px w-32 bg-slate-200 mx-auto mb-4" />
          <p className="font-bold text-slate-800">Expertos en Operaciones BPO</p>
        </footer>
      </div>
      
      {/* Floating Print Action (Hidden on Print) */}
      <button 
        onClick={() => window.print()}
        className="fixed bottom-8 right-8 bg-slate-900 text-white p-4 rounded-full shadow-2xl hover:scale-110 active:scale-95 transition-all print:hidden flex items-center gap-2 group"
      >
        <FileText size={20} />
        <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold px-1 whitespace-nowrap">Imprimir / PDF</span>
      </button>
    </div>
  );
};

export default App;
