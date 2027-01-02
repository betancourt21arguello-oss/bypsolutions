"use client";

import { useState, type ReactNode } from "react";
import { choiceDetectado, etiquetaChoice, fraseChoice, tituloBloqueo } from "@/lib/device-check";
import { contratoComodato } from "@/lib/comodato-contract";
import { contratoConDatos } from "@/lib/firma-contrato";
import {
  CAMINO_META,
  CICLO_PAGO,
  codigoHeadmountValido,
  COMODATO_MIN_HORAS,
  HEADMOUNT_LEGENDARIO,
  normalizarCodigoHeadmount,
  reglaCamino,
  strikerPago,
  STRIKER_BOVEDA,
  TEXTO_PAGO,
  type Camino,
  type HeadmountLab,
} from "@/lib/rules";
import { horasDeRango, ruteoPostConversion, type PrioridadRuta, type RangoHoras } from "@/lib/lab-3d-flow";
import { atributos, bovedaVista, misionesAgrupadas, simularGanancias, tarifasVisibles } from "@/lib/rpg-logic";
import {
  ACTIVIDADES_COTIDIANAS,
  CIUDADES_VENEZUELA,
  DIAS_POR_SEMANA,
  ETIQUETA_RANGO,
  HORAS_POR_DIA,
  OPCION_FUERA,
  OPCIONES_HOGAR,
  OPCIONES_INTERNET,
  type DiasPorSemana,
  type HorasPorDia,
} from "@/lib/survey-questions";
import { caminoUi, PASTEL } from "@/lib/ui-tokens";
import SignaturePad from "./signature-pad";
import { TURNSTILE_ENABLED, Turnstile } from "./turnstile";
import type { LabController } from "./lab-types";
import { ActionBar, ChoiceButton, Field, GhostButton, Note, PanelShell, PrimaryButton, Stat } from "./primitives";

const usd = (n: number) => `$${n.toFixed(2)}`;
const URL_COMERCIAL = "https://bypsolutionsbpo.com/aitrainer/gana-con-ia/";
const CLAVE_REQUISITOS = [
  { id: "largo", texto: "Mínimo 8 caracteres", cumple: (p: string) => p.length >= 8 },
  { id: "mayuscula", texto: "Una letra mayúscula (A-Z)", cumple: (p: string) => /[A-Z]/.test(p) },
  { id: "minuscula", texto: "Una letra minúscula (a-z)", cumple: (p: string) => /[a-z]/.test(p) },
  { id: "numero", texto: "Un número (0-9)", cumple: (p: string) => /\d/.test(p) },
  { id: "sin_espacios", texto: "Sin espacios", cumple: (p: string) => !/\s/.test(p) },
];

const maxBirthDate = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type ConEscena = { escena?: ReactNode; sceneLabel?: string };

/* -------------------------------------------------------------------------- */
/* Portal de acceso                                                            */
/* -------------------------------------------------------------------------- */

export function GatePanel({ l, escena, sceneLabel }: { l: LabController } & ConEscena) {
  if (l.gatePaso === "bloqueado") {
    const motivo =
      l.bloqueoGatePaso === "edad"
        ? "El programa es solo para mayores de 18 años. Gracias por tu interés."
        : l.bloqueoGatePaso === "residencia"
          ? "Por ahora el programa está disponible para personas que viven en Venezuela."
          : "Para subir los videos hace falta fibra óptica en casa. Puedes volver cuando la tengas.";
    return (
      <PanelShell step="Acceso" title="Todavía no podemos continuar" scene={escena} sceneLabel={sceneLabel}>
        <Note tone="warn" live>{motivo}</Note>
        <p className="text-[0.88rem] leading-relaxed text-[var(--tinta-suave)]">
          Puedes corregir tu respuesta anterior para continuar.
        </p>
        <ActionBar>
          <PrimaryButton
            onClick={() => {
              l.setGatePaso(l.bloqueoGatePaso ?? "equipo");
              l.setBloqueoGatePaso(null);
            }}
          >
            Corregir mi respuesta
          </PrimaryButton>
        </ActionBar>
      </PanelShell>
    );
  }

  if (l.gatePaso === "abierto") {
    return (
      <PanelShell step="Acceso · listo" title="Todo listo para empezar" scene={escena} sceneLabel={sceneLabel}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {["Equipo compatible verificado", "Mayor de 18 años", "Vives en Venezuela", "Fibra óptica en casa"].map(
            (item) => (
              <div key={item} className="card-soft flex items-center gap-2.5 px-3.5 py-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#dff0e8] text-[11px] font-bold text-[#0f6b51]">
                  ✓
                </span>
                <span className="text-[0.88rem] text-[var(--tinta)]">{item}</span>
              </div>
            ),
          )}
        </div>
        <Note tone="info">
          Ahora unas preguntas cortas sobre tu día a día. Con eso armamos tu perfil y te mostramos tu ruta.
        </Note>
        <ActionBar>
          <PrimaryButton onClick={() => l.setPaso("calibracion")}>Continuar</PrimaryButton>
        </ActionBar>
      </PanelShell>
    );
  }

  return (
    <>
      {l.gatePaso === "equipo" && (
        <PanelShell
          step="Acceso · 1 de 4"
          title="¿Con qué celular vas a grabar?"
          subtitle="Insertamos el chip de tu terminal en la unidad. Solo avanzamos si la verificación coincide con este dispositivo."
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <div className="grid gap-2.5">
            {(["iphone", "samsung", "pixel"] as const).map((marca) => (
              <ChoiceButton
                key={marca}
                label={etiquetaChoice(marca)}
                detail={
                  marca === "iphone"
                    ? "iPhone 12 o superior."
                    : marca === "samsung"
                      ? "Galaxy S21 en adelante."
                      : "Pixel 6 en adelante."
                }
                selected={l.equipo === marca}
                disabled={l.verificandoEquipo}
                onClick={() => l.elegirEquipo(marca)}
              />
            ))}
          </div>
          {!l.equipoValidado && (
            <Note tone="info" live={l.verificandoEquipo}>
              {l.verificandoEquipo
                ? "Verificando tu equipo…"
                : "Toca tu modelo y se verifica solo: no hay que insertar ningún chip."}
            </Note>
          )}
          {l.deviceError && (
            <Note tone="error" live>
              {l.deviceError}
              <br />
              Abre este enlace desde tu celular compatible para completar la verificación.
            </Note>
          )}
          {l.equipoValidado && (
            <Note tone="success" live>
              Chip de {etiquetaChoice(l.equipo!)} verificado en este dispositivo.
            </Note>
          )}
        </PanelShell>
      )}

      {l.gatePaso === "equipo_error" && (() => {
        const detectado = l.deteccion ? choiceDetectado(l.deteccion) : null;
        const titulo = l.equipoVeredicto ? tituloBloqueo(l.equipoVeredicto) : "No pudimos verificar tu equipo";
        return (
          <PanelShell
            step="Acceso · 1 de 4"
            title={titulo}
            subtitle="Ajusta la selección y vuelve a intentarlo, o confirma el equipo desde el que estás entrando."
            scene={escena}
            sceneLabel={sceneLabel}
          >
            <Note tone="error" live>{l.deviceError}</Note>
            {detectado && (
              <ActionBar>
                <PrimaryButton onClick={() => l.confirmarEquipoDetectado(detectado)} disabled={l.verificandoEquipo}>
                  {l.verificandoEquipo ? "Verificando..." : `Confirmar que estoy desde ${fraseChoice(detectado)}`}
                </PrimaryButton>
              </ActionBar>
            )}
            <ActionBar>
              <GhostButton onClick={l.volverAElegirEquipo} disabled={l.verificandoEquipo}>
                Elegir otro modelo
              </GhostButton>
            </ActionBar>
          </PanelShell>
        );
      })()}

      {l.gatePaso === "edad" && (
        <PanelShell
          step="Acceso · 2 de 4"
          title="Confirmación legal"
          subtitle="La unidad te muestra el acuerdo del programa. Solo puedes continuar si eres mayor de edad."
          scene={escena}
          sceneLabel="acuerdo del programa"
        >
          <p className="text-[0.95rem] text-[var(--tinta)]">¿Confirmas que tienes 18 años o más?</p>
          <div className="grid gap-2.5">
            <ChoiceButton
              label="Sí, confirmo que tengo 18 años o más"
              selected={l.mayor18 === true}
              onClick={() => l.responderEdad(true)}
            />
            <ChoiceButton label="No, soy menor de 18" selected={l.mayor18 === false} onClick={() => l.responderEdad(false)} />
          </div>
        </PanelShell>
      )}

      {l.gatePaso === "residencia" && (
        <PanelShell
          step="Acceso · 3 de 4"
          title="¿En qué ciudad estás viviendo ahora?"
          subtitle="El programa opera en Venezuela. Toca tu ciudad para ubicarla en el mapa."
          scene={escena}
          sceneLabel="mapa de Venezuela"
        >
          <div className="grid grid-cols-2 gap-2">
            {CIUDADES_VENEZUELA.map((ciudad) => (
              <ChoiceButton
                key={ciudad}
                compact
                label={ciudad}
                selected={l.residenciaOpcion === ciudad}
                onClick={() => l.elegirCiudad(ciudad)}
              />
            ))}
          </div>
          <ChoiceButton
            label="Vivo fuera de Venezuela"
            detail="Actualmente resido en otro país."
            selected={l.residenciaOpcion === OPCION_FUERA}
            onClick={() => l.elegirCiudad(OPCION_FUERA)}
          />
          {l.residenciaOpcion && l.residenciaOpcion !== OPCION_FUERA && (
            <Note tone="info" live>
              {l.residenciaOpcion === "Otra ciudad de Venezuela"
                ? "Ubicando tu ciudad en el mapa…"
                : `Ubicando ${l.residenciaOpcion} en el mapa…`}
            </Note>
          )}
        </PanelShell>
      )}

      {l.gatePaso === "fibra" && (
        <PanelShell
          step="Acceso · 4 de 4"
          title="¿Cómo es tu internet en casa?"
          subtitle="Medimos el nivel de conexión igual que se revisa el aceite: si no llega a fibra, no alcanza para subir los videos."
          scene={escena}
          sceneLabel="midiendo conexión"
        >
          <div className="grid gap-2.5">
            {OPCIONES_INTERNET.map((opcion) => (
              <ChoiceButton
                key={opcion.id}
                label={opcion.etiqueta}
                detail={opcion.detalle}
                selected={l.internetOpcion === opcion.id}
                onClick={() => l.elegirInternet(opcion.id)}
              />
            ))}
          </div>
        </PanelShell>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Perfil: una pregunta por pantalla                                           */
/* -------------------------------------------------------------------------- */

const ORDEN_CAL: readonly LabController["calPaso"][] = [
  "horasDia",
  "dias",
  "ayudaFamiliar",
  "headmount",
  "actividades",
  "experiencia",
  "prioridad",
];

const ETIQUETA_PASO: Record<LabController["calPaso"], string> = {
  horasDia: "Tiempo diario",
  dias: "Días por semana",
  ayudaFamiliar: "Apoyo en casa",
  headmount: "Equipo",
  actividades: "Actividad principal",
  experiencia: "Experiencia",
  prioridad: "Preferencia de cobro",
};

export function CalibrationPanel({ l, escena, sceneLabel }: { l: LabController } & ConEscena) {
  const total = l.necesitaPrioridad ? 7 : 6;
  const indice = Math.min(ORDEN_CAL.indexOf(l.calPaso), total - 1);
  const paso = (nombre: LabController["calPaso"]) => `Perfil · ${indice + 1} de ${total} · ${ETIQUETA_PASO[nombre]}`;

  return (
    <>
      {l.calPaso === "horasDia" && (
        <PanelShell step={paso("horasDia")} title="¿Cuánto tiempo vas a dedicarle a esto diariamente?" scene={escena} sceneLabel={sceneLabel}>
          <div className="grid gap-2.5">
            {HORAS_POR_DIA.map((opcion) => (
              <ChoiceButton
                key={opcion.id}
                label={opcion.etiqueta}
                selected={l.horasPorDia === opcion.id}
                onClick={() => l.setHorasPorDia(opcion.id as HorasPorDia)}
              />
            ))}
          </div>
        </PanelShell>
      )}

      {l.calPaso === "dias" && (
        <PanelShell step={paso("dias")} title="¿Qué días de la semana vas a dedicarte a esto?" scene={escena} sceneLabel={sceneLabel}>
          <div className="grid gap-2.5">
            {DIAS_POR_SEMANA.map((opcion) => (
              <ChoiceButton
                key={opcion.id}
                label={opcion.etiqueta}
                selected={l.diasPorSemana === opcion.id}
                onClick={() => l.setDiasPorSemana(opcion.id as DiasPorSemana)}
              />
            ))}
          </div>
          {l.rango && (
            <Note tone="info" live>
              Con ese ritmo serían unas <strong>{l.horasEstimadas} horas al mes</strong>:{" "}
              <strong>{ETIQUETA_RANGO[l.rango]}</strong>.
            </Note>
          )}
        </PanelShell>
      )}

      {l.calPaso === "ayudaFamiliar" && (
        <PanelShell
          step={paso("ayudaFamiliar")}
          title="¿Te ayudaría alguien de tu entorno familiar?"
          subtitle="Si existiera la posibilidad de que alguien de tu entorno familiar te ayude con las grabaciones, ¿lo harías?"
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <div className="grid gap-2.5">
            {OPCIONES_HOGAR.map((opcion) => (
              <ChoiceButton
                key={opcion.id}
                label={opcion.etiqueta}
                detail={opcion.detalle}
                selected={l.hogar === opcion.id}
                onClick={() => l.elegirAyudaFamiliar(opcion.id)}
              />
            ))}
          </div>
        </PanelShell>
      )}

      {l.calPaso === "headmount" && (
        <PanelShell step={paso("headmount")} title="¿Cómo prefieres tener el soporte para el celular?" scene={escena} sceneLabel={sceneLabel}>
          <div className="grid gap-2.5">
            <ChoiceButton
              label="Propio: ya tengo mi propio headmount."
              detail="Puedes empezar de inmediato."
              selected={l.headmount === "propio"}
              onClick={() => l.elegirHeadmount("propio")}
            />
            <ChoiceButton
              badge="Legendario"
              label={`Comprar headmount por MercadoLibre (${HEADMOUNT_LEGENDARIO.precioEtiqueta}).`}
              detail={`Lo compras, y la primera vez que hagas ${HEADMOUNT_LEGENDARIO.horasMinimasMes} horas en un mes, obtienes ${HEADMOUNT_LEGENDARIO.reembolsoEtiqueta} de bonificación por este hito.`}
              selected={l.headmount === "compra"}
              onClick={() => l.elegirHeadmount("compra")}
            />
            <ChoiceButton
              label="Comodato: headmount gratis bajo contrato."
              detail={`Te lo prestamos, debes cumplir con un mínimo de ${COMODATO_MIN_HORAS} horas mensuales y devolverlo al retirarte del programa.`}
              selected={l.headmount === "comodato"}
              disabled={l.rango === "le50"}
              onClick={() => l.elegirHeadmount("comodato")}
            />
          </div>
          {l.rango === "le50" && (
            <Note tone="warn">
              Con tu ritmo actual el comodato no está disponible: se necesita un mínimo de {COMODATO_MIN_HORAS} horas
              al mes.
            </Note>
          )}
        </PanelShell>
      )}

      {l.calPaso === "actividades" && (
        <PanelShell
          step={paso("actividades")}
          title="Si tuvieras que elegir una opción, ¿cuál describe mejor las actividades que más realizas en tu día a día?"
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <div className="grid gap-2.5">
            {ACTIVIDADES_COTIDIANAS.map((actividad) => (
              <ChoiceButton
                key={actividad.id}
                label={actividad.etiqueta}
                detail={actividad.detalle}
                badge={actividad.comercial ? "Tarifa premium" : undefined}
                selected={l.actividad === actividad.id}
                onClick={() => l.elegirActividad(actividad.id)}
              />
            ))}
          </div>
        </PanelShell>
      )}

      {l.calPaso === "experiencia" && (
        <PanelShell step={paso("experiencia")} title="Tu experiencia previa" scene={escena} sceneLabel={sceneLabel}>
          <p className="text-[0.95rem] leading-relaxed text-[var(--tinta)]">
            ¿Ya tienes experiencia grabando videos en primera persona (POV) con una app de captura?
          </p>
          <div className="grid gap-2.5">
            <ChoiceButton
              label="Sí, ya grabé antes"
              detail="Valoramos tu experiencia"
              selected={l.experienciaPrevia === true}
              onClick={() => l.responderExperiencia(true)}
            />
            <ChoiceButton
              label="No, sería mi primera vez"
              detail="Te acompañamos con una guía corta antes de empezar."
              selected={l.experienciaPrevia === false}
              onClick={() => l.responderExperiencia(false)}
            />
          </div>
          {l.experienciaPrevia === true && (
            <div className="space-y-3.5 rounded-2xl border border-[var(--borde)] bg-[#f5f9fd] p-4">
              <p className="text-[0.84rem] text-[var(--tinta-suave)]">
                Para validar tu experiencia necesitamos estos dos datos de tu plataforma anterior.
              </p>
              <Field
                id="exp-correo"
                label="¿Qué correo usabas en tu plataforma de grabación anterior?"
                value={l.experienciaCorreo}
                onChange={l.setExperienciaCorreo}
                placeholder="nombre@correo.com"
                inputMode="email"
                autoComplete="email"
              />
              <Field
                id="exp-org"
                label="¿Qué código de organización usabas?"
                value={l.experienciaOrg}
                onChange={l.setExperienciaOrg}
                placeholder="Código de organización"
              />
              <PrimaryButton onClick={l.continuarExperiencia} disabled={!l.experienciaValida}>
                Validar y continuar
              </PrimaryButton>
            </div>
          )}
        </PanelShell>
      )}

      {l.calPaso === "prioridad" && (
        <PanelShell
          step={paso("prioridad")}
          title="¿Qué prefieres al cobrar?"
          subtitle="Con tu perfil hay dos formas de organizar tus pagos."
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <div className="grid gap-2.5">
            <ChoiceButton
              label="Prefiero pagos quincenales"
              detail="Dos pagos fijos al mes, con un adelanto opcional."
              selected={l.prioridad === "seguro"}
              onClick={() => l.responderPrioridad("seguro")}
            />
            <ChoiceButton
              label="Prefiero pagos los miércoles / tareas Bonus"
              detail="Retiros semanales desde $10 USDT y ganas más con tareas bonus."
              selected={l.prioridad === "bonus"}
              onClick={() => l.responderPrioridad("bonus")}
            />
          </div>
        </PanelShell>
      )}
    </>
  );
}

/** Variante comercial para oficios técnicos: sale del flujo actual. */
export function ComercialPanel({ l, escena, sceneLabel }: { l: LabController } & ConEscena) {
  return (
    <PanelShell
      step="Tarifa premium · oficios"
      title="Tus oficios tienen una tarifa premium"
      scene={escena}
      sceneLabel={sceneLabel}
      accent="#E8B25F"
    >
      <Note tone="warn">
        Si haces al menos 50 horas al mes de algún oficio, puedes ganar hasta $5 la hora grabando esas actividades que
        ya haces.
      </Note>
      <a href={URL_COMERCIAL} rel="noopener noreferrer" className="btn-primary">
        Aplica ahora en la variante comercial
      </a>
      <GhostButton onClick={l.salirComercial}>Volver a elegir una actividad</GhostButton>
    </PanelShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Encrucijada: ruta, estimación y contrato                                    */
/* -------------------------------------------------------------------------- */

export function CrossroadsPanel({
  l,
  camino,
  escena,
  sceneLabel,
}: { l: LabController; camino: Camino } & ConEscena) {
  const [misiones, setMisiones] = useState(false);
  const motivo = motivoResuelto({
    headmount: l.headmount,
    rango: l.rango,
    cocinar: l.cocinar,
    cuentas: l.cuentas,
    experienciaPrevia: l.experienciaPrevia,
    prioridad: l.prioridad,
    horasPorDia: l.horasPorDia,
    diasPorSemana: l.diasPorSemana,
    enfoque: l.enfoque,
  });
  const ui = caminoUi(camino);
  const experiencia = l.experienciaPrevia === true;
  const grupos = misionesAgrupadas();
  const horasBonus = camino === "STRIKER" ? Math.min(l.horasBonusEstimacion, l.horasEstimacion) : 0;

  const sim = simularGanancias({
    camino,
    horas: l.horasEstimacion,
    horasBonus,
    experienciaPrevia: experiencia,
  });
  const striker =
    camino === "STRIKER"
      ? strikerPago({
          horasNormalesAprobadas: l.horasEstimacion - horasBonus,
          horasBonusAprobadas: horasBonus,
          retirosDelMes: [STRIKER_BOVEDA.retiroMinimo],
          experienciaPrevia: experiencia,
        })
      : null;
  const boveda = bovedaVista(striker?.subtotal ?? 0);
  const total = striker?.total ?? sim.total;
  const contratoPreview =
    l.headmount === "comodato"
      ? contratoConDatos({
          nombre: l.nombre || "A nombre del titular",
          nacionalidad: l.nacionalidad,
          numeroCedula: l.numeroCedula,
          ciudad: l.ciudad || "Por confirmar",
        })
      : null;
  const bloquesContrato = contratoPreview ? contratoComodato(contratoPreview.comodatario) : [];

  return (
    <>
      <PanelShell step="Tu ruta" title={`Tu ruta es ${CAMINO_META[camino].nombre}`} scene={escena} sceneLabel={sceneLabel} accent={ui.color}>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[0.8rem] font-semibold"
            style={{ borderColor: ui.borde, background: ui.fondo, color: ui.texto }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ui.color }} />
            {CAMINO_META[camino].nombre}
          </span>
          <span className="rounded-full border border-[var(--borde)] bg-[#f8fbfe] px-3 py-1.5 text-[0.78rem] text-[var(--tinta-suave)]">
            {CAMINO_META[camino].tagline}
          </span>
        </div>
        <p className="text-[0.92rem] leading-relaxed text-[var(--tinta-suave)]">{TEXTO_PAGO[camino]}</p>
        {motivo && <Note tone="info">{motivo}</Note>}

        <div className="card-soft p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">Estimación mensual</p>
            <p className="text-[0.78rem] text-[var(--tinta-suave)]">{CICLO_PAGO[camino]}</p>
          </div>
          <p className="mt-1 text-[2rem] font-semibold leading-none tracking-tight" style={{ color: ui.texto }}>
            {usd(total)} <span className="text-[0.9rem] font-normal text-[var(--tinta-tenue)]">USD</span>
          </p>

          <label htmlFor="horas-est" className="mt-4 flex items-center justify-between text-[0.85rem] text-[var(--tinta-suave)]">
            <span>Horas aprobadas al mes</span>
            <span className="font-mono-ui text-[var(--tinta)]">{l.horasEstimacion} h</span>
          </label>
          <input
            id="horas-est"
            type="range"
            min={0}
            max={200}
            step={1}
            value={l.horasEstimacion}
            onChange={(e) => {
              const valor = Number(e.target.value);
              l.setHorasEstimacion(valor);
              if (l.horasBonusEstimacion > valor) l.setHorasBonusEstimacion(valor);
            }}
            className="mt-2 h-11 w-full cursor-pointer"
            style={{ accentColor: ui.color }}
          />

          {camino === "STRIKER" && (
            <>
              <label htmlFor="bonus-est" className="mt-2 flex items-center justify-between text-[0.85rem] text-[var(--tinta-suave)]">
                <span>De esas horas, en tareas bonus</span>
                <span className="font-mono-ui text-[var(--tinta)]">{horasBonus} h</span>
              </label>
              <input
                id="bonus-est"
                type="range"
                min={0}
                max={Math.max(l.horasEstimacion, 1)}
                step={1}
                value={horasBonus}
                onChange={(e) => l.setHorasBonusEstimacion(Number(e.target.value))}
                className="mt-1 h-11 w-full cursor-pointer"
                style={{ accentColor: ui.color }}
              />
            </>
          )}

          {experiencia && camino === "STRIKER" && striker && (
            <p className="mt-2 text-[0.8rem] text-[var(--tinta-suave)]">
              Incluye bonificación por experiencia previa: {usd(striker.pagoNormal)} en horas normales y{" "}
              {usd(striker.pagoBonus)} en bonus.
            </p>
          )}
          <p className="mt-2 text-[0.78rem] leading-relaxed text-[var(--tinta-tenue)]">
            Estimación informativa calculada con las tarifas vigentes. No es una promesa de ingresos.
          </p>
        </div>

        <details className="card-soft overflow-hidden">
          <summary className="flex min-h-[48px] cursor-pointer items-center justify-between px-4 py-3 text-[0.9rem] font-medium text-[var(--tinta)]">
            Ver las tarifas de esta ruta
            <span className="text-[var(--tinta-tenue)]">+</span>
          </summary>
          <ul className="space-y-1.5 border-t border-[var(--borde-suave)] px-4 py-3 text-[0.83rem] leading-relaxed text-[var(--tinta-suave)]">
            {tarifasVisibles(camino, experiencia).map((linea) => (
              <li key={linea}>{linea}</li>
            ))}
          </ul>
        </details>

        {camino === "STRIKER" && striker && (
          <div className="card-soft p-4">
            <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">
              Bóveda · saldo en dos estados
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[#eed6a8] bg-[#fdf4e3] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8a5a09]">En validación</p>
                <p className="mt-0.5 text-[1.15rem] font-semibold text-[#6d4707]">{usd(boveda.enValidacion)}</p>
              </div>
              <div className="rounded-xl border border-[#b9dfcd] bg-[#e8f6f0] px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#0f6b51]">Disponible</p>
                <p className="mt-0.5 text-[1.15rem] font-semibold text-[#0c5a44]">{usd(boveda.disponible)}</p>
              </div>
            </div>
            <p className="mt-2 text-[0.82rem] leading-relaxed text-[var(--tinta-suave)]">
              Bóveda: +{Math.round(STRIKER_BOVEDA.porcentaje * 100)}% sobre tus ganancias bonus ya ajustadas si haces
              un solo retiro de {usd(STRIKER_BOVEDA.retiroMinimo)} o más en el mes. Bono estimado: {usd(striker.bonoBoveda)}.
            </p>
          </div>
        )}

        {camino === "STRIKER" && (
          <GhostButton onClick={() => setMisiones(true)}>
            Ver misiones bonus ({grupos.reduce((a, g) => a + g.misiones.length, 0)})
          </GhostButton>
        )}

        {contratoPreview && (
          <div className="card-soft p-4" style={{ borderColor: "#eed6a8", background: "#fdf9f0" }}>
            <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[#8a5a09]">
              Contrato de comodato
            </p>
            <p className="mt-1.5 text-[0.85rem] leading-relaxed text-[#6d4707]">
              {contratoPreview.resumen}. Podrás revisarlo y firmarlo en el paso de identidad.
            </p>
            <details className="mt-2">
              <summary className="flex min-h-[48px] cursor-pointer items-center text-[0.85rem] font-semibold text-[#8a5a09]">
                Leer el contrato completo
              </summary>
              <div className="mt-1 max-h-56 space-y-2 overflow-y-auto pr-1 text-[0.81rem] leading-relaxed text-[var(--tinta-suave)]">
                {bloquesContrato.map((bloque, i) =>
                  bloque.kind === "gap" ? (
                    <div key={i} className="h-1" />
                  ) : bloque.kind === "h" ? (
                    <p key={i} className="font-semibold text-[var(--tinta)]">{bloque.text}</p>
                  ) : bloque.kind === "li" ? (
                    <p key={i} className="pl-3">• {bloque.text}</p>
                  ) : (
                    <p key={i}>{bloque.text}</p>
                  ),
                )}
              </div>
            </details>
          </div>
        )}

        {l.headmount === "compra" && (
          <Note tone="warn">
            Reembolso de {HEADMOUNT_LEGENDARIO.reembolsoEtiqueta} al lograr por primera vez{" "}
            {HEADMOUNT_LEGENDARIO.horasMinimasMes} horas aprobadas en un mismo mes calendario. Una sola vez por código.
          </Note>
        )}

        <ActionBar>
          <PrimaryButton onClick={() => l.setPaso(l.headmount === "compra" ? "compra" : "identidad")}>Continuar</PrimaryButton>
        </ActionBar>
      </PanelShell>

      {misiones && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#233a52]/35 backdrop-blur-[2px] sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Misiones bonus"
        >
          <div className="card max-h-[86dvh] w-full max-w-md overflow-hidden rounded-b-none sm:rounded-b-[1.25rem]">
            <div className="flex items-center justify-between border-b border-[var(--borde-suave)] px-5 py-4">
              <div>
                <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">Ruta Striker</p>
                <h3 className="text-[1.1rem] font-semibold text-[var(--tinta)]">Misiones bonus</h3>
              </div>
              <button
                type="button"
                onClick={() => setMisiones(false)}
                aria-label="Cerrar misiones"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--borde)] bg-white text-[var(--tinta-suave)]"
              >
                ✕
              </button>
            </div>
            <div className="max-h-[58dvh] space-y-4 overflow-y-auto px-5 py-4">
              {grupos.map((grupo) => (
                <div key={grupo.categoria}>
                  <p className="font-mono-ui mb-2 text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">{grupo.categoria}</p>
                  <ul className="space-y-1.5">
                    {grupo.misiones.map((mision) => (
                      <li key={mision.nombreBase} className="card-soft px-3 py-2.5 text-[0.88rem] text-[var(--tinta)]">
                        {mision.titulo}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="border-t border-[var(--borde-suave)] px-5 py-4">
              <PrimaryButton onClick={() => setMisiones(false)}>Cerrar</PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Compra del headmount                                                        */
/* -------------------------------------------------------------------------- */

export function PurchasePanel({ l, escena, sceneLabel }: { l: LabController } & ConEscena) {
  return (
    <PanelShell step="Equipamiento" title="Adquiere tu Headmount Legendario" scene={escena} sceneLabel={sceneLabel}>
      <div className="card-soft p-4">
        <p className="text-[0.92rem] leading-relaxed text-[var(--tinta)]">
          Pagas hoy: <strong>{HEADMOUNT_LEGENDARIO.precioEtiqueta}</strong> · Recuperas:{" "}
          <strong>{HEADMOUNT_LEGENDARIO.reembolsoEtiqueta}</strong>. Al lograr por primera vez{" "}
          {HEADMOUNT_LEGENDARIO.horasMinimasMes} horas aprobadas en un mismo mes calendario, te reembolsamos{" "}
          {HEADMOUNT_LEGENDARIO.reembolsoEtiqueta} junto con tu pago (1 sola vez por código, no transferible).
        </p>
      </div>
      <a href={HEADMOUNT_LEGENDARIO.enlaceMercadoLibre} target="_blank" rel="noopener noreferrer" className="btn-ghost">
        Ver la publicación del headmount
      </a>
      <div className="space-y-2">
        <Field
          id="codigo-headmount"
          label="Código impreso del paquete"
          value={l.codigoCompra}
          onChange={(v) => {
            l.setCodigoCompra(normalizarCodigoHeadmount(v));
            l.setCodigoVerificado(false);
          }}
          placeholder="A1B2-C3D4"
          maxLength={9}
          hint="Se escribe en mayúsculas automáticamente. Formato XXXX-XXXX."
        />
        {l.errorCodigo && <Note tone="error" live>{l.errorCodigo}</Note>}
        {l.codigoVerificado && <Note tone="success" live>Código {l.codigoCompra} validado ✓</Note>}
        {!l.codigoVerificado && (
          <Note tone="info">
            El código se valida al final del registro, justo antes de enviarlo, después de verificar tu cédula.
          </Note>
        )}
      </div>
      <ActionBar>
        <PrimaryButton onClick={() => l.setPaso("identidad")}>Continuar</PrimaryButton>
      </ActionBar>
    </PanelShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Identidad · Paso 7 (CNE), correo y contacto                                 */
/* -------------------------------------------------------------------------- */

export function IdentityPanel({ l, escena, sceneLabel }: { l: LabController } & ConEscena) {
  if (l.identidadPaso === "cedula") {
    return (
      <PanelShell
        step="Identidad · 1 de 3"
        title="Verifiquemos tu identidad"
        subtitle="Verificamos tu cédula en el padrón para agilizar tu registro."
        scene={escena}
        sceneLabel={sceneLabel}
      >
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <label className="block">
            <span className="block text-[0.85rem] font-medium text-[var(--tinta-suave)]">Nacionalidad</span>
            <select
              className="field mt-1.5"
              value={l.nacionalidad}
              aria-label="Nacionalidad: V venezolana, E extranjera"
              onChange={(e) => l.setNacionalidad(e.target.value as "V" | "E")}
            >
              <option value="V">V</option>
              <option value="E">E</option>
            </select>
          </label>
          <Field
            id="cedula-numero"
            label="Número de cédula"
            value={l.numeroCedula}
            onChange={(v) => l.setNumeroCedula(v.replace(/\D/g, "").slice(0, 8))}
            placeholder="12345678"
            inputMode="numeric"
            maxLength={8}
            autoComplete="off"
          />
        </div>
        {l.errorCedula && <Note tone="error" live>{l.errorCedula}</Note>}
        <ActionBar>
          <PrimaryButton onClick={() => void l.verificarCedula()} disabled={l.verificandoCedula || l.numeroCedula.length < 6}>
            {l.verificandoCedula ? "Verificando cédula…" : "Verificar cédula →"}
          </PrimaryButton>
        </ActionBar>
      </PanelShell>
    );
  }

  if (l.identidadPaso === "correo") {
    if (l.modoIdentidad === "reanudar" && l.reanudarEmail && !l.correoEditando) {
      const titulo = l.reanudarNombre
        ? `Hola ${l.reanudarNombre}, ya empezaste tu registro`
        : "Ya empezaste tu registro";
      return (
        <PanelShell
          step="Identidad · 2 de 3"
          title={titulo}
          subtitle="Confirma el correo con el que empezaste o usa otro para continuar donde lo dejaste."
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <div className="card-soft flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-0">
              <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">
                Correo electrónico
              </p>
              <p className="mt-0.5 break-words text-[1rem] font-semibold text-[var(--tinta)]">{l.reanudarEmail}</p>
            </div>
          </div>
          {l.errorCorreo && <Note tone="error" live>{l.errorCorreo}</Note>}
          <ActionBar>
            <div className="grid gap-2.5 md:grid-cols-2">
              <GhostButton onClick={l.editarCorreoReanudacion} disabled={l.verificandoCorreo}>
                Usar otro correo
              </GhostButton>
              <PrimaryButton
                onClick={() => void l.confirmarCorreoGuardado()}
                disabled={l.verificandoCorreo}
              >
                {l.verificandoCorreo ? "Buscando tu registro…" : "Usar este correo →"}
              </PrimaryButton>
            </div>
          </ActionBar>
          <GhostButton onClick={l.volverACedula} disabled={l.verificandoCorreo}>
            ← Otra cédula
          </GhostButton>
        </PanelShell>
      );
    }

    if (l.modoIdentidad === "reanudar" && l.correoEditando) {
      return (
        <PanelShell
          step="Identidad · 2 de 3"
          title="Usa otro correo"
          subtitle="Escribe el correo con el que quieres continuar tu registro."
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <Field
            id="correo-registro"
            label="Correo electrónico"
            value={l.correo}
            onChange={l.setCorreo}
            placeholder="tucorreo@ejemplo.com"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
          />
          {l.errorCorreo && <Note tone="error" live>{l.errorCorreo}</Note>}
          <ActionBar>
            <div className="grid gap-2.5 md:grid-cols-2">
              <GhostButton onClick={l.cancelarCorreoEditando} disabled={l.verificandoCorreo}>
                ← Volver
              </GhostButton>
              <PrimaryButton
                onClick={() => void l.cambiarCorreoYReanudar()}
                disabled={l.verificandoCorreo || !l.correo.trim()}
              >
                {l.verificandoCorreo ? "Cambiando tu correo…" : "Continuar con este correo →"}
              </PrimaryButton>
            </div>
          </ActionBar>
        </PanelShell>
      );
    }

    if (l.modoIdentidad === "reanudar") {
      return (
        <PanelShell
          step="Identidad · 2 de 3"
          title="Ya empezaste tu registro"
          subtitle="Escribe el correo que usaste al empezar para continuar donde lo dejaste."
          scene={escena}
          sceneLabel={sceneLabel}
        >
          <Field
            id="correo-registro"
            label="Correo electrónico"
            value={l.correo}
            onChange={l.setCorreo}
            placeholder="tucorreo@ejemplo.com"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
          />
          {l.errorCorreo && <Note tone="error" live>{l.errorCorreo}</Note>}
          <ActionBar>
            <div className="grid gap-2.5 md:grid-cols-2">
              <GhostButton onClick={l.volverACedula} disabled={l.verificandoCorreo}>
                ← Otra cédula
              </GhostButton>
              <PrimaryButton onClick={() => void l.continuarConCorreo()} disabled={l.verificandoCorreo || !l.correo.trim()}>
                {l.verificandoCorreo ? "Buscando tu registro…" : "Continuar mi registro →"}
              </PrimaryButton>
            </div>
          </ActionBar>
        </PanelShell>
      );
    }
    const nombreOk = l.nombre.trim().length >= 3;
    const correoOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(l.correo.trim());
    return (
      <PanelShell
        step="Identidad · 2 de 3"
        title={l.nombreDesdePadron && l.nombre ? `Hola, ${l.nombre}` : "Confirma tus datos"}
        subtitle="Revisa tu nombre y escribe el correo que usarás para acceder a tu app de captura."
        scene={escena}
        sceneLabel={sceneLabel}
      >
        <Field
          id="nombre-confirmar"
          label="Nombre completo"
          value={l.nombre}
          onChange={l.setNombre}
          readOnly={l.nombreDesdePadron}
          disabled={l.nombreDesdePadron}
          hint={
            l.nombreDesdePadron
              ? "Tomamos este nombre de tu cédula."
              : "No encontramos tu cédula en el padrón. Escribe tu nombre completo."
          }
          autoComplete="name"
          maxLength={120}
        />
        <Field
          id="correo-nuevo"
          label="Correo electrónico"
          value={l.correo}
          onChange={l.setCorreo}
          placeholder="tucorreo@ejemplo.com"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
        />
        {l.errorCorreo && <Note tone="error" live>{l.errorCorreo}</Note>}
        <ActionBar>
          <div className="grid gap-2.5 md:grid-cols-2">
            <GhostButton onClick={l.volverACedula} disabled={l.verificandoCorreo}>
              ← Otra cédula
            </GhostButton>
            <PrimaryButton onClick={() => void l.continuarConCorreo()} disabled={l.verificandoCorreo || !nombreOk || !correoOk}>
              {l.verificandoCorreo ? "Guardando tu avance…" : "Continuar →"}
            </PrimaryButton>
          </div>
        </ActionBar>
      </PanelShell>
    );
  }

  const esComodato = l.headmount === "comodato";
  const esCompra = l.headmount === "compra";
  const contactoValido =
    l.cedulaVerificada &&
    l.nombre.trim().length >= 3 &&
    l.whatsapp.replace(/\D/g, "").length >= 10 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(l.correo.trim()) &&
    l.ciudad.trim().length > 1 &&
    /^\d{4}-\d{2}-\d{2}$/.test(l.fechaNacimiento) &&
    CLAVE_REQUISITOS.every((r) => r.cumple(l.password)) &&
    l.password === l.confirmPassword &&
    (!TURNSTILE_ENABLED || Boolean(l.turnstileToken)) &&
    (!esComodato || l.contratoFirmado) &&
    (!esCompra || l.codigoVerificado);

  const contratoDatos = esComodato
    ? contratoConDatos({
        nombre: l.nombre || "Titular",
        nacionalidad: l.nacionalidad,
        numeroCedula: l.numeroCedula,
        ciudad: l.ciudad || "Por confirmar",
      })
    : null;
  const bloques = contratoDatos ? contratoComodato(contratoDatos.comodatario) : [];

  return (
    <PanelShell
      step="Identidad · 3 de 3"
      title={esComodato ? "Datos y firma del contrato" : "¿Cómo te contactamos?"}
      subtitle={
        esComodato
          ? "Revisa el contrato de comodato a tu nombre y dibuja tu firma para continuar."
          : "Completa tus datos de contacto y crea tu clave para la app de captura."
      }
      scene={escena}
      sceneLabel={sceneLabel}
    >
      <div className="space-y-3.5">
        <Field
          id="lab-nombre"
          label="Nombre y apellido"
          value={l.nombre}
          onChange={l.setNombre}
          readOnly={l.nombreDesdePadron}
          hint={l.nombreDesdePadron ? "Validado por el CNE con tu cédula." : "No encontramos tu cédula en el padrón. Escribe tu nombre completo."}
          autoComplete="name"
        />
        <Field
          id="lab-correo"
          label="Correo electrónico"
          value={l.correo}
          onChange={l.setCorreo}
          readOnly
          hint="Correo asociado a tu registro."
          type="email"
          inputMode="email"
          autoComplete="email"
        />
        <Field
          id="lab-whatsapp"
          label="WhatsApp"
          value={l.whatsapp}
          onChange={l.setWhatsapp}
          placeholder="+58 412 0000000"
          inputMode="tel"
          autoComplete="tel"
        />
        <Field
          id="lab-ciudad"
          label="Ciudad en Venezuela"
          value={l.ciudad}
          onChange={l.setCiudad}
          placeholder="Maracay"
        />
        <Field
          id="lab-fecha"
          label="Fecha de nacimiento"
          value={l.fechaNacimiento}
          onChange={l.setFechaNacimiento}
          type="date"
          max={maxBirthDate()}
        />
      </div>

      <div className="space-y-3 rounded-2xl border border-[var(--borde)] bg-[#f8fbfe] p-4">
        <p className="text-[0.9rem] font-semibold text-[var(--tinta)]">Clave de tu cuenta de Minute</p>
        <p className="text-[0.8rem] leading-relaxed text-[var(--tinta-suave)]">
          Con esta clave creamos tu cuenta de Minute (la app con la que grabas) y con la misma entras a la app de ByP.
          Guárdala: no se puede recuperar desde Inicia.
        </p>
        <Field
          id="lab-password"
          label="Contraseña"
          value={l.password}
          onChange={l.setPassword}
          type="password"
          autoComplete="new-password"
        />
        <ul className="space-y-1 text-[0.78rem]">
          {CLAVE_REQUISITOS.map((r) => (
            <li key={r.id} className={r.cumple(l.password) ? "text-[#0f6b51]" : "text-[var(--tinta-tenue)]"}>
              {r.cumple(l.password) ? "✓" : "•"} {r.texto}
            </li>
          ))}
        </ul>
        <Field
          id="lab-confirm"
          label="Repite la contraseña"
          value={l.confirmPassword}
          onChange={l.setConfirmPassword}
          type="password"
          autoComplete="new-password"
        />
        {l.confirmPassword && l.password !== l.confirmPassword && (
          <Note tone="error" live>Las contraseñas no coinciden.</Note>
        )}
      </div>

      {esCompra && !l.codigoVerificado && (
        <div className="space-y-2 rounded-2xl border border-[var(--borde)] bg-[#f8fbfe] p-4">
          <Field
            id="codigo-contacto"
            label="Código impreso del paquete de tu headmount"
            value={l.codigoCompra}
            onChange={(v) => l.setCodigoCompra(normalizarCodigoHeadmount(v))}
            placeholder="A1B2-C3D4"
            maxLength={9}
          />
          {l.errorCodigo && <Note tone="error" live>{l.errorCodigo}</Note>}
          <GhostButton
            onClick={() => void l.validarCodigoCompra()}
            disabled={!codigoHeadmountValido(l.codigoCompra) || l.verificandoCodigo}
          >
            {l.verificandoCodigo ? "Validando código…" : "Verificar código"}
          </GhostButton>
        </div>
      )}
      {esCompra && l.codigoVerificado && (
        <Note tone="success" live>Código {l.codigoCompra} validado ✓</Note>
      )}

      {contratoDatos && (
        <div className="space-y-3 rounded-2xl border border-[#eed6a8] bg-[#fdf9f0] p-4">
          <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[#8a5a09]">
            CONTRATO DE COMODATO DE BIENES MUEBLES
          </p>
          <p className="text-[0.84rem] leading-relaxed text-[#6d4707]">{contratoDatos.resumen}</p>
          <details className="rounded-xl border border-[#eed6a8]/70 bg-white/70">
            <summary className="flex min-h-[48px] cursor-pointer items-center px-3.5 text-[0.84rem] font-semibold text-[#8a5a09]">
              Leer cláusulas del contrato
            </summary>
            <div className="max-h-56 space-y-2 overflow-y-auto border-t border-[#eed6a8]/60 px-3.5 py-3 text-[0.8rem] leading-relaxed text-[var(--tinta-suave)]">
              {bloques.map((bloque, i) =>
                bloque.kind === "gap" ? (
                  <div key={i} className="h-1" />
                ) : bloque.kind === "h" ? (
                  <p key={i} className="font-semibold text-[var(--tinta)]">{bloque.text}</p>
                ) : bloque.kind === "li" ? (
                  <p key={i} className="pl-3">• {bloque.text}</p>
                ) : (
                  <p key={i}>{bloque.text}</p>
                ),
              )}
            </div>
          </details>
          <SignaturePad value={l.firmaContrato} onChange={l.setFirmaContrato} />
        </div>
      )}

      <Turnstile onToken={l.setTurnstileToken} resetKey={l.turnstileReset} />
      {l.errorContacto && <Note tone="error" live>{l.errorContacto}</Note>}
      <ActionBar>
        <PrimaryButton onClick={() => void l.finalizarRegistro()} disabled={!contactoValido || l.enviando}>
          {l.enviando ? "Enviando tu registro…" : "Enviar mi registro ✓"}
        </PrimaryButton>
      </ActionBar>
    </PanelShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Resultado                                                                   */
/* -------------------------------------------------------------------------- */

const PASO_CONTRATO: Record<Camino, string> = {
  STRIKER: "Firmar contrato (Vincular con FieldMotion)",
  VANGUARDIA: "Firmar contrato (Registro TTAI)",
  OVERCLOCK: "Crear tu cuenta de EmpowerLink y firmar",
};

export function ResultadoPanel({
  l,
  camino,
  escena,
  sceneLabel,
}: { l: LabController; camino: Camino } & ConEscena) {
  const ui = caminoUi(camino);
  const destino =
    l.headmount === "propio" || (l.headmount === "compra" && l.codigoVerificado) ? "zero-touch" : "pool";
  const ruteo = ruteoPostConversion({ headmount: l.headmount ?? "propio", codigoValidado: l.codigoVerificado });
  const attrs = atributos(
    camino,
    l.horasEstimacion,
    camino === "STRIKER" ? Math.min(l.horasBonusEstimacion, l.horasEstimacion) : 0,
    l.experienciaPrevia === true,
  );
  const identificador = l.leadId
    ? `UNIDAD-${l.leadId.replace(/-/g, "").slice(0, 6).toUpperCase()}`
    : "Registro confirmado";

  return (
    <PanelShell step="Resultado" title="Tu registro está listo" scene={escena} sceneLabel={sceneLabel}>
      <div className="card-soft p-4" style={{ borderColor: ui.borde, background: ui.fondo }}>
        <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em]" style={{ color: ui.texto }}>
          Ruta asignada
        </p>
        <p className="mt-1 text-[1.5rem] font-semibold leading-tight" style={{ color: ui.texto }}>
          {CAMINO_META[camino].nombre}
        </p>
        <p className="mt-1 text-[0.86rem]" style={{ color: ui.texto }}>
          {CAMINO_META[camino].tagline} · {CICLO_PAGO[camino]}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Ritmo estimado" value={`${l.horasEstimacion} h / mes`} />
        <Stat label="Headmount" value={l.headmount === "propio" ? "Propio" : l.headmount === "compra" ? "Compra" : "Comodato"} />
        <Stat label="Activación" value={destino === "zero-touch" ? "Directa" : "Con supervisor"} />
        <Stat label="Identificador" value={identificador} />
      </div>

      <div className="card-soft space-y-3 p-4">
        {[
          { label: "Estabilidad", value: attrs.estabilidad },
          { label: "Potencial por hora", value: attrs.potencial },
          { label: "Liquidez", value: attrs.liquidez },
        ].map((barra) => (
          <div key={barra.label}>
            <div className="flex justify-between text-[0.82rem] text-[var(--tinta-suave)]">
              <span>{barra.label}</span>
              <span className="font-mono-ui text-[var(--tinta)]">{barra.value}</span>
            </div>
            <div
              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--fondo-suave)]"
              role="meter"
              aria-label={barra.label}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={barra.value}
            >
              <div className="h-full rounded-full" style={{ width: `${barra.value}%`, background: ui.color }} />
            </div>
          </div>
        ))}
      </div>

      <div className="card-soft space-y-2 p-4">
        <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">Tu cuenta de Minute</p>
        <p className="text-[0.86rem] text-[var(--tinta-suave)]">
          {destino === "zero-touch" ? (
            <>
              Ya creamos tu cuenta con el correo{" "}
              <strong className="text-[var(--tinta)]">{l.correo}</strong> y la contraseña que acabas de elegir. Entra
              con esos datos.
            </>
          ) : (
            <>
              Tu cuenta se crea con el correo{" "}
              <strong className="text-[var(--tinta)]">{l.correo}</strong> y la contraseña que elegiste, en cuanto
              un supervisor apruebe tu registro. No tienes que escribir la clave otra vez.
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <a
            className="rounded-full border border-[var(--borde)] px-3 py-1.5 text-[0.78rem] font-semibold text-[var(--tinta)]"
            href="/aitrainer/app/"
          >
            Entrar a la app de ByP
          </a>
          <a
            className="rounded-full border border-[var(--borde)] px-3 py-1.5 text-[0.78rem] font-semibold text-[var(--tinta)]"
            href="/aitrainer/podio/"
          >
            Ver mi Podio
          </a>
        </div>
        <p className="pt-1 text-[0.8rem] leading-relaxed text-[var(--tinta-suave)]">
          Siguiente paso en la app: <strong className="text-[var(--tinta)]">{PASO_CONTRATO[camino]}</strong>.
        </p>
      </div>

      <div className="card-soft p-4">
        <p className="font-mono-ui text-[10px] uppercase tracking-[0.12em] text-[var(--tinta-tenue)]">Qué pasa después</p>
        <p className="mt-1 text-[1.05rem] font-semibold text-[var(--tinta)]">
          {destino === "zero-touch" ? "Activación directa" : "Revisión con supervisor"}
        </p>
        <p className="mt-1 text-[0.86rem] leading-relaxed text-[var(--tinta-suave)]">
          {ruteo.motivo}. Recibirás las instrucciones de acceso a la app de captura en el correo{" "}
          <strong>{l.correo}</strong> y un reclutador te contactará por WhatsApp.
        </p>
        {l.headmount === "comodato" && (
          <p className="mt-2 text-[0.82rem] text-[var(--tinta-suave)]">
            Contrato de comodato de {l.nombre} ({l.nacionalidad}-{l.numeroCedula}): firmado ✓.
          </p>
        )}
      </div>

      <ActionBar>
        <PrimaryButton onClick={() => window.location.assign("/aitrainer/inicia/")}>
          Volver al inicio
        </PrimaryButton>
      </ActionBar>
    </PanelShell>
  );
}

type DatosCamino = {
  headmount: HeadmountLab | null;
  rango: RangoHoras | null;
  cocinar: boolean | null;
  cuentas: 1 | "2-3" | null;
  experienciaPrevia: boolean | null;
  prioridad: PrioridadRuta | null;
  horasPorDia: HorasPorDia | null;
  diasPorSemana: DiasPorSemana | null;
  enfoque: Camino | null;
};

/**
 * Entrada canónica de la encrucijada. Usa `horasDeRango(rango)` —la misma
 * medida que `necesitaPrioridad()`— para que la decisión y la pregunta
 * condicional nunca se salgan de un rango al otro.
 */
function entradaCamino(datos: DatosCamino) {
  const { headmount, rango, cocinar, cuentas } = datos;
  if (!headmount || !rango || cocinar === null || !cuentas) return null;
  return {
    headmount,
    horas: horasDeRango(rango),
    cocinar,
    cuentas,
    experienciaPrevia: datos.experienciaPrevia ?? undefined,
    prioridad: datos.prioridad ?? undefined,
    enfoque: datos.enfoque,
  };
}

/** Resolución final de la ruta usando reglaCamino() de rules.ts. */
export function caminoResuelto(datos: DatosCamino): Camino | null {
  const entrada = entradaCamino(datos);
  return entrada ? reglaCamino(entrada).camino : null;
}

/** Motivo de la ruta asignada (misma precedencia que caminoResuelto). */
export function motivoResuelto(datos: DatosCamino): string | null {
  const entrada = entradaCamino(datos);
  return entrada ? reglaCamino(entrada).motivo : null;
}

/** Horas representativas de cada rango oficial (misma tabla que RANGOS_HORAS). */
export const HORAS_REPRESENTATIVAS: Record<RangoHoras, number> = {
  le50: horasDeRango("le50"),
  "51a100": horasDeRango("51a100"),
  "101mas": horasDeRango("101mas"),
};
