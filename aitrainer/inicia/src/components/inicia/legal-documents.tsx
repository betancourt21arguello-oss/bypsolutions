export const CONDICIONES_DE_PAGO =
  "Los pagos se realizan mensualmente mediante Binance en USDT. Los agentes de Tier 3 pueden solicitar pagos quincenales; la solicitud no cambia la frecuencia hasta que ByP la confirme. Si tienes el headmount en comodato, el retiro mínimo es de 10 USDT.";

const DOCUMENTOS = [
  {
    id: "terminos",
    titulo: "Términos y condiciones",
    intro: "El programa de captura visual para IA es operado por ByP Solutions BPO, en Maracay, Venezuela. Estos términos se aplican a la postulación y a la participación en el programa.",
    secciones: [
      {
        titulo: "Registro y participación",
        texto: "Debes ser mayor de edad y proporcionar datos correctos y actualizados. Postularte no garantiza la admisión, la asignación de tareas, un nivel determinado ni un ingreso mínimo.",
      },
      {
        titulo: "Aprobación y tarifas",
        texto: "Solo se compensan los minutos aprobados conforme a los criterios del programa. Se aplica la tarifa vigente para tu nivel y tramo de horas aprobadas. Las cifras del simulador y los ejemplos del panel son estimaciones, no comprobantes de pago ni ingresos garantizados.",
      },
      {
        titulo: "Pagos y retiros",
        texto: CONDICIONES_DE_PAGO + " Mantén actualizado tu identificador de pago. ByP no necesita tu contraseña de Binance ni tus códigos de autenticación para pagarte.",
      },
      {
        titulo: "Equipo y capturas",
        texto: "Puedes usar tu equipo, comprarlo o solicitarlo en comodato si cumples los requisitos. Si se aprueba el comodato, la entrega, el uso y la devolución del headmount se rigen por el contrato correspondiente. Al grabar, sigue las reglas del Aviso de uso de video y datos.",
      },
    ],
  },
  {
    id: "privacidad",
    titulo: "Política de privacidad",
    intro: "ByP Solutions BPO, en Maracay, Venezuela, explica aquí qué datos se utilizan al postularte y participar en el programa.",
    secciones: [
      {
        titulo: "Datos que se tratan",
        texto: "Según la etapa del programa, podemos tratar datos de identidad y contacto, respuestas del cuestionario, información del equipo y de la cuenta del programa, datos del trámite de comodato, identificador de pago, horas y resultados de revisión, videos enviados y datos técnicos de navegación o atribución. Si pides hablar con un asesor, guardamos el nombre, teléfono y consulta que envíes en el formulario del chat para asignarte un contacto y preparar tu mensaje de WhatsApp.",
      },
      {
        titulo: "Para qué se usan",
        texto: "Usamos esos datos para gestionar postulaciones, verificar requisitos, habilitar cuentas, coordinar entregas, revisar capturas, calcular y tramitar pagos, atender consultas y mantener el servicio. El uso de las grabaciones se detalla en el Aviso de uso de video y datos.",
      },
      {
        titulo: "Quién puede recibirlos",
        texto: "Según la finalidad, pueden acceder el personal autorizado y los proveedores que intervienen en el registro, el alojamiento, la gestión y revisión de capturas, el envío del equipo, los pagos y la medición del sitio. También se pueden comunicar datos cuando exista una obligación legal. Algunos servicios pueden operar desde fuera de Venezuela.",
      },
      {
        titulo: "Conservación y solicitudes",
        texto: "El tiempo de conservación depende de la finalidad, del estado de la postulación y de las obligaciones aplicables. Puedes consultar por el tratamiento de tus datos o solicitar acceso, corrección o eliminación cuando corresponda. Para proteger tu información, ByP puede verificar tu identidad antes de atender la solicitud.",
      },
    ],
  },
  {
    id: "uso-video",
    titulo: "Aviso de uso de video y datos",
    intro: "Las grabaciones del programa se destinan a la recolección de datos para entrenar y evaluar sistemas de inteligencia artificial que analizan actividades visuales.",
    secciones: [
      {
        titulo: "Qué puedes grabar",
        texto: "Graba solo actividades autorizadas y encuadra tus manos y la tarea. No grabes rostros, menores de edad, personas ajenas a la tarea, documentos, pantallas con información personal, contraseñas, direcciones visibles ni contenido íntimo. Revisa el entorno y la grabación antes de enviarla.",
      },
      {
        titulo: "Cómo se procesan las capturas",
        texto: "El envío permite procesar las capturas para los fines del programa. Los videos y los datos derivados pueden revisarse mediante procesos automatizados y por personas autorizadas, y utilizarse para control de calidad, clasificación, entrenamiento y evaluación de IA. El envío no equivale a la aprobación ni genera un pago por sí solo.",
      },
      {
        titulo: "Si envías algo por error",
        texto: "No compartas públicamente el archivo. Reporta cuanto antes la captura e indica cómo identificarla, sin reenviar por WhatsApp documentos o imágenes que contengan datos sensibles.",
      },
    ],
  },
];

export function LegalDocuments({ onContact }: { onContact: () => void }) {
  return (
    <>
      {DOCUMENTOS.map(({ id, titulo, intro, secciones }) => (
        <article key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-titulo`} className="mt-10 hidden scroll-mt-8 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-relaxed text-slate-700 target:block sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id={`${id}-titulo`} className="text-xl font-bold text-slate-900">{titulo}</h2>
            <a href="#enlaces-legales" className="font-semibold text-sky-800 underline underline-offset-2">Cerrar documento</a>
          </div>
          <p className="mt-2">{intro}</p>
          {secciones.map(({ titulo, texto }) => (
            <section key={titulo} className="mt-4">
              <h3 className="font-bold text-slate-900">{titulo}</h3>
              <p className="mt-1">{texto}</p>
            </section>
          ))}
          <p className="mt-4 border-t border-slate-100 pt-3">
            Consultas: <button type="button" onClick={onContact} className="font-semibold text-sky-800 underline underline-offset-2">Chat de ByP Solutions BPO</button>.
          </p>
        </article>
      ))}
    </>
  );
}
