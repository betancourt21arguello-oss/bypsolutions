/** Ilustración SVG del Paso 0 · pastel claro, sin WebGL ni librerías 3D. */
export default function HeroBlueprint() {
  return (
    <svg
      viewBox="0 0 420 420"
      className="mx-auto h-auto w-full max-w-[380px]"
      role="img"
      aria-label="Ilustración de un asistente con soporte de cabeza listo para empezar"
    >
      <defs>
        <radialGradient id="hero-halo" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="58%" stopColor="#dfeaf7" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#d3e2f2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hero-body" x1="18%" y1="0%" x2="82%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="62%" stopColor="#eef5fc" />
          <stop offset="100%" stopColor="#d8e6f4" />
        </linearGradient>
        <linearGradient id="hero-visor" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#bcd6ec" />
          <stop offset="50%" stopColor="#7fb0dc" />
          <stop offset="100%" stopColor="#bcd6ec" />
        </linearGradient>
      </defs>

      <circle cx="210" cy="200" r="182" fill="url(#hero-halo)" />
      <g fill="none" stroke="#c7d9ea" strokeOpacity="0.85">
        <circle cx="210" cy="200" r="168" strokeWidth="1" strokeDasharray="3 9" />
        <circle cx="210" cy="200" r="140" strokeWidth="1" />
      </g>

      {/* Tres rutas sugeridas en tono pastel */}
      <g fill="none" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.75">
        <path d="M62 176a152 152 0 0 1 62-104" stroke="#63c6dc" />
        <path d="M210 58a152 152 0 0 1 140 106" stroke="#e8b25f" />
        <path d="M344 250a152 152 0 0 1-70 104" stroke="#63c2a1" />
      </g>
      <g>
        <circle cx="70" cy="182" r="5" fill="#63c6dc" />
        <circle cx="352" cy="252" r="5" fill="#63c2a1" />
        <circle cx="330" cy="96" r="5" fill="#e8b25f" />
      </g>

      {/* Sombra suave */}
      <ellipse cx="210" cy="352" rx="96" ry="12" fill="#c9d9ea" fillOpacity="0.55" />

      {/* Piernas */}
      <g fill="#dbe7f3" stroke="#c2d4e6" strokeWidth="1.5">
        <rect x="172" y="286" width="24" height="52" rx="11" />
        <rect x="224" y="286" width="24" height="52" rx="11" />
        <rect x="164" y="330" width="40" height="18" rx="8" />
        <rect x="216" y="330" width="40" height="18" rx="8" />
      </g>

      {/* Brazos */}
      <g fill="url(#hero-body)" stroke="#c2d4e6" strokeWidth="1.5">
        <rect x="112" y="196" width="26" height="76" rx="13" />
        <rect x="282" y="196" width="26" height="76" rx="13" />
        <circle cx="125" cy="188" r="17" />
        <circle cx="295" cy="188" r="17" />
        <circle cx="125" cy="278" r="12" fill="#eaf2fb" />
        <circle cx="295" cy="278" r="12" fill="#eaf2fb" />
      </g>

      {/* Torso */}
      <path
        d="M152 186q58-22 116 0l-9 92q-49 22-98 0z"
        fill="url(#hero-body)"
        stroke="#c2d4e6"
        strokeWidth="1.8"
      />
      <rect x="176" y="204" width="68" height="52" rx="14" fill="#f4f9fd" stroke="#cbdaea" strokeWidth="1.4" />
      <circle cx="210" cy="230" r="15" fill="#e7f2fb" stroke="#a9cbe8" strokeWidth="2" />
      <circle cx="210" cy="230" r="6" fill="#7fb0dc" />
      <g fill="#d3e3f2">
        <rect x="188" y="266" width="9" height="12" rx="2.5" />
        <rect x="201" y="266" width="9" height="12" rx="2.5" fill="#a8d9c6" />
        <rect x="214" y="266" width="9" height="12" rx="2.5" />
      </g>

      {/* Cabeza y visor */}
      <g>
        <rect x="196" y="146" width="28" height="16" rx="7" fill="#dbe7f3" stroke="#c2d4e6" strokeWidth="1.4" />
        <rect x="158" y="92" width="104" height="70" rx="30" fill="url(#hero-body)" stroke="#c2d4e6" strokeWidth="1.8" />
        <rect x="170" y="112" width="80" height="32" rx="13" fill="#f2f8fd" stroke="#cbdaea" strokeWidth="1.4" />
        <rect x="178" y="120" width="64" height="16" rx="8" fill="url(#hero-visor)" />
        <circle cx="196" cy="128" r="4" fill="#ffffff" fillOpacity="0.85" />
        <circle cx="224" cy="128" r="4" fill="#ffffff" fillOpacity="0.85" />
      </g>

      {/* Headmount (arnés) */}
      <g fill="none" strokeWidth="5" strokeLinecap="round">
        <path d="M152 118q58-46 116 0" stroke="#b9d3ea" />
      </g>
      <g fill="#eaf2fb" stroke="#b9d3ea" strokeWidth="2">
        <rect x="140" y="106" width="16" height="30" rx="7" />
        <rect x="264" y="106" width="16" height="30" rx="7" />
      </g>
      <circle cx="210" cy="78" r="6" fill="#7fb0dc" />

      {/* Nota minimalista */}
      <g>
        <rect x="26" y="366" width="150" height="28" rx="14" fill="#ffffff" stroke="#dce6f2" />
        <text x="42" y="384" fontFamily="ui-monospace, SFMono-Regular, monospace" fontSize="10.5" fill="#5b7391">
          3 rutas · 1 perfil
        </text>
        <rect x="268" y="366" width="126" height="28" rx="14" fill="#ffffff" stroke="#dce6f2" />
        <text x="284" y="384" fontFamily="ui-monospace, SFMono-Regular, monospace" fontSize="10.5" fill="#5b7391">
          Listo para iniciar
        </text>
      </g>
    </svg>
  );
}
