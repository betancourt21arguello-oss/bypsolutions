"use client";

import { useState } from "react";

const navy = "#0A2A5C";
const navyDeep = "#081F44";
const gold = "#C49A4B";
const cream = "#FAF6EC";

const categories = [
  {
    name: "Agricultura, paisajismo y jardinería",
    tasks: [
      "Cortar césped con cortadora manual",
      "Recortar setos y arbustos",
      "Podar ramas de árboles",
      "Plantar plántulas",
      "Rastrillar y embolsar hojas",
      "Aplicar mulch en jardines",
      "Quitar maleza manualmente",
      "Operar un soplador de hojas",
      "Regar plantas con manguera o regadera",
      "Aplicar fertilizantes o acondicionadores de suelo",
    ],
  },
  {
    name: "Hotelería y housekeeping",
    tasks: [
      "Hacer camas y cambiar sábanas",
      "Aspirar pisos alfombrados",
      "Barrer y trapear pisos",
      "Limpiar y desinfectar baños",
      "Limpiar y pulir superficies",
      "Limpiar espejos y vidrios",
      "Vaciar papeleras y cambiar bolsas",
      "Reponer toiletries, toallas y estaciones de café",
      "Quitar polvo de muebles, lámparas y zócalos",
      "Organizar y reabastecer el carro de housekeeping",
    ],
  },
  {
    name: "Servicio y mantenimiento automotriz",
    tasks: [
      "Cambiar aceite y filtro del motor",
      "Rotar y montar neumáticos",
      "Cambiar pastillas de freno",
      "Revisar y completar fluidos del vehículo",
      "Cambiar limpiaparabrisas",
      "Cambiar filtro de aire",
      "Arrancar un vehículo utilizando cables",
      "Lavar y secar manualmente el exterior",
      "Aspirar y limpiar el interior",
      "Revisar y ajustar la presión de los neumáticos",
    ],
  },
  {
    name: "Cocina y servicio de alimentos",
    tasks: [
      "Cortar vegetales",
      "Pelar vegetales",
      "Filetear o limpiar pescado",
      "Amasar, enrollar y porcionar masa",
      "Preparar pasta fresca",
      "Cocinar proteínas en parrilla o plancha",
      "Emplatar y decorar platos",
      "Decorar pasteles y productos horneados",
      "Lavar y fregar ollas, sartenes y platos",
      "Porcionar y pesar ingredientes, mise en place",
    ],
  },
  {
    name: "Servicios de campo",
    tasks: [
      "Instalar o reemplazar cableado y líneas de red",
      "Leer y registrar medidores de servicios públicos",
      "Inspeccionar y mantener sistemas HVAC",
      "Reparar o reemplazar tomacorrientes y accesorios eléctricos",
      "Realizar inspecciones del sitio y tomar notas",
      "Entregar y descargar equipos o materiales",
      "Instalar y desmontar señalización o barreras temporales",
      "Dar servicio y reabastecer máquinas vending",
      "Instalar cámaras de seguridad o control de acceso",
      "Calibrar y probar equipos de diagnóstico",
    ],
  },
  {
    name: "Limpieza comercial y janitorial",
    tasks: [
      "Trapear pisos",
      "Aspirar alfombras y tapetes",
      "Limpiar y desinfectar baños",
      "Vaciar y volver a colocar bolsas en papeleras y reciclaje",
      "Limpiar y desinfectar escritorios y estaciones de trabajo",
      "Limpiar puertas y ventanas interiores de vidrio",
      "Reabastecer papel, jabón y otros dispensadores",
      "Limpiar pisos con máquinas de limpieza",
      "Limpiar electrodomésticos de áreas de descanso",
      "Quitar polvo de superficies altas, rejillas y ventiladores",
    ],
  },
  {
    name: "Retail, inventario y bodega de tienda",
    tasks: [
      "Abrir y desempacar mercancía entrante",
      "Escanear y verificar inventario contra el manifiesto",
      "Colocar etiquetas de precios o tags",
      "Reabastecer estanterías",
      "Organizar y etiquetar las estanterías de la bodega",
      "Usar pallet jack o carretilla para mover inventario",
      "Desarmar y desechar cajas y empaques",
      "Rotar inventario utilizando FIFO",
      "Procesar y clasificar mercancía dañada o devuelta",
      "Realizar conteos físicos de inventario",
    ],
  },
  {
    name: "Construcción y oficios especializados",
    tasks: [
      "Medir y cortar madera con sierra circular o ingletadora",
      "Instalar paneles de drywall",
      "Aplicar compuesto y cinta en juntas de drywall",
      "Instalar baldosas y pisos",
      "Pintar paredes y molduras",
      "Instalar aislamiento",
      "Cablear tomacorrientes o interruptores",
      "Instalar accesorios y conexiones de plomería",
      "Utilizar taladros eléctricos",
      "Mezclar y aplicar concreto o mortero",
    ],
  },
  {
    name: "Almacén y logística",
    tasks: [
      "Recoger productos de estanterías con pick list digital",
      "Empacar y sellar pedidos",
      "Etiquetar y escanear paquetes",
      "Envolver pallets con plástico stretch",
      "Cargar y descargar cajas de camiones o muelles",
      "Apilar y desapilar cajas",
      "Clasificar paquetes por destino o transportadora",
      "Mover mercancía con hand truck o dolly",
      "Recibir y verificar entregas",
      "Operar un pallet jack eléctrico",
    ],
  },
  {
    name: "Fabricación y ensamblaje ligero",
    tasks: [
      "Ensamblar componentes pequeños de múltiples piezas",
      "Insertar y asegurar componentes dentro del packaging",
      "Aplicar etiquetas o stickers a productos terminados",
      "Realizar inspección visual de calidad",
      "Clasificar piezas y colocarlas en recipientes designados",
      "Alimentar máquinas de empaque o fabricación con materia prima",
      "Doblar, cerrar y sellar cajas",
      "Ajustar tornillos con destornillador manual o eléctrico",
      "Colocar productos terminados en cintas o contenedores",
      "Envolver artículos individualmente antes de empacarlos",
    ],
  },
];

export default function ClientesComerciales() {
  const [employees, setEmployees] = useState(10);
  const [hours, setHours] = useState(100);

  const ownerPay = employees * hours * 2.5;
  const supervisorPay = employees * hours * 0.5;
  const totalHours = employees * hours;

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-[#0F172A]">
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&family=Space+Grotesk:wght@500;700&display=swap');body{font-family:'Inter',sans-serif}.display{font-family:'Space Grotesk',sans-serif}@keyframes floatGlow{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}.glow{animation:floatGlow 6s ease-in-out infinite}@keyframes gridmove{0%{background-position:0 0}100%{background-position:40px 40px}}.tech-grid{background-image:linear-gradient(rgba(10,42,92,0.06) 1px,transparent 1px),linear-gradient(90deg,rgba(10,42,92,0.06) 1px,transparent 1px);background-size:40px 40px;animation:gridmove 20s linear infinite}`}</style>

      {/* HEADER */}
      <header className="border-b bg-white sticky top-0 z-20 backdrop-blur">
        <div className="mx-auto max-w-[1000px] px-4 py-4 sm:px-6 sm:py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="https://bypsolutionsbpo.com/img/logo.png" alt="Bypsolutions" className="h-8 w-auto sm:h-10 object-contain" />
            <a href="/" className="text-[11px] sm:text-xs font-bold tracking-wide leading-tight hover:underline" style={{ color: navy }}>
              MANUAL DEL<br className="sm:hidden" /> RECLUTADOR
            </a>
          </div>
          <span className="text-[11px] sm:text-sm font-bold tracking-[0.18em] uppercase" style={{ color: gold }}>Clientes Comerciales</span>
        </div>
      </header>

      <main className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6 sm:py-10 space-y-6 sm:space-y-10">
        {/* HERO */}
        <section className="relative overflow-hidden rounded-3xl p-7 sm:p-12 text-white" style={{ background: `linear-gradient(135deg, ${navyDeep} 0%, ${navy} 55%, #123a78 100%)` }}>
          <div className="tech-grid absolute inset-0 opacity-40" />
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full blur-3xl opacity-30 glow" style={{ background: gold }} />
          <div className="relative">
            <p className="text-[11px] sm:text-xs tracking-[0.3em] font-semibold" style={{ color: gold }}>PROGRAMA EMPRESARIAL · AI DATA</p>
            <h1 className="display mt-3 text-[30px] sm:text-[44px] md:text-[54px] font-bold leading-[1.05]">
              Convierta el trabajo<br />real de su empresa<br />en ingresos.
            </h1>
            <p className="mt-4 max-w-2xl text-[14px] sm:text-[16px] leading-relaxed opacity-85">
              Las empresas que construyen Inteligencia Artificial necesitan ver cómo se hace el trabajo real: manos humanas resolviendo tareas cotidianas, en sitios de verdad. Si su equipo ya hace ese trabajo, su empresa puede cobrar por cada hora grabada y aprobada.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#modelo" className="rounded-full px-5 py-2.5 text-sm font-bold text-white" style={{ background: gold, color: navyDeep }}>Ver modelo de pago</a>
              <a href="#tareas" className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-bold hover:bg-white/10">Ver tareas elegibles</a>
            </div>
          </div>
        </section>

        {/* EL CONCEPTO */}
        <section className="rounded-2xl border bg-white p-6 sm:p-8">
          <h2 className="display text-lg sm:text-2xl font-bold" style={{ color: navy }}>¿De qué trata esto?</h2>
          <p className="mt-3 text-[14px] sm:text-[15px] text-slate-600 leading-relaxed">
            Los clientes comerciales son empresas que nos permiten grabar. Una empresa puede tener varios empleados que quieran participar en estas operaciones, y ahí es donde está la ganancia.
          </p>
          <p className="mt-3 text-[14px] sm:text-[15px] text-slate-600 leading-relaxed">
            Esto <b>no es un registro abierto</b>: usted postula, evaluamos si sus tareas encajan con un proyecto activo, y si queda seleccionado, su equipo graba lo que ya hace y su empresa cobra por cada hora aprobada.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { t: "Te pagamos por cada hora aprobada, en dólares.", icon: "💵" },
              { t: "No cambias tu operación: se graba el trabajo que ya haces.", icon: "🔄" },
              { t: "Nosotros ponemos las cámaras, la formación y los consentimientos.", icon: "🎥" },
              { t: "Reglas claras sobre qué entra y qué nunca entra en cámara.", icon: "📋" },
            ].map((c, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl border p-4" style={{ borderColor: "#E2E8F0" }}>
                <span className="text-xl">{c.icon}</span>
                <p className="text-[13px] sm:text-[14px] leading-snug text-slate-700">{c.t}</p>
              </div>
            ))}
          </div>
        </section>

        {/* MODELO DE PAGO */}
        <section id="modelo" className="rounded-2xl border-2 overflow-hidden" style={{ borderColor: gold }}>
          <div className="bg-white p-6 sm:p-8">
            <h2 className="display text-lg sm:text-2xl font-bold" style={{ color: navy }}>Modelo de pago</h2>
            <p className="mt-3 text-[14px] sm:text-[15px] text-slate-600 leading-relaxed">
              Cada empleado que participe genera horas grabadas. La empresa dueña del negocio cobra por hora de persona; quien recluta y supervisa el negocio cobra una comisión por cada hora aprobada que ese negocio genere.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl p-5 text-white" style={{ background: navy }}>
                <p className="text-[12px] sm:text-xs tracking-wide opacity-70 font-semibold">AL DUEÑO DEL NEGOCIO</p>
                <p className="mt-2 display text-3xl sm:text-4xl font-bold" style={{ color: gold }}>$2.50</p>
                <p className="mt-1 text-[13px] sm:text-sm opacity-85">por hora grabada y aprobada, por cada empleado.</p>
              </div>
              <div className="rounded-xl p-5 text-white" style={{ background: navyDeep }}>
                <p className="text-[12px] sm:text-xs tracking-wide opacity-70 font-semibold">AL RECLUTADOR / SUPERVISOR</p>
                <p className="mt-2 display text-3xl sm:text-4xl font-bold" style={{ color: gold }}>$0.50</p>
                <p className="mt-1 text-[13px] sm:text-sm opacity-85">por cada hora aprobada que ese negocio genere.</p>
              </div>
            </div>

            <div className="mt-5 rounded-xl p-5 text-[13px] sm:text-[14px] leading-relaxed" style={{ background: cream }}>
              <p className="font-bold" style={{ color: navy }}>Ejemplo real</p>
              <p className="mt-2 text-slate-700">Si un negocio de manufactura tiene <b>10 empleados</b> y logras que cada uno haga <b>100 horas</b> de grabaciones al mes, sería <b>$2,500</b> para el empresario por mes y <b>$500</b> para ti.</p>
            </div>
          </div>

          {/* CALCULADORA */}
          <div className="grid grid-cols-1 md:grid-cols-2">
            <div className="p-6 sm:p-8 bg-white border-t md:border-t-0 md:border-r" style={{ borderColor: "#E2E8F0" }}>
              <p className="text-sm sm:text-[13px] font-bold" style={{ color: navy }}>🧮 Calcula tu potencial</p>

              <label className="mt-4 flex justify-between text-[12px] sm:text-xs text-slate-500">
                <span>Empleados participando</span>
                <span className="font-bold" style={{ color: gold }}>{employees}</span>
              </label>
              <input
                type="range"
                min={1}
                max={50}
                value={employees}
                onChange={(e) => setEmployees(+e.target.value)}
                className="mt-2 w-full h-2 accent-[#C49A4B]"
              />

              <label className="mt-4 flex justify-between text-[12px] sm:text-xs text-slate-500">
                <span>Horas por empleado / mes</span>
                <span className="font-bold" style={{ color: gold }}>{hours}</span>
              </label>
              <input
                type="range"
                min={10}
                max={200}
                step={10}
                value={hours}
                onChange={(e) => setHours(+e.target.value)}
                className="mt-2 w-full h-2 accent-[#C49A4B]"
              />
            </div>

            <div className="p-6 sm:p-8 text-white" style={{ background: navyDeep }}>
              <div className="rounded-xl bg-white/10 p-5">
                <p className="text-[12px] sm:text-xs opacity-70">Horas aprobadas / mes</p>
                <p className="display mt-1 text-2xl font-bold" style={{ color: gold }}>{totalHours.toLocaleString()} h</p>

                <div className="mt-4 space-y-2 text-[13px] sm:text-sm">
                  <div className="flex justify-between border-b border-white/15 pb-2">
                    <span className="opacity-80">Empresario (${2.5}/h)</span>
                    <span className="font-bold">${ownerPay.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-80">Tu comisión (${0.5}/h)</span>
                    <span className="font-bold" style={{ color: gold }}>${supervisorPay.toLocaleString()}</span>
                  </div>
                </div>
                <p className="mt-4 text-[11px] sm:text-xs opacity-60">Pagos mensuales, en dólares, por horas aprobadas.</p>
              </div>
            </div>
          </div>
        </section>

        {/* COMODATO */}
        <section className="rounded-2xl p-6 sm:p-8 text-white flex flex-col gap-4 sm:flex-row sm:items-center" style={{ background: `linear-gradient(135deg, ${navy}, ${navyDeep})` }}>
          <div className="text-4xl">📱</div>
          <div>
            <h2 className="display text-lg sm:text-xl font-bold" style={{ color: gold }}>Dispositivos a modo de comodato</h2>
            <p className="mt-2 text-[13px] sm:text-[14px] opacity-85 leading-relaxed">
              Podemos facilitarte los dispositivos —los celulares— al dueño del negocio para sus empleados a modo de comodato. Su empresa los usa para grabar sin inversión inicial; nosotros nos encargamos de la parte técnica.
            </p>
          </div>
        </section>

        {/* CRITERIOS DE APROBACIÓN */}
        <section className="rounded-2xl border bg-white p-6 sm:p-8">
          <h2 className="display text-lg sm:text-2xl font-bold" style={{ color: navy }}>Una hora se aprueba si…</h2>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              "Las manos se ven en al menos el 90% del video.",
              "La cámara está bien ajustada y encuadra lo que hacen las manos.",
              "Hay luz suficiente y la imagen no se mueve de más.",
              "Se ve la tarea completa, de principio a fin.",
              "No aparecen datos sensibles ni terceros sin consentimiento.",
              "Cumple la especificación acordada con el cliente final.",
            ].map((c, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: navy }}>{i + 1}</span>
                <p className="text-[13px] sm:text-[14px] leading-snug text-slate-700">{c}</p>
              </div>
            ))}
          </div>
        </section>

        {/* QUÉ SE GRABA / NUNCA */}
        <section className="rounded-2xl border bg-white p-6 sm:p-8">
          <h2 className="display text-lg sm:text-2xl font-bold" style={{ color: navy }}>Lo que entra en cámara y lo que <span className="italic">nunca</span> entra.</h2>
          <p className="mt-2 text-[13px] sm:text-sm text-slate-500">Esto se define por escrito antes de grabar la primera hora, y se revisa en cada entrega. Si algo se cuela, se elimina.</p>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border p-5" style={{ borderColor: "#BBF7D0", background: "#F0FDF4" }}>
              <p className="font-bold text-green-800">✓ Sí se graba</p>
              <ul className="mt-3 space-y-2 text-[13px] sm:text-[14px] text-green-900">
                <li>• Las manos de quien trabaja y los objetos que manipula.</li>
                <li>• El espacio de trabajo: mesa, banco, taller, cocina, bodega, obra.</li>
                <li>• Herramientas, materiales y el resultado de la tarea.</li>
                <li>• La secuencia completa: cómo empieza, cómo se resuelve, cómo termina.</li>
              </ul>
            </div>
            <div className="rounded-xl border p-5" style={{ borderColor: "#FECACA", background: "#FEF2F2" }}>
              <p className="font-bold text-red-800">✕ Nunca se graba</p>
              <ul className="mt-3 space-y-2 text-[13px] sm:text-[14px] text-red-900">
                <li>• Rostros de clientes o de terceros que no dieron consentimiento.</li>
                <li>• Pantallas con datos personales, financieros o de salud.</li>
                <li>• Documentos confidenciales, contratos o información de tus clientes.</li>
                <li>• Zonas privadas: baños, vestieres, áreas de descanso.</li>
                <li>• Cualquier cosa que tu empresa marque como restringida en el acuerdo.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* TAREAS ELEGIBLES */}
        <section id="tareas" className="rounded-2xl border bg-white p-6 sm:p-8">
          <h2 className="display text-lg sm:text-2xl font-bold" style={{ color: navy }}>Tareas elegibles por industria</h2>
          <p className="mt-2 text-[13px] sm:text-sm text-slate-500">10 industrias · 10 tareas cada una. Si su operación se parece a alguna de estas, probablemente encaja con un proyecto activo.</p>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {categories.map((cat, i) => (
              <div key={i} className="rounded-xl border p-5" style={{ borderColor: "#E2E8F0" }}>
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white" style={{ background: navy }}>{i + 1}</span>
                  <h3 className="text-[14px] sm:text-[15px] font-bold leading-snug" style={{ color: navy }}>{cat.name}</h3>
                </div>
                <ul className="mt-3 space-y-1.5 text-[12.5px] sm:text-[13px] text-slate-600">
                  {cat.tasks.map((t, j) => (
                    <li key={j} className="flex gap-2">
                      <span style={{ color: gold }}>—</span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="rounded-3xl p-7 sm:p-12 text-center text-white" style={{ background: `linear-gradient(135deg, ${navyDeep}, ${navy})` }}>
          <h2 className="display text-xl sm:text-3xl font-bold">¿Su empresa hace alguna de estas tareas?</h2>
          <p className="mx-auto mt-3 max-w-xl text-[14px] sm:text-[15px] opacity-85 leading-relaxed">
            Postule su negocio. Evaluamos si sus tareas encajan con un proyecto activo y, si quedan seleccionados, su equipo graba lo que ya hace y su empresa cobra por cada hora aprobada.
          </p>
          <a href="#" className="mt-6 inline-block rounded-full px-7 py-3 text-sm font-bold" style={{ background: gold, color: navyDeep }}>Quiero postular mi empresa</a>
        </section>

        <p className="text-center text-[11px] sm:text-xs text-slate-400 pb-6">Bypsolutions BPO • Confidencial • Programa de Clientes Comerciales</p>
      </main>
    </div>
  );
}
