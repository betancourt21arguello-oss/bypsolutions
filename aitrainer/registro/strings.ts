// ============================================================
// Textos del formulario Tier 2 (/aitrainer/registro)
// ------------------------------------------------------------
// Los literales de la experiencia base se copian TAL CUAL de `I18N` en
// `aitrainer/apply/App.tsx` (pedido explicito: el formulario Tier 2 debe
// sentirse como una copia del de Tier 1). Los textos nuevos de esta app viven
// al final, en su propio bloque, para que se distingan de los heredados.
// ============================================================

export const I18N: Record<string, string> = {
  brand: "ByP Solutions",
  tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
  welcomeTitle: "¡Bienvenid@ a ByP Solutions!",
  welcomeSubtitle:
    "Estamos emocionados de que quieras formar parte de nuestra red élite de talento virtual.",
  dossierNote: "Ver el dossier completo del programa",
  cedulaTitle: "Cédula de identidad",
  cedulaIntro: "Inicia tu registro con tu número de cédula de identidad de Venezuela.",
  cedulaHello: "Hola",
  cedulaLabel: "Cédula de identidad",
  cedulaPh: "12345678",
  cedulaNationality: "Nacionalidad",
  cedulaVerify: "Continuar",
  cedulaVerifying: "Verificando…",
  cedulaTooShort: "La cédula tiene al menos 6 dígitos.",
  emailTitle: "¿Cuál es tu email?",
  emailIntro:
    "Usa el correo personal exacto con el que entrarás a la aplicación de Train Them AI: las horas se acreditan por ese correo.",
  emailLabel: "Correo electrónico",
  emailPh: "tu@correo.com",
  emailVerify: "Continuar",
  emailVerifying: "Verificando…",
  emailInvalid: "Escribe un correo válido.",
  emailTakenOtherCedula:
    "Ese correo ya está registrado con otra cédula. Contacta a tu supervisor para que lo revisen.",
  emailTakenSameCedula: "Ya está registrado con tu cédula. Continuamos.",
  emailFree: "Correo listo. Continuamos con tus datos.",
  deviceDisclaimerTitle: "Aviso de Dispositivo",
  deviceDisclaimerBody:
    "Este formulario debe ser llenado desde el dispositivo que usarás para el trabajo. ¿Estás ingresando desde el dispositivo que usarás para el trabajo?",
  deviceYesOption:
    "Si, estoy utilizando el dispositivo que planeo utilizar en mi jornada de trabajo.",
  deviceNoOption: "No, no estoy en el dispositivo de trabajo",
  deviceNotAdequate: "No estoy ingresando desde el dispositivo adecuado",
  deviceInvalid: "Este dispositivo no cumple con los requisitos (iPhone 12+, Galaxy S21+, Pixel 6+).",
  personalTitle: "Datos Personales",
  fullName: "Nombre y Apellido",
  fullNamePh: "ej. María Rodríguez",
  idNumber: "Cédula de Identidad",
  whatsapp: "Teléfono de Contacto",
  whatsappPh: "+58 414 555 1234",
  locationTitle: "Ubicación",
  estado: "Estado",
  estadoPh: "Selecciona tu estado",
  municipio: "Municipio",
  municipioPh: "Selecciona tu municipio",
  parroquia: "Parroquia",
  parroquiaPh: "Selecciona tu parroquia",
  environmentType: "Tipo de Entorno",
  domesticEnv: "Entorno Doméstico (Casa)",
  commercialEnv: "Entorno Comercial / Negocio",
  businessName: "Nombre y Rubro del Negocio",
  businessNamePh: "Ej: Tienda el Sol - Retail",
  zoomOfficeTitle: "Oficina de Retiro ZOOM",
  zoomOfficeInstruction:
    "Indica la oficina ZOOM donde retirarás tu equipo de grabación (head mount). Puedes escribirla o seleccionarla de la lista.",
  zoomOfficeModeWrite: "Escribe la oficina de ZOOM",
  zoomOfficeModeSelect: "Selecciona la oficina de Zoom",
  zoomOfficeLabel: "Escribe la oficina de ZOOM",
  zoomOfficePh: "Escribe la oficina ZOOM...",
  zoomOfficeSelectLabel: "Selecciona la oficina de Zoom",
  zoomOfficeSelectPh: "Selecciona tu oficina de Zoom",
  fieldRequired: "Este campo es obligatorio",
  invalidEmail: "Ingresa un correo válido",
  invalidWhatsapp:
    "Debe comenzar con +58 seguido con el número de teléfono (ej: +58 414 555 1234)",
  step: "Paso",
  of: "de",
  next: "Continuar",
  back: "Atrás",
  optional: "Opcional",
  saveAndContinue: "Continuar",

  // ----------------------------------------------------------
  // Textos nuevos del flujo Tier 2
  // ----------------------------------------------------------
  recruiterTitle: "Reclutador",
  recruiterIntro: "Detectamos tu supervisor desde el enlace de registro.",
  recruiterOk: "Te registras con",
  recruiterMissing:
    "Este enlace no tiene un reclutador válido. Pide a tu supervisor el enlace correcto.",
  headmountTitle: "Oficina ZOOM / Headmount",
  headmountIntro:
    "Elige cómo vas a trabajar. Si ya tienes tu headmount, no necesitas firmar el contrato de comodato.",
  headmountComodatoTitle: "Recibir headmount en comodato",
  headmountComodatoDetail:
    "Te enviamos el soporte de cabeza a la oficina Zoom más cercana. Debes firmar el contrato de comodato.",
  headmountPropioTitle: "Tengo ya mi headmount propio",
  headmountPropioDetail:
    "Ya cuento con el soporte de cabeza y no necesito que me envíen uno.",
  headmountPropioBadge: "Ya tiene headmount",
  agreementTitle:
    "Acuerdo de Participación, Cesión de Derechos, Confidencialidad y No Elusión",
  agreementIntro: "Lee el acuerdo completo y fírmalo para completar tu registro.",
  doneTitle: "¡Registro enviado!",
  doneMsg:
    "Tu registro quedó guardado. Estamos activando tu cuenta de Minute y tu acceso al equipo automáticamente; puedes cerrar el navegador. Tu supervisor {supervisor} verá tu incorporación y te dará las siguientes instrucciones.",
  doneDuplicateMsg:
    "Tu registro quedó guardado. Estamos activando tu cuenta de Minute y tu acceso al equipo automáticamente; puedes cerrar el navegador.",
  rosterErrorTitle: "Tu registro quedó guardado",
  rosterErrorMsg:
    "No pudimos agregarte al roster de Train Them AI. Vuelve a intentarlo; si el problema sigue, escríbele a tu reclutador.",
  rosterAnotherOrgTitle: "No pudimos agregar tu correo",
  rosterAnotherOrgMsg:
    "Ese correo ya está registrado en otra organización de Train Them AI. Escríbele a tu reclutador para resolverlo.",
  retry: "Reintentar",
};
