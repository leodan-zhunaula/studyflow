export interface SubjectColorPreset {
  id: string
  label: string
  dotClass: string
  pillClass: string
}

export const SUBJECT_PRESET_COLORS: SubjectColorPreset[] = [
  {
    id: 'blue',
    label: 'Azul Eléctrico',
    dotClass: 'bg-blue-400',
    pillClass: 'bg-blue-500/15 text-blue-300 border border-blue-500/30',
  },
  {
    id: 'cyan',
    label: 'Cian Neón',
    dotClass: 'bg-cyan-400',
    pillClass: 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30',
  },
  {
    id: 'indigo',
    label: 'Índigo Profundo',
    dotClass: 'bg-indigo-400',
    pillClass: 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30',
  },
  {
    id: 'emerald',
    label: 'Esmeralda Tech',
    dotClass: 'bg-emerald-400',
    pillClass: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
  },
  {
    id: 'purple',
    label: 'Púrpura Cuántico',
    dotClass: 'bg-purple-400',
    pillClass: 'bg-purple-500/15 text-purple-300 border border-purple-500/30',
  },
  {
    id: 'rose',
    label: 'Rosa Láser',
    dotClass: 'bg-rose-400',
    pillClass: 'bg-rose-500/15 text-rose-300 border border-rose-500/30',
  },
  {
    id: 'amber',
    label: 'Ámbar Plasma',
    dotClass: 'bg-amber-400',
    pillClass: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
  },
  {
    id: 'sky',
    label: 'Cielo Frío',
    dotClass: 'bg-sky-400',
    pillClass: 'bg-sky-500/15 text-sky-300 border border-sky-500/30',
  },
]
