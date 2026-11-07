import Image from "next/image";
import PrintButton from "@/components/PrintButton";

/* ─── DATA ────────────────────────────────────────────────── */
const FILTROS = [
  { ok: true,  txt: "iPhone 12+ / Samsung S22+ / Google Pixel 6+" },
  { ok: true,  txt: "Internet de fibra óptica con buena velocidad de subida" },
  { ok: true,  txt: "Reside en Venezuela · entorno de vivienda" },
  { ok: false, txt: "Cualquier otro celular → rechazo automático" },
  { ok: false, txt: "ADSL / 4G / satelital → rechazo automático" },
  { ok: false, txt: "No firma documentos / no aprueba el test → descartado" },
];

const OBJ_B2C = [
  { q: "¿Me van a ver la cara?", a: "No. Cámara a 45° apuntando solo a tus manos. Sin rostros, sin reflejos." },
  { q: "¿Tengo que comprar algo?", a: "Nada. El soporte de cabeza (headmount) te lo enviamos gratis a tu casa." },
  { q: "Mi teléfono es un Redmi / iPhone 11…", a: "Con ese equipo no puedo inscribirte. ¿Conoces a alguien con iPhone 12+ o S22+?" },
  { q: "¿Cuándo me pagan?", a: "Pago mensual, mes vencido, en dólares, por las horas aprobadas del mes cerrado." },
  { q: "Ya tengo trabajo.", a: "Es compatible. Son bloques sobre lo que ya haces en casa. Muchos lo manejan como segundo ingreso." },
];

const OBJ_B2B = [
  { q: "¿Van a grabar a mis clientes?", a: "No. Se firma por escrito qué entra y qué no: nada de rostros de terceros ni datos confidenciales." },
  { q: "¿Cuánto es en concreto?", a: "10 empleados × 100 h × $2.50 = $2,500 al mes para su empresa. Lo calculamos con sus números." },
  { q: "¿Tengo que comprar celulares?", a: "No. Ponemos dispositivos a modo de comodato. Cero inversión inicial." },
  { q: "No tengo tiempo para montar esto.", a: "El montaje lo hacemos nosotros. Piloto con 2–3 empleados, 2 semanas. Si paga, se escala." },
];

const INDUSTRIAS = [
  "Hostelería y housekeeping", "Cocina y servicio de alimentos",
  "Taller mecánico y lubricadoras", "Limpieza comercial / janitorial",
  "Almacén y logística", "Fabricación y ensamblaje ligero",
  "Construcción y oficios", "Agricultura y jardinería",
  "Retail e inventario de tienda", "Servicios de campo",
];

const TAREAS_SAMPLE = [
  "Hacer camas y cambiar sábanas", "Cortar y pelar vegetales",
  "Cambiar aceite y montar neumáticos", "Aspirar alfombras",
  "Empacar y sellar pedidos", "Ensamblar componentes",
  "Medir y cortar madera", "Plantar plántulas",
  "Reabastecer estanterías", "Instalar cableado",
];

/* ─── GUIONES ─────────────────────────────────────────────── */
const GUION_B2C = `Disculpa un segundo: trabajo con un proyecto remoto que paga en dólares por hora.
¿Tu teléfono es iPhone 12 o más nuevo, S22 o más nuevo, o Pixel 6?

[SÍ] → ¿Tienes fibra óptica en casa?
[SÍ] → Perfecto. Te mando una ficha de 60 segundos por WhatsApp y si aprueba,
        te enviamos gratis el soporte de cabeza.
        Se paga $2.00/h hasta 100h, sube a $2.50 desde 101h.
        ¿Te lo mando ahora?`;

const GUION_B2B = `Buenos días, ¿el dueño o encargado está? Soy [NOMBRE] de ByP Solutions.
Una sola pregunta: ¿su equipo hace [TAREA DEL SECTOR] todos los días?

[SÍ] → Nosotros pagamos $2.50 por cada hora de ese trabajo grabada y aprobada.
        No cambia su operación. Sin inversión: los celulares van en comodato.
        Con 10 personas a 100 horas al mes son $2,500 mensuales para su empresa.
        ¿Le muestro el cálculo con SUS números? Son 3 minutos.`;

/* ─── ERRORES ─────────────────────────────────────────────── */
const ERRORES = [
  "Hablar de 'grabar videos' sin mencionar el dinero antes. Empieza siempre con la tarifa.",
  "Pasar 30 min con alguien que tiene iPhone 11. Filtra el teléfono en los primeros 20 segundos.",
  "Prometer horas o pagos garantizados. Solo se pagan minutos aprobados.",
  "No pedir referidos. Cada agente activo vale $20 para él y más cartera para ti.",
  "No registrar el contacto ese mismo día. Lo que no registras, no existe.",
  "Abandonar la cartera después de cerrar. Tu comisión es mensual: si paran de grabar, tú dejas de cobrar.",
];

export default function Manual() {
  return (
    <div style={{ padding: "8mm 0 16mm", background: "#e5e7eb", minHeight: "100vh" }}>

      {/* ── BOTÓN IMPRIMIR ─────────────────────────────────── */}
      <div className="no-print" style={{ textAlign: "center", marginBottom: "6mm" }}>
        <PrintButton />
      </div>

      {/* ═══════════════════════════════════════════════════════
          PÁGINA 1 — IDENTIDAD + MISIÓN + TU DINERO + B2C CORE
          ═══════════════════════════════════════════════════════ */}
      <div className="page">

        {/* CABECERA */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6mm" }}>
          <Image
            src="https://bypsolutionsbpo.com/img/logo.png"
            alt="ByP Solutions"
            width={140}
            height={44}
            style={{ objectFit: "contain", objectPosition: "left" }}
            unoptimized
          />
          <div style={{ textAlign: "right" }}>
            <p className="label">Manual del Vendedor · Uso Interno</p>
            <p className="label" style={{ marginTop: "0.5mm" }}>Empowerlink BPO · v1.0 · Confidencial</p>
          </div>
        </div>

        <div className="hr-bold" />

        {/* TÍTULO */}
        <div style={{ marginBottom: "6mm" }}>
          <h1>Manual<br />del Vendedor<br /><span style={{ color: "#16a34a" }}>de Calle.</span></h1>
          <p style={{ marginTop: "3mm", maxWidth: "130mm", fontSize: "9pt", color: "#374151" }}>
            Vendes <strong>horas aprobadas</strong>. Cada hora que tu cartera produce te paga todos los meses —
            sin volver a cerrar ese cliente. Este manual te dice exactamente qué vender, a quién, qué decir
            y cuánto ganas.
          </p>
        </div>

        {/* ── BLOQUE 1: TU COMISIÓN ── */}
        <h2>01 · Tu comisión — la única cuenta que importa</h2>
        <div className="cols-2" style={{ marginBottom: "4mm" }}>
          <div className="box box-verde">
            <p className="label" style={{ color: "#15803d" }}>B2C · Agentes POV (personas)</p>
            <p className="big-num verde" style={{ marginTop: "1mm" }}>$0.15<span style={{ fontSize: "10pt", fontWeight: 400 }}> / hora</span></p>
            <p style={{ marginTop: "2mm" }}>Por cada hora aprobada de un agente de tu cartera. Pago residual mensual.</p>
            <div className="hr" style={{ margin: "2mm 0" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "2mm" }}>
              {[
                ["10 agentes · 100h", "$150"],
                ["20 agentes · 100h", "$300"],
                ["50 agentes · 100h", "$750"],
              ].map(([l, v]) => (
                <div key={l} style={{ textAlign: "center" }}>
                  <p style={{ fontSize: "6pt", color: "#6b7280", lineHeight: 1.3 }}>{l}</p>
                  <p className="fw9" style={{ fontSize: "9pt", color: "#15803d" }}>{v}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="box box-azul">
            <p className="label" style={{ color: "#1d4ed8" }}>B2B · Clientes comerciales (empresas)</p>
            <p className="big-num azul" style={{ marginTop: "1mm" }}>$0.50<span style={{ fontSize: "10pt", fontWeight: 400 }}> / hora</span></p>
            <p style={{ marginTop: "2mm" }}>Por cada hora aprobada de cada empleado del negocio. <strong>3.33× más que B2C.</strong></p>
            <div className="hr" style={{ margin: "2mm 0" }} />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "2mm" }}>
              {[
                ["1 neg. · 5 emp.  · 100h", "$250"],
                ["1 neg. · 10 emp. · 100h", "$500"],
                ["2 neg. · 10 emp. · 100h", "$1,000"],
              ].map(([l, v]) => (
                <div key={l} style={{ textAlign: "center" }}>
                  <p style={{ fontSize: "6pt", color: "#6b7280", lineHeight: 1.3 }}>{l}</p>
                  <p className="fw9" style={{ fontSize: "9pt", color: "#1d4ed8" }}>{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* cartera mixta */}
        <div className="box box-neg" style={{ marginBottom: "5mm" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <p className="label" style={{ color: "#9ca3af" }}>Cartera madura · mes estable</p>
              <p style={{ fontSize: "8pt", color: "#d1d5db", marginTop: "1mm" }}>
                20 agentes B2C a 100h + 2 negocios B2B de 10 empleados a 100h
              </p>
            </div>
            <div style={{ textAlign: "right" }}>
              <p className="big-num" style={{ color: "#4ade80" }}>$1,300</p>
              <p style={{ fontSize: "6.5pt", color: "#9ca3af" }}>/ mes · todos los meses</p>
            </div>
          </div>
        </div>

        {/* ── BLOQUE 2: QUÉ VENDES ── */}
        <h2>02 · Qué vendes — dos productos, una sola promesa</h2>
        <div className="cols-2" style={{ marginBottom: "5mm" }}>
          <div className="box">
            <div style={{ display: "flex", gap: "2mm", alignItems: "flex-start" }}>
              <span className="pill pill-verde">B2C</span>
              <div>
                <h3>Ingreso remoto en dólares para una persona</h3>
                <p style={{ marginTop: "1mm" }}>
                  Graba su rutina del hogar (cocinar, limpiar, ordenar, doblar ropa) con un soporte de
                  cabeza que le enviamos <em>gratis</em>. Esos videos entrenan robots domésticos e IA.
                  Cobra entre $2.00 y $2.80 por hora aprobada.
                </p>
                <p style={{ marginTop: "2mm" }}>
                  <span className="ok">✔</span> 100% remoto desde su casa<br />
                  <span className="ok">✔</span> Sin invertir nada<br />
                  <span className="ok">✔</span> Sin mostrar la cara jamás
                </p>
              </div>
            </div>
          </div>
          <div className="box">
            <div style={{ display: "flex", gap: "2mm", alignItems: "flex-start" }}>
              <span className="pill pill-azul">B2B</span>
              <div>
                <h3>Ingreso extra para una empresa sin cambiar su operación</h3>
                <p style={{ marginTop: "1mm" }}>
                  Un negocio graba el trabajo manual que su equipo ya hace. Paga <strong>$2.50 por hora
                  aprobada</strong> y el 100% va al dueño. Dispositivos en comodato: cero inversión.
                </p>
                <p style={{ marginTop: "2mm" }}>
                  <span className="ok">✔</span> No cambia su operación<br />
                  <span className="ok">✔</span> Reglas de cámara por escrito antes de empezar<br />
                  <span className="ok">✔</span> Sin rostros ni datos confidenciales
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* ── BLOQUE 3: FILTRO B2C ── */}
        <h2>03 · Filtro de entrada B2C — aplícalo en los primeros 20 segundos</h2>
        <div className="box" style={{ marginBottom: "5mm" }}>
          <div className="cols-2">
            <div>
              <p className="label ok" style={{ marginBottom: "1.5mm" }}>✔ Pasa el filtro</p>
              {FILTROS.filter(f => f.ok).map(f => (
                <p key={f.txt} style={{ display: "flex", gap: "2mm", marginBottom: "1mm" }}>
                  <span className="ok" style={{ flexShrink: 0 }}>✔</span>{f.txt}
                </p>
              ))}
            </div>
            <div>
              <p className="label no" style={{ marginBottom: "1.5mm" }}>✘ Rechazo automático</p>
              {FILTROS.filter(f => !f.ok).map(f => (
                <p key={f.txt} style={{ display: "flex", gap: "2mm", marginBottom: "1mm" }}>
                  <span className="no" style={{ flexShrink: 0 }}>✘</span>{f.txt}
                </p>
              ))}
            </div>
          </div>
          <div className="hr" />
          <p style={{ fontSize: "7.5pt", fontStyle: "italic", color: "#374151" }}>
            <strong>Regla de oro:</strong> Un candidato sin el teléfono correcto NO es un prospecto.
            Descártalo educadamente y pide un referido. No pierdas más de 30 segundos.
          </p>
        </div>

        {/* ── GUION B2C ── */}
        <h2>04 · Guión B2C · Puerta a puerta / calle (30 seg)</h2>
        <div className="box box-gris" style={{ marginBottom: "5mm" }}>
          <p className="label" style={{ marginBottom: "2mm" }}>Cópialo tal cual. Adapta solo el nombre.</p>
          <p className="mono" style={{ fontSize: "7.5pt", lineHeight: 1.7, whiteSpace: "pre-line" }}>{GUION_B2C}</p>
        </div>

        {/* ── OBJECIONES B2C ── */}
        <h2>05 · Objeciones B2C y respuesta exacta</h2>
        <table style={{ marginBottom: "0" }}>
          <thead>
            <tr>
              <th style={{ width: "38%" }}>Lo que dice el cliente</th>
              <th>Tu respuesta</th>
            </tr>
          </thead>
          <tbody>
            {OBJ_B2C.map(o => (
              <tr key={o.q}>
                <td><em>&ldquo;{o.q}&rdquo;</em></td>
                <td>{o.a}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* PIE PÁGINA 1 */}
        <div className="hr" style={{ marginTop: "5mm" }} />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <small>ByP Solutions · Confidencial · Proyecto Empowerlink BPO</small>
          <small>Página 1 de 2</small>
        </div>
      </div>
      {/* ── FIN PÁGINA 1 ── */}


      {/* ═══════════════════════════════════════════════════════
          PÁGINA 2 — B2B + INDUSTRIAS + RUTINA + ERRORES + CIERRE
          ═══════════════════════════════════════════════════════ */}
      <div className="page" style={{ marginTop: "8mm" }}>

        {/* CABECERA P2 */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "5mm" }}>
          <Image
            src="https://bypsolutionsbpo.com/img/logo.png"
            alt="ByP Solutions"
            width={100}
            height={32}
            style={{ objectFit: "contain", objectPosition: "left" }}
            unoptimized
          />
          <p className="label">Manual del Vendedor · Página 2 de 2</p>
        </div>
        <div className="hr-bold" />

        {/* ── B2B PITCH ── */}
        <h2>06 · Cómo vender B2B — el pitch de 3 minutos con el dueño</h2>
        <div className="box box-azul" style={{ marginBottom: "4mm" }}>
          <p className="mono" style={{ fontSize: "7.5pt", lineHeight: 1.7, whiteSpace: "pre-line" }}>{GUION_B2B}</p>
        </div>

        {/* cierre en 5 pasos */}
        <div className="cols-3" style={{ marginBottom: "4mm" }}>
          {[
            { n: "01", t: "Detectar tareas", d: "«¿Cuántas personas hacen trabajo manual aquí y qué hacen?» Anota con sus palabras." },
            { n: "02", t: "Calcular el número", d: "Empleados × horas × $2.50 con SUS datos. Muéstraselo en papel." },
            { n: "03", t: "Quitar el riesgo", d: "Reglas por escrito. Sin rostros, sin datos. Comodato = cero inversión." },
            { n: "04", t: "Proponer piloto", d: "2–3 empleados, 2 semanas. Si paga → se escala al resto del equipo." },
            { n: "05", t: "Agenda con día y hora", d: "«¿El martes a las 9 o a las 11?» Sal siempre con fecha concreta." },
          ].map(s => (
            <div key={s.n} className="box" style={{ gridColumn: s.n === "04" || s.n === "05" ? undefined : undefined }}>
              <p className="label azul">{s.n}</p>
              <h3 style={{ marginTop: "1mm" }}>{s.t}</h3>
              <p style={{ marginTop: "1.5mm" }}>{s.d}</p>
            </div>
          ))}
          {/* Objeciones B2B caben en la 6ª celda */}
          <div className="box box-gris" style={{ gridColumn: "3" }}>
            <p className="label" style={{ marginBottom: "1mm" }}>Regla de detección</p>
            <p>Si ves 3 o más personas haciendo la <em>misma tarea manual</em>, tienes un prospecto B2B de $750+/mes para ti.</p>
          </div>
        </div>

        {/* objeciones B2B */}
        <h2>07 · Objeciones B2B y respuesta exacta</h2>
        <table style={{ marginBottom: "4mm" }}>
          <thead>
            <tr>
              <th style={{ width: "38%" }}>Lo que dice el dueño</th>
              <th>Tu respuesta</th>
            </tr>
          </thead>
          <tbody>
            {OBJ_B2B.map(o => (
              <tr key={o.q}>
                <td><em>&ldquo;{o.q}&rdquo;</em></td>
                <td>{o.a}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* industrias + tareas */}
        <div className="cols-2" style={{ marginBottom: "4mm", gap: "5mm" }}>
          <div>
            <h2 style={{ marginTop: 0 }}>08 · Industrias que encajan (B2B)</h2>
            <div className="box">
              <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5mm" }}>
                {INDUSTRIAS.map(i => (
                  <span key={i} className="pill pill-gris">{i}</span>
                ))}
              </div>
              <div className="hr" />
              <p className="label" style={{ marginBottom: "1.5mm" }}>Tareas grabables (ejemplos)</p>
              <div style={{ columns: 2, columnGap: "3mm" }}>
                {TAREAS_SAMPLE.map(t => (
                  <p key={t} style={{ breakInside: "avoid", display: "flex", gap: "1.5mm", marginBottom: "1mm" }}>
                    <span className="ok">▸</span>{t}
                  </p>
                ))}
              </div>
            </div>
          </div>

          <div>
            <h2 style={{ marginTop: 0 }}>09 · Tu rutina diaria en la calle</h2>
            <div className="box">
              {[
                { hora: "06:30–08:00", n: "Preparación", d: "Revisa seguimientos pendientes. Prepara tu pitch y link de preselección." },
                { hora: "08:00–11:00", n: "Cacería B2C", d: "20 contactos. Mercados, barberías, paradas, grupos WhatsApp. Filtro de teléfono primero." },
                { hora: "11:00–13:00", n: "Cacería B2B", d: "5 negocios visitados. Pide siempre al dueño, no al empleado." },
                { hora: "14:00–16:00", n: "Cierre y fichas", d: "Llama a calificados, llena fichas en vivo, agenda verificación." },
                { hora: "16:00–17:30", n: "Seguimiento", d: "10 mensajes. El 70% de los cierres salen del 4.º contacto." },
                { hora: "17:30–18:00", n: "Registro", d: "Carga todo en bitácora. Sin registro no existe el prospecto." },
              ].map(b => (
                <div key={b.hora} style={{ display: "flex", gap: "2.5mm", marginBottom: "2mm", alignItems: "flex-start" }}>
                  <p className="mono" style={{ fontSize: "6pt", color: "#6b7280", flexShrink: 0, paddingTop: "0.5mm" }}>{b.hora}</p>
                  <div>
                    <p className="fw9" style={{ fontSize: "7.5pt" }}>{b.n}</p>
                    <p style={{ marginTop: "0.2mm", color: "#374151" }}>{b.d}</p>
                  </div>
                </div>
              ))}
              <div className="hr" />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1.5mm" }}>
                {[
                  ["Contactos B2C", "20 / día"],
                  ["Visitas B2B", "5 / día"],
                  ["Fichas enviadas", "3 / día"],
                ].map(([l, v]) => (
                  <div key={l} style={{ textAlign: "center" }}>
                    <p style={{ fontSize: "6pt", color: "#6b7280" }}>{l}</p>
                    <p className="fw9 verde" style={{ fontSize: "9pt" }}>{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* errores */}
        <h2>10 · Los 6 errores que te quitan dinero</h2>
        <div className="box" style={{ marginBottom: "4mm", background: "#fff5f5", borderColor: "#fca5a5" }}>
          <div style={{ columns: 2, columnGap: "5mm" }}>
            {ERRORES.map((e, i) => (
              <p key={e} style={{ breakInside: "avoid", display: "flex", gap: "2mm", marginBottom: "2mm" }}>
                <span className="no fw9" style={{ flexShrink: 0 }}>{i + 1}.</span>{e}
              </p>
            ))}
          </div>
        </div>

        {/* referidos */}
        <div className="cols-2" style={{ marginBottom: "4mm" }}>
          <div className="box box-amarillo">
            <h3>💡 El multiplicador: referidos B2C</h3>
            <p style={{ marginTop: "2mm" }}>
              El agente gana <strong>$20</strong> por cada amigo que refiera y que cumpla sus primeras 100 horas.
              Para ti ese referido entra directo a tu cartera: +$15/mes sin salir a buscarlo.
            </p>
            <p style={{ marginTop: "1.5mm", fontStyle: "italic" }}>
              Pídelo cuando el agente recibe el headmount y cuando cobra su primer pago.
            </p>
          </div>
          <div className="box box-neg">
            <h3 style={{ color: "#4ade80" }}>📌 La cuenta que debes memorizar</h3>
            <p style={{ color: "#d1d5db", marginTop: "2mm" }}>
              <strong style={{ color: "#fff" }}>1 hora B2B</strong> = 3.33 horas B2C.<br />
              1 negocio de 10 empleados = 33 agentes cumpliendo meta.<br /><br />
              <strong style={{ color: "#4ade80" }}>Ve primero por el negocio.
              Llena el resto con agentes.</strong>
            </p>
          </div>
        </div>

        {/* qué NO prometer */}
        <h2>11 · Qué NO prometer jamás</h2>
        <div className="box" style={{ marginBottom: "4mm" }}>
          <div className="cols-2">
            <div>
              <p style={{ display: "flex", gap: "2mm", marginBottom: "1.5mm" }}><span className="no">✘</span>Horas garantizadas. Solo se pagan minutos <em>aprobados</em> por control de calidad.</p>
              <p style={{ display: "flex", gap: "2mm", marginBottom: "1.5mm" }}><span className="no">✘</span>Pago por entrar al proyecto. No existe sueldo de incorporación.</p>
              <p style={{ display: "flex", gap: "2mm" }}><span className="no">✘</span>Que el video editado o grabado en vertical se paga. Se rechaza automáticamente.</p>
            </div>
            <div>
              <p style={{ display: "flex", gap: "2mm", marginBottom: "1.5mm" }}><span className="no">✘</span>Que el dinero del B2B va al empleado que graba. Va al 100% al dueño.</p>
              <p style={{ display: "flex", gap: "2mm", marginBottom: "1.5mm" }}><span className="no">✘</span>Que cualquier celular sirve. El hardware es filtro duro, sin excepciones.</p>
              <p style={{ display: "flex", gap: "2mm" }}><span className="no">✘</span>Que se puede grabar en la calle. Solo entornos de vivienda o empresa acordada.</p>
            </div>
          </div>
        </div>

        {/* cierre motivacional */}
        <div className="box box-neg">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <p className="label" style={{ color: "#9ca3af" }}>Por qué esto sí paga</p>
              <p style={{ color: "#d1d5db", marginTop: "2mm", maxWidth: "120mm" }}>
                Cada agente o negocio que cierras te paga <strong style={{ color: "#fff" }}>todos los meses</strong> mientras produce.
                No vendes una vez y listo: construyes una renta. 20 contactos al día,
                filtro duro, seguimiento sin parar y cuidado de tu cartera. Eso es todo.
              </p>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0, marginLeft: "6mm" }}>
              <p className="label" style={{ color: "#9ca3af" }}>Potencial cartera madura</p>
              <p className="big-num" style={{ color: "#4ade80", fontSize: "28pt" }}>$1,300</p>
              <p style={{ fontSize: "6.5pt", color: "#9ca3af" }}>/ mes · todos los meses</p>
            </div>
          </div>
        </div>

        {/* PIE PÁGINA 2 */}
        <div className="hr" style={{ marginTop: "5mm" }} />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <small>ByP Solutions · Confidencial · contacto@bypsolutionsbpo.com</small>
          <small>© 2025 ByP Solutions · Todos los derechos reservados</small>
        </div>
      </div>
      {/* ── FIN PÁGINA 2 ── */}

    </div>
  );
}
