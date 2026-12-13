// Opciones de «Cuánto antes avisarme» (Figma: «1 día y 1 hora antes») y de hora.
// Los minutos son los de `Settings.reminderOffsets` (contrato § 2.4).

export interface OffsetPreset {
  label: string
  minutes: number[]
}

export const OFFSET_PRESETS: OffsetPreset[] = [
  { label: '1 hora antes', minutes: [60] },
  { label: '1 día antes', minutes: [1440] },
  { label: '1 día y 1 hora antes', minutes: [1440, 60] },
  { label: '2 días, 1 día y 1 hora antes', minutes: [2880, 1440, 60] },
  { label: '1 semana, 1 día y 1 hora antes', minutes: [10080, 1440, 60] },
]

const key = (minutes: number[]) => minutes.join(',')

export function findOffsetPreset(minutes: number[]): OffsetPreset | undefined {
  return OFFSET_PRESETS.find((preset) => key(preset.minutes) === key(minutes))
}

// Texto para unos minutos que no están entre los presets (p. ej. editados a mano en la API).
export function describeOffsets(minutes: number[]): string {
  return minutes.map((m) => (m % 1440 === 0 ? `${m / 1440} d` : m % 60 === 0 ? `${m / 60} h` : `${m} min`)).join(', ') + ' antes'
}

// Cada media hora, de 00:00 a 23:30.
export const TIME_OPTIONS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 === 0 ? '00' : '30'}`)
