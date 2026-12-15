import type { SpecialTheme } from '../theme/theme'

// =============================================================================
// ThemeBackdrop — la ilustración de fondo de los temas especiales (pantallas 55–58)
// =============================================================================
// Un SVG fijo detrás de toda la app (`.sf-backdrop`, z-index negativo). Es solo decoración:
// `aria-hidden` y sin eventos. Se dibuja en una cuadrícula de 1440 × 900 y se ancla abajo (Pink
// Floyd, el prisma) o arriba a la derecha (Whole Lotta Red, las gotas), para que se vea en
// cualquier tamaño de ventana.
// -----------------------------------------------------------------------------

// Bandas del espectro de Pink Floyd: salen finas del prisma y se abren hacia la derecha.
const SPECTRUM = ['#ee2a24', '#f7941d', '#ffd400', '#4cb648', '#00aeef', '#8e82d9']

function PinkFloyd() {
  return (
    <svg className="size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="pf-beam" x1="0" x2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.95" />
        </linearGradient>
        <radialGradient id="pf-glow" cx="1" cy="1" r="0.55">
          <stop offset="0" stopColor="#f7941d" stopOpacity="0.28" />
          <stop offset="1" stopColor="#f7941d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#pf-glow)" />
      {SPECTRUM.map((color, i) => (
        <polygon
          key={color}
          points={`770,${738 + i * 3} 1440,${555 + i * 38.5} 1440,${593.5 + i * 38.5} 770,${741 + i * 3}`}
          fill={color}
          opacity="0.85"
        />
      ))}
      <polygon points="268,834 640,739 640,745 268,838" fill="url(#pf-beam)" />
      <polygon points="700,633 842,860 558,860" fill="#0b0d14" fillOpacity="0.7" stroke="#cfd3dc" strokeOpacity="0.8" strokeWidth="2" />
    </svg>
  )
}

// Gotas de sangre: [x, largo, ancho] desde el borde superior.
const DRIPS: Array<[number, number, number]> = [
  [647, 38, 12],
  [703, 20, 8],
  [768, 62, 18],
  [840, 34, 10],
  [913, 46, 14],
  [989, 24, 8],
  [1070, 80, 20],
  [1135, 30, 10],
  [1217, 52, 16],
  [1296, 26, 10],
  [1358, 66, 12],
]

function WholeLottaRed() {
  return (
    <svg className="size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">
      <defs>
        <radialGradient id="wl-glow" cx="1" cy="0.25" r="0.7">
          <stop offset="0" stopColor="#c20500" stopOpacity="0.85" />
          <stop offset="0.55" stopColor="#5a0302" stopOpacity="0.45" />
          <stop offset="1" stopColor="#050404" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wl-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050404" stopOpacity="0" />
          <stop offset="1" stopColor="#3a0605" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#wl-glow)" />
      <rect width="1440" height="900" fill="url(#wl-floor)" />
      <rect x="600" y="0" width="840" height="9" fill="#e10600" />
      {DRIPS.map(([x, length, width]) => (
        <rect key={x} x={x} y="0" width={width} height={length} rx={width / 2} fill="#e10600" />
      ))}
    </svg>
  )
}

export function ThemeBackdrop({ special }: { special: SpecialTheme }) {
  if (special === 'none') return null
  return <div className="sf-backdrop">{special === 'pinkfloyd' ? <PinkFloyd /> : <WholeLottaRed />}</div>
}
