import type { Situation } from "@/lib/scoring";

export const WORKER_OPTIONS = [1, 2, 3, 5, 10, 15, 20] as const;
export const HOUR_OPTIONS = [40, 80, 100, 120, 160] as const;

export const MOTIVATIONS = [
  {
    id: "rent",
    label: "Cubrir el alquiler y los costos fijos del local",
  },
  {
    id: "team",
    label: "Mantener a mi equipo motivado con un ingreso extra",
  },
  {
    id: "income",
    label: "Convertir el trabajo que ya hacemos en una nueva línea de ingreso",
  },
  {
    id: "ai",
    label: "Que mi empresa participe entrenando la inteligencia artificial del futuro",
  },
  {
    id: "qualify",
    label: "Quiero saber si mi operación es compatible",
  },
] as const;

export type MotivationId = (typeof MOTIVATIONS)[number]["id"];

export function formatUsd(amount: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export const SITUATION_REVEALS: Record<
  Situation,
  { kicker: string; title: string; body: string; points: string[]; video?: string }
> = {
  idle: {
    kicker: "El problema que resolvemos",
    title: "El alquiler no espera. Esas horas muertas ya le están costando.",
    body: "Si paga salarios y local sin mucha actividad, esas horas ya son un gasto. El programa no inventa trabajo: documenta tareas reales y útiles cuando ocurren, y convierte parte de ese tiempo en ingreso para el negocio.",
    points: [
      "Con una sola persona, 100 horas aprobadas = $300 USD al mes — suficiente para cubrir parte del alquiler.",
      "No hay que fingir actividad. Solo cuentan horas reales, validadas, de tareas que sirven a su empresa.",
      "Los dispositivos pueden entregarse en comodato, según disponibilidad y proyecto. Sin inversión inicial.",
    ],
    video: "/images/alquiler.mp4",
  },
  saturated: {
    kicker: "El problema que resolvemos",
    title: "Las tareas repetitivas no tienen que ser solo costo y aburrimiento.",
    body: "Cuando el equipo está saturado, el trabajo rutinario se siente como más de lo mismo. Aquí esa misma rutina se vuelve un programa con reglas, validación y un ingreso extra — sin cambiar el método de trabajo.",
    points: [
      "Se gamifica lo que ya hacen: participación voluntaria, chequeos simples y un resultado medible cada mes.",
      "El pago de $3 USD por hora aprobada llega al propietario. Usted decide cómo compensar a quienes participan.",
      "Mantiene a su personal más motivado haciendo exactamente las mismas tareas de siempre.",
    ],
    video: "/images/repetitivo.mp4",
  },
  unsure: {
    kicker: "¿Sabía que…?",
    title: "Su operación ya produce un activo que la inteligencia artificial está comprando.",
    body: "Las empresas de IA no pagan por actuaciones. Pagan por ver, en primera persona, cómo un humano real resuelve una tarea manual de principio a fin. Ese dato ya existe en su negocio. Sin documentarlo, no genera ningún ingreso adicional.",
    points: [
      "$3 USD por cada hora aprobada se pagan al propietario, por Binance, entre el 3 y el 8 del mes siguiente.",
      "1 persona × 100 h = $300 USD (parte del alquiler). 10 personas × 100 h = $3.000 USD al mes.",
      "No es un segundo negocio. Es un privilegio: solo integramos empresas honestas, con trabajo real y participación voluntaria.",
    ],
  },
};

export const SECTOR_REVEAL = {
  kicker: "Por qué esto es un privilegio",
  title: "No todas las empresas sirven para entrenar inteligencia artificial.",
  body: "Los modelos necesitan rutinas reales, estables y bien hechas. Por eso evaluamos compatibilidad antes de integrar: sector, tareas, volumen, voluntariedad y privacidad. Si califica, su empresa deja de ser solo operación diaria y pasa a contribuir —con pago— al entrenamiento de sistemas de IA.",
  points: [
    "Nada comienza sin reglas por escrito: qué se graba, dónde y bajo qué condiciones.",
    "Los trabajadores deciden participar. Nadie puede ser obligado ni evaluado laboralmente por ello.",
    "Solo las horas que pasan validación generan pago. El resultado real depende de participantes, horas y aprobación.",
  ],
};

// Métodos de pago aceptados para pagar las horas aprobadas al propietario.
// Mismo catálogo que usa el registro comercial (aitrainer/registrocomercial),
// que escribe la columna `pago` de esta misma tabla.
export const PAYMENT_METHODS = [
  {
    id: "binance",
    label: "Binance (USDT)",
    hint: "Recibe el pago en tu cuenta de Binance. Debes indicar tu Binance ID.",
  },
  {
    id: "erc20",
    label: "Wallet ERC20 (USDT)",
    hint: "Cartera propia compatible con la red ERC20 (Trust Wallet, MetaMask, etc.).",
  },
] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];
