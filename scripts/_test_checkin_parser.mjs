/**
 * Banco de pruebas del lector de check-in de WhatsApp
 * (aitrainer/informediario/src/lib/checkin.ts).
 *
 * Por que existe: este parser es la UNICA pieza del portal que lee texto que
 * escribe una persona a mano, y por eso es la que se puede romper en silencio.
 * Si el grupo cambia una palabra ("Tiempo proyectado" -> "Tiempo estimado"), el
 * portal no falla: simplemente deja de detectar check-ins y el tablero se pinta
 * entero de rojo, que es el peor error posible en un informe de incidencias
 * (inventaria 71 incidencias que no ocurrieron).
 *
 * Los mensajes de abajo son los que entraron REALMENTE por el grupo el
 * 2026-09-29 (los dos formatos, con emojis y sin ellos), y los nombres del
 * equipo son los reales de public.equipo_empowerlink, incluidos los tres casos
 * que existen de verdad:
 *   - "Daymir Rojas"  -> el nombre completo tiene dos nombres y dos apellidos
 *   - "vanessa"       -> aparece en el SEGUNDO nombre, no en el primero
 *   - "Valentina"     -> tres personas distintas: tiene que quedar AMBIGUO
 *
 * Uso: node scripts/_test_checkin_parser.mjs
 */
import { buildSync } from "esbuild";

// El modulo se empaqueta con esbuild para que sus imports relativos
// (./fechas, ../types) se resuelvan, y se carga como data: URL. Mismo truco que
// scripts/_test_racha_daily.mjs.
const salida = buildSync({
  entryPoints: ["aitrainer/informediario/src/lib/checkin.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const mod = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

const {
  parsearYResolver,
  parsearCheckin,
  separarBloques,
  parsearFecha,
  parsearHoras,
  parsearTareas,
  esCheckin,
  resolverAgente,
} = mod;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const roster = (nombres) =>
  nombres.map((nombre) => ({
    nombre,
    supervisor: "Carian Silvera",
    suppervisot_id: null,
    estado: "activo",
    head_mount: "entregado",
    elegible: true,
    motivo_exclusion: null,
    whatsapp: null,
    correo_institucional: null,
    participante_id: null,
    buzon_creado: true,
    clave_lista: true,
    que_falta: null,
    horas_aprobadas: "0",
    no_aprobadas: "0",
    prev_month: null,
    updated_at: null,
  }));

const EQUIPO = roster([
  "Daymir Gabriela Rojas Ceballos",
  "Maite Lorena Chacon Macias",
  "Liliana Vanessa Castro Pereira",
  "Alejandra Valentina Rojas Cumana",
  "Dugleny Valentina Verenzuela Navas",
  "Anyelina Valentina De Sousa Eduardo",
  "Florimelda Sánchez Sanchez",
  "Siulangel D'alto",
  "Albany Sofia Acosta Ramos",
  "Brandy Yuleixy Cudris Alvarez",
]);

// ---------------------------------------------------------------------------
// 1. El pegado COMPLETO del grupo, tal cual llego el 2026-09-29: los dos
//    formatos mezclados en el mismo bloque, que es el caso dificil.
// ---------------------------------------------------------------------------
const PEGADO = `[8:08 a. m., 29/9/2026] Daniela Páez: 🟢 CHECK-IN | LOTE POV

👤 Recolector: Daymir Rojas
📅 Fecha: 29 de septiembre 2026
🕐 Hora de inicio: 11am
⏱️ Tiempo proyectado: 4 horas 
🥇 Tareas proyectadas:  6 tareas
[8:17 a. m., 29/9/2026] Carian: 🟢 CHECK-IN | LOTE POV

👤 Recolector: Maite
📅 Fecha: 29/09/2026
🕐 Hora de inicio: 7:40am
⏱️ Tiempo proyectado: 4hrs
🥇 Tareas proyectadas: 5
[8:17 a. m., 29/9/2026] Carian: 🟢 CHECK-IN | LOTE POV

👤 Recolector: vanessa
📅 Fecha: 29/09/26
🕐 Hora de inicio: 9am
⏱️ Tiempo proyectado: 3h
🥇 Tareas proyectadas: 5
[8:17 a. m., 29/9/2026] Carian: 🟢 CHECK-IN | LOTE POV

👤 Recolector: Valentina
📅 Fecha: 29/09/26
🕐 Hora de inicio: 10am
⏱️ Tiempo proyectado: 3h
🥇 Tareas proyectadas: 5
[8:17 a. m., 29/9/2026] Carian: Check in lote pov
Recolector florimelda
Fecha 29/10/2026
Hora de inicio 7:30
Tiempo proyectado 3 horas
Tareas proyectadas. 6
[8:17 a. m., 29/9/2026] Carian: 🟢 CHECK-IN | LOTE POV

👤 Recolector: Siulangel
📅 Fecha: 29/09/2026
🕐 Hora de inicio: 9:30 
⏱️ Tiempo proyectado: 2 horas
🥇 Tareas proyectadas: 3`;

const r = parsearYResolver(PEGADO, EQUIPO);
const porNombre = (n) => r.checkins.find((c) => c.agente === n);
const porRaw = (n) => r.checkins.find((c) => c.recolector === n);

ok("bloque: detecta los 6 check-in del pegado", r.checkins.length === 6, `detectados=${r.checkins.length}`);
ok("bloque: no inventa bloques de charla", r.otros === 0, `otros=${r.otros}`);

// --- Formato A: con emojis, dos puntos y fecha larga ------------------------
const daymir = porNombre("Daymir Gabriela Rojas Ceballos");
ok("A: vincula 'Daymir Rojas' al nombre completo", Boolean(daymir), daymir?.agente ?? "(sin match)");
ok("A: hora de inicio '11am'", daymir?.horaInicio === "11am", String(daymir?.horaInicio));
ok("A: tiempo proyectado '4 horas' = 4", daymir?.horasProyectadas === 4, String(daymir?.horasProyectadas));
ok("A: tareas ' 6 tareas' = 6", daymir?.tareasProyectadas === 6, String(daymir?.tareasProyectadas));
ok("A: fecha '29 de septiembre 2026'", daymir?.fechaDeclarada === "2026-09-29", String(daymir?.fechaDeclarada));
ok("A: guarda el remitente del mensaje", daymir?.remitente === "Daniela Páez", String(daymir?.remitente));
ok("A: sin campos faltantes", daymir?.faltantes.length === 0, JSON.stringify(daymir?.faltantes));

// --- Formato B: sin emojis, sin dos puntos, separador con punto -------------
const flor = porNombre("Florimelda Sánchez Sanchez");
ok("B: vincula 'florimelda' al nombre canonico", Boolean(flor), flor?.agente ?? "(sin match)");
ok("B: hora '7:30'", flor?.horaInicio === "7:30", String(flor?.horaInicio));
ok("B: tiempo '3 horas' = 3", flor?.horasProyectadas === 3, String(flor?.horasProyectadas));
ok("B: 'Tareas proyectadas. 6' = 6 (separador punto)", flor?.tareasProyectadas === 6, String(flor?.tareasProyectadas));
ok(
  "B: la fecha rara del mensaje (29/10) se conserva para poder avisar",
  flor?.fechaDeclarada === "2026-10-29",
  String(flor?.fechaDeclarada)
);

// --- Nombres cortos y de segundo nombre -------------------------------------
const maite = porNombre("Maite Lorena Chacon Macias");
ok("nombre: 'Maite' (nombre de pila)", Boolean(maite), maite?.agente ?? "(sin match)");
ok("nombre: '4hrs' = 4", maite?.horasProyectadas === 4, String(maite?.horasProyectadas));

const van = porNombre("Liliana Vanessa Castro Pereira");
ok("nombre: 'vanessa' (esta en el SEGUNDO nombre)", Boolean(van), van?.agente ?? "(sin match)");
ok("nombre: '3h' = 3", van?.horasProyectadas === 3, String(van?.horasProyectadas));

const siu = porNombre("Siulangel D'alto");
ok("nombre: 'Siulangel' (apellido con apostrofo)", Boolean(siu), siu?.agente ?? "(sin match)");
ok("nombre: '9:30 ' con espacio sobrante -> '9:30'", siu?.horaInicio === "9:30", JSON.stringify(siu?.horaInicio));

// --- El candado: no adivinar con nombres ambiguos ---------------------------
const val = porRaw("Valentina");
ok("ambiguo: 'Valentina' NO se vincula solo", val?.estado === "ambiguo", String(val?.estado));
ok("ambiguo: deja al agente en null", val?.agente === null, String(val?.agente));
ok(
  "ambiguo: lista las 3 candidatas reales",
  val?.candidatos.length === 3,
  `${val?.candidatos.length} -> ${(val?.candidatos ?? []).join(" | ")}`
);
ok(
  "ambiguo: 'valentina rojas' SI resuelve (subconjunto de palabras)",
  resolverAgente("valentina rojas", EQUIPO).agente === "Alejandra Valentina Rojas Cumana",
  String(resolverAgente("valentina rojas", EQUIPO).agente)
);
ok("ambiguo: se cuenta como sin vincular", r.sinVincular === 1, `sinVincular=${r.sinVincular}`);


// ---------------------------------------------------------------------------
// 2. Campos sueltos: fechas, horas y tareas escritas de mil maneras.
// ---------------------------------------------------------------------------
ok("fecha: '29 de septiembre 2026'", parsearFecha("29 de septiembre 2026") === "2026-09-29");
ok("fecha: '29 de septiembre de 2026'", parsearFecha("29 de septiembre de 2026") === "2026-09-29");
ok("fecha: '29/09/2026'", parsearFecha("29/09/2026") === "2026-09-29");
ok("fecha: '29/9/26' (anio de 2 digitos)", parsearFecha("29/9/26") === "2026-09-29");
ok("fecha: '2026-09-29'", parsearFecha("2026-09-29") === "2026-09-29");
ok("fecha: texto basura -> null", parsearFecha("manana") === null);

ok("horas: '4 horas' = 4", parsearHoras("4 horas") === 4);
ok("horas: '4hrs' = 4", parsearHoras("4hrs") === 4);
ok("horas: '3h' = 3", parsearHoras("3h") === 3);
ok("horas: '2 HORAS' = 2", parsearHoras("2 HORAS") === 2);
ok("horas: '4 horas y media' = 4.5", parsearHoras("4 horas y media") === 4.5);
ok("horas: '2,5 horas' (coma decimal) = 2.5", parsearHoras("2,5 horas") === 2.5);
ok("horas: '30 horas' fuera de rango -> null", parsearHoras("30 horas") === null);
ok("horas: sin numero -> null", parsearHoras("toda la tarde") === null);

ok("tareas: '6 tareas' = 6", parsearTareas("6 tareas") === 6);
ok("tareas: '5' = 5", parsearTareas("5") === 5);
ok("tareas: 'ninguna' -> null", parsearTareas("ninguna") === null);

// ---------------------------------------------------------------------------
// 3. Otras cabeceras de WhatsApp (Web y 24h). El grupo se lee desde todos los
//    clientes y cada uno copia la fecha/hora en otro orden.
// ---------------------------------------------------------------------------
const WEB = `29/9/2026, 8:08 a. m. - Daniela Páez: 🟢 CHECK-IN | LOTE POV
👤 Recolector: Albany
📅 Fecha: 29/09/2026
🕐 Hora de inicio: 8am
⏱️ Tiempo proyectado: 5 horas
🥇 Tareas proyectadas: 8`;

const rWeb = parsearYResolver(WEB, EQUIPO);
ok("cabecera Web: detecta 1 check-in", rWeb.checkins.length === 1, `detectados=${rWeb.checkins.length}`);
ok(
  "cabecera Web: vincula 'Albany' por el nombre de pila",
  rWeb.checkins[0]?.agente === "Albany Sofia Acosta Ramos",
  String(rWeb.checkins[0]?.agente)
);
ok(
  "cabecera Web: hora del mensaje capturada",
  rWeb.checkins[0]?.horaMensaje === "8:08 a. m.",
  String(rWeb.checkins[0]?.horaMensaje)
);

const V24 = `[08:17, 29/09/2026] Carian: Check in lote pov
Recolector Brandy
Fecha 29/09/2026
Hora de inicio 9
Tiempo proyectado 5 horas
Tareas proyectadas 9`;

const r24 = parsearYResolver(V24, EQUIPO);
ok("cabecera 24h: detecta el check-in", r24.checkins.length === 1, `detectados=${r24.checkins.length}`);
ok(
  "cabecera 24h: vincula 'Brandy'",
  r24.checkins[0]?.agente === "Brandy Yuleixy Cudris Alvarez",
  String(r24.checkins[0]?.agente)
);
ok(
  "cabecera 24h: 'Hora de inicio 9' se conserva",
  r24.checkins[0]?.horaInicio === "9",
  String(r24.checkins[0]?.horaInicio)
);

// ---------------------------------------------------------------------------
// 4. Pegar UN SOLO mensaje, sin cabecera (copiar y pegar desde el chat).
// ---------------------------------------------------------------------------
const SUELTO = `👤 Recolector: Maite
📅 Fecha: 29/09/2026
🕐 Hora de inicio: 7:40am
⏱️ Tiempo proyectado: 4 horas
🥇 Tareas proyectadas: 5`;

const rSuelto = parsearYResolver(SUELTO, EQUIPO);
ok("sin cabecera: se lee igual", rSuelto.checkins.length === 1, `detectados=${rSuelto.checkins.length}`);
ok(
  "sin cabecera: resuelve el agente",
  rSuelto.checkins[0]?.agente === "Maite Lorena Chacon Macias",
  String(rSuelto.checkins[0]?.agente)
);


// ---------------------------------------------------------------------------
// 4bis. PEGADO MULTIPLE SIN CABECERA EN CADA MENSAJE (el bug reportado).
//
//   El pegado de UN mensaje no tiene cabecera, y eso esta bien: se lee igual.
//   El problema es cuando se pegan VARIOS y solo el primero trae la linea
//   "[5:30 a. m., 2/10/2026] Carian:", o ninguno la trae. El separador por
//   cabecera se caia y los N mensajes se leian como UNO solo: el parser sacaba
//   un unico "Recolector" y los otros N-1 desaparecian sin avisar. Pegado un
//   bloque de 6, el portal decia "1 detectado".
//
//   Por eso el corte es por cuatro fronteras y no solo por cabecera. Todas las
//   formas siguientes tienen que dar los mismos check-ins.
// ---------------------------------------------------------------------------

const SIN_CABECERA = `Check in lote pov
Recolector florimelda
Fecha 29/10/2026
Hora de inicio 7:30
Tiempo proyectado 3 horas
Tareas proyectadas. 6
Check in lote pov
Recolector Daymir
Fecha 29/10/2026
Hora de inicio 11am
Tiempo proyectado 4 horas
Tareas proyectadas. 6 tareas`;

const rSC = parsearYResolver(SIN_CABECERA, EQUIPO);
ok("multiple sin cabecera: detecta los 2 (antes: 1)", rSC.checkins.length === 2, `detectados=${rSC.checkins.length}`);
ok(
  "multiple sin cabecera: cada mensaje con SU recolector",
  rSC.checkins.map((c) => c.recolector).sort().join(",") === "Daymir,florimelda",
  rSC.checkins.map((c) => c.recolector).sort().join(",")
);
ok(
  "multiple sin cabecera: el 2do trae sus propias horas (no las del 1ro)",
  rSC.checkins.find((c) => c.recolector === "Daymir")?.horasProyectadas === 4,
  String(rSC.checkins.find((c) => c.recolector === "Daymir")?.horasProyectadas)
);
ok("multiple sin cabecera: no inventa charla", rSC.otros === 0, `otros=${rSC.otros}`);

// Cabecera solo en el PRIMER mensaje: el caso mas frecuente, porque el
// supervisor selecciona desde la primera linea del chat hasta el final.
const CABECERA_SOLO_PRIMERO = `[5:30 a. m., 2/10/2026] Carian: 🟢 CHECK-IN | LOTE POV

👤 Recolector: Maite
📅 Fecha: 02/10/2026
🕐 Hora de inicio: 8:30am
⏱️ Tiempo proyectado: 2,5hrs
🥇 Tareas proyectadas: 4
🟢 CHECK-IN | LOTE POV

👤 Recolector: vanessa
📅 Fecha: 02/10/2026
🕐 Hora de inicio: 12pm
⏱️ Tiempo proyectado: 3hrs
🥇 Tareas proyectadas: 4`;

const rCP = parsearYResolver(CABECERA_SOLO_PRIMERO, EQUIPO);
ok("cabecera en el 1ro: detecta los 2 (antes: 1)", rCP.checkins.length === 2, `detectados=${rCP.checkins.length}`);
ok(
  "cabecera en el 1ro: el 2do mensaje trae sus propias horas",
  rCP.checkins.find((c) => c.recolector === "vanessa")?.horasProyectadas === 3,
  String(rCP.checkins.find((c) => c.recolector === "vanessa")?.horasProyectadas)
);


// El bloque REAL que reporto el supervisor, sin cabeceras: 4 mensajes con
// CHECK-IN y CHECK-OUT, y las horas escritas de varias formas ("4hrs", "4h").
const PEGADO_REAL = `🟢 CHECK-IN | LOTE POV
👤 Recolector: Valentina
📅 Fecha: 02/10/2026
🕐 Hora de inicio: 8:30am
⏱️ Tiempo proyectado: 4hrs
🥇 Tareas proyectadas: 5
🔴 CHECK-OUT | LOTE POV
👤 Recolector: Maite
📅 Fecha: 01/10/2026
🕐 Hora de finalización: 11:00 pm
⏱️ Tiempo total invertido: 2 horas
🎥 Tiempo grabado en Minute: 1,9 hrs
✅ Tareas realizadas: hacer la cama y recoger juguetes o ropa
📤 Estado de la carga: subido
⚠️ Incidencias:
🟢 CHECK-IN | LOTE POV
👤 Recolector: vanessa
📅 Fecha: 02/10/2026
🕐 Hora de inicio: 12pm
⏱️ Tiempo proyectado: 3hrs
🥇 Tareas proyectadas: 4
🟢 CHECK-IN | LOTE POV
👤 Recolector: Daymir
🕐 Hora de inicio: 7:30 am
⏱️ Tiempo proyectado: 4h
🥇 Tareas proyectadas: 6`;

const rReal = parsearYResolver(PEGADO_REAL, EQUIPO);
ok("bloque real: los 4 mensajes (antes: 1)", rReal.checkins.length === 4, `detectados=${rReal.checkins.length}`);
ok("bloque real: ninguna charla inventada", rReal.otros === 0, `otros=${rReal.otros}`);
ok(
  "bloque real: cada uno con su recolector y sus horas",
  rReal.checkins.map((c) => `${c.recolector}=${c.horasProyectadas}`).sort().join(" | ") ===
    "Daymir=4 | Maite=null | Valentina=4 | vanessa=3",
  rReal.checkins.map((c) => `${c.recolector}=${c.horasProyectadas}`).sort().join(" | ")
);

// --- El corte por linea en blanco NO puede partir un check-in --------------
// El grupo mete lineas en blanco donde le da la gana. Si un blanco cortara
// siempre, "Recolector" se separaria de sus horas y la fila saldria vacia.
const BLANCO_DENTRO = `👤 Recolector: Maite
📅 Fecha: 29/09/2026

🕐 Hora de inicio: 7:40am
⏱️ Tiempo proyectado: 4 horas
🥇 Tareas proyectadas: 5`;

const rBD = parsearYResolver(BLANCO_DENTRO, EQUIPO);
ok("blanco interno: NO parte el check-in", rBD.checkins.length === 1, `detectados=${rBD.checkins.length}`);
ok(
  "blanco interno: conserva las horas de abajo del blanco",
  rBD.checkins[0]?.horasProyectadas === 4,
  String(rBD.checkins[0]?.horasProyectadas)
);

// --- La charla que menciona "check-in" no puede partir el pegado ------------
// Si el detector de banner fuera un "test" laxo, este mensaje abriria un
// bloque vacio en medio del check-in de Maite y se perderian sus horas.
const CH_TARDE = `[8:10 a. m., 29/9/2026] Carian: Recuerden todos mandar su check-in temprano porfa
[8:12 a. m., 29/9/2026] Carian: Check in lote pov
Recolector Maite
Hora de inicio 7:40am
Tiempo proyectado 4 horas
Tareas proyectadas 5`;

const rCT = parsearYResolver(CH_TARDE, EQUIPO);
ok("charla con 'check-in': cuenta como charla, no corta el pegado", rCT.otros === 1, `otros=${rCT.otros}`);
ok("charla con 'check-in': el check-in de al lado sigue completo", rCT.checkins[0]?.horasProyectadas === 4, String(rCT.checkins[0]?.horasProyectadas));

// ---------------------------------------------------------------------------
// 4ter. CHECK-OUT: el grupo tambien manda salidas y NO son una proyeccion.
//
//   Un check-out dice "sali a las 11 y llevaba 2 horas", no "iba a trabajar 4".
//   Si se tratara como check-in, el upsert guardaria horas_proyectadas = NULL
//   para alguien que SI declaro, y el % de cumplimiento del dia caeria por un
//   dato que existe. En el pegado real de arriba hay uno.
// ---------------------------------------------------------------------------
const filaSalida = rReal.checkins.find((c) => c.esCheckOut);
ok("check-out: se detecta el mensaje de salida", Boolean(filaSalida), rReal.checkins.map((c) => c.recolector).join(","));
ok("check-out: el de salida es Maite", filaSalida?.recolector === "Maite", String(filaSalida?.recolector));
ok(
  "check-out: no se marca 'tiempo proyectado' como faltante",
  filaSalida?.faltantes.length === 1 && filaSalida.faltantes[0] === "hora de inicio",
  JSON.stringify(filaSalida?.faltantes)
);
ok("check-out: se cuenta aparte", rReal.checkOuts === 1, `checkOuts=${rReal.checkOuts}`);

// Si la MISMA persona manda entrada y salida, gana la entrada: su proyeccion
// existe y no se puede perder.
const ENTRADA_Y_SALIDA = `Check in lote pov
Recolector Maite
Hora de inicio 7:40am
Tiempo proyectado 4 horas
Tareas proyectadas 5
Check out lote pov
Recolector Maite
Hora de finalización 12:00 pm
Tiempo total invertido 4 horas`;

const rEYS = parsearYResolver(ENTRADA_Y_SALIDA, EQUIPO);
ok("entrada+salida: queda UNA fila", rEYS.checkins.length === 1, `filas=${rEYS.checkins.length}`);
ok("entrada+salida: gana la ENTRADA, no se pierde la proyeccion", rEYS.checkins[0]?.horasProyectadas === 4, String(rEYS.checkins[0]?.horasProyectadas));
ok("entrada+salida: la fila no se marca como salida", rEYS.checkins[0]?.esCheckOut === false, String(rEYS.checkins[0]?.esCheckOut));
ok("entrada+salida: se cuenta como reenvio", rEYS.duplicados === 1, `duplicados=${rEYS.duplicados}`);


// ---------------------------------------------------------------------------
// 5. Duplicados: el mismo agente reenvia el check-in corregido. Gana el ULTIMO
//    y se avisa cuantos hubo, para no registrar dos veces a la misma persona.
// ---------------------------------------------------------------------------
const DUPLICADO = `[8:10 a. m., 29/9/2026] Carian: Check in lote pov
Recolector Maite
Fecha 29/09/2026
Hora de inicio 7:40am
Tiempo proyectado 3 horas
Tareas proyectadas 4
[8:55 a. m., 29/9/2026] Carian: Check in lote pov (corrijo)
Recolector Maite
Fecha 29/09/2026
Hora de inicio 7:40am
Tiempo proyectado 5 horas
Tareas proyectadas 7`;

const rDup = parsearYResolver(DUPLICADO, EQUIPO);
ok("duplicado: queda UNA sola fila del agente", rDup.checkins.length === 1, `filas=${rDup.checkins.length}`);
ok("duplicado: se cuenta 1 reenvio", rDup.duplicados === 1, `duplicados=${rDup.duplicados}`);
ok("duplicado: gana el ultimo (5 horas)", rDup.checkins[0]?.horasProyectadas === 5, String(rDup.checkins[0]?.horasProyectadas));
ok("duplicado: gana el ultimo (7 tareas)", rDup.checkins[0]?.tareasProyectadas === 7, String(rDup.checkins[0]?.tareasProyectadas));

// ---------------------------------------------------------------------------
// 6. Check-in incompleto: falta el tiempo proyectado. Se guarda marcando el
//    campo que falta, porque sabe quien es y el resto del dato sirve.
// ---------------------------------------------------------------------------
const INCOMPLETO = `[8:20 a. m., 29/9/2026] Carian: Check in lote pov
Recolector vanessa
Fecha 29/09/2026
Hora de inicio 9am
Tareas proyectadas 4`;

const rInc = parsearYResolver(INCOMPLETO, EQUIPO);
ok(
  "incompleto: se detecta y se vincula",
  rInc.checkins.length === 1 && rInc.checkins[0].agente === "Liliana Vanessa Castro Pereira"
);
ok(
  "incompleto: marca 'tiempo proyectado' como faltante",
  rInc.checkins[0]?.faltantes.includes("tiempo proyectado"),
  JSON.stringify(rInc.checkins[0]?.faltantes)
);
ok("incompleto: horasProyectadas queda null", rInc.checkins[0]?.horasProyectadas === null, String(rInc.checkins[0]?.horasProyectadas));
ok("incompleto: se cuenta como incompleto", rInc.incompletos === 1, `incompletos=${rInc.incompletos}`);

// ---------------------------------------------------------------------------
// 7. Ruido del grupo: la charla NO puede entrar como check-in (inventaria
//    incidencias falsas) pero TAMPOCO se puede perder en silencio: se cuenta.
// ---------------------------------------------------------------------------
const RUIDO = `[7:55 a. m., 29/9/2026] Carian: Buenos dias equipo, hoy arrancamos con el lote POV
[8:02 a. m., 29/9/2026] Daniela Páez: Listo, ya cargue la lista
[8:17 a. m., 29/9/2026] Carian: Check in lote pov
Recolector Maite
Fecha 29/09/2026
Hora de inicio 7:40am
Tiempo proyectado 4 horas
Tareas proyectadas 5`;

const rRuido = parsearYResolver(RUIDO, EQUIPO);
ok("ruido: solo 1 de los 3 mensajes es check-in", rRuido.checkins.length === 1, `checkins=${rRuido.checkins.length}`);
ok("ruido: los otros 2 se cuentan como charla", rRuido.otros === 2, `otros=${rRuido.otros}`);
ok("ruido: 'Buenos dias equipo...' no es check-in", esCheckin("Buenos dias equipo, hoy arrancamos con el lote POV") === false);
ok("ruido: 'CHECK-IN | LOTE POV' si es check-in", esCheckin("CHECK-IN | LOTE POV") === true);
ok("ruido: 'check in lote pov' si es check-in", esCheckin("Check in lote pov") === true);

// ---------------------------------------------------------------------------
// 8. Nombre que no esta en el equipo: no se inventa nada.
// ---------------------------------------------------------------------------
const FANTASMA = `[8:20 a. m., 29/9/2026] Carian: Check in lote pov
Recolector Fulano de Tal
Fecha 29/09/2026
Hora de inicio 9am
Tiempo proyectado 5 horas
Tareas proyectadas 4`;

const rFan = parsearYResolver(FANTASMA, EQUIPO);
ok("desconocido: no se vincula", rFan.checkins[0]?.estado === "desconocido", String(rFan.checkins[0]?.estado));
ok("desconocido: agente null", rFan.checkins[0]?.agente === null, String(rFan.checkins[0]?.agente));
ok("desconocido: cuenta como sin vincular", rFan.sinVincular === 1, `sinVincular=${rFan.sinVincular}`);

// ---------------------------------------------------------------------------
// 9. Un pegado vacio o basura no puede explotar ni devolver basura.
// ---------------------------------------------------------------------------
ok("vacio: 0 check-ins", parsearYResolver("", EQUIPO).checkins.length === 0);
ok("vacio: 0 bloques", separarBloques("").length === 0);
ok("basura: 0 check-ins", parsearYResolver("asdasd\nqwqwe\n123", EQUIPO).checkins.length === 0);
ok(
  "CRLF: se acepta el pegado de Windows",
  separarBloques("[8:08 a. m., 29/9/2026] Carian: hola\r\nlinea 2").length === 1
);

// ---------------------------------------------------------------------------
// 10. Paridad con el SQL.
//     public._informe_agente_canonico() aplica los MISMOS 5 niveles. Si esta
//     lista cambia, hay que mover los dos lados: si divergieran, el portal
//     diria "vincule 6" y la base rechazaria una fila al guardar.
// ---------------------------------------------------------------------------
const ESPERADO_EN_SQL = [
  ["Daymir Rojas", "Daymir Gabriela Rojas Ceballos"],
  ["vanessa", "Liliana Vanessa Castro Pereira"],
  ["Maite", "Maite Lorena Chacon Macias"],
  ["florimelda", "Florimelda Sánchez Sanchez"],
  ["Siulangel", "Siulangel D'alto"],
  ["valentina rojas", "Alejandra Valentina Rojas Cumana"],
  ["Valentina", null],
  ["Fulano de Tal", null],
];
for (const [entrada, esperado] of ESPERADO_EN_SQL) {
  const res = resolverAgente(entrada, EQUIPO);
  ok(
    `paridad SQL: '${entrada}' -> ${esperado ?? "(ambiguo/desconocido)"}`,
    (res.agente ?? null) === esperado,
    String(res.agente)
  );
}

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);

