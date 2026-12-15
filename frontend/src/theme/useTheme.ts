import { useEffect, useState } from 'react'
import {
  ACCENT_STORAGE_KEY,
  SPECIAL_STORAGE_KEY,
  THEME_STORAGE_KEY,
  applyTheme,
  parseAccent,
  parseSpecial,
  parseThemePreference,
  readStored,
  resolveTheme,
  writeStored,
  type Accent,
  type SpecialTheme,
  type ThemePreference,
} from './theme'

// =============================================================================
// useTheme — HOOK que guarda la apariencia y el acento y los aplica a <html>
// =============================================================================
// Un hook es una función "use…" que puede usar otros hooks. Este junta tres
// cosas: estado (qué eligió la persona), un efecto (escribir los atributos en
// <html>) y un oyente del sistema operativo (si el SO pasa a oscuro y la
// preferencia es 'system', la app cambia sola).
// -----------------------------------------------------------------------------

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function useTheme() {
  // useState con FUNCIÓN: se lee localStorage solo en el primer render.
  const [preference, setPreference] = useState<ThemePreference>(() => parseThemePreference(readStored(THEME_STORAGE_KEY)))
  const [accent, setAccent] = useState<Accent>(() => parseAccent(readStored(ACCENT_STORAGE_KEY)))
  const [special, setSpecial] = useState<SpecialTheme>(() => parseSpecial(readStored(SPECIAL_STORAGE_KEY)))
  const [systemDark, setSystemDark] = useState(() => matchMedia(DARK_QUERY).matches)

  // Avisa cuando el sistema operativo cambia entre claro y oscuro.
  useEffect(() => {
    const query = matchMedia(DARK_QUERY)
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // Con un tema especial la app es siempre oscura.
  const resolved = special === 'none' ? resolveTheme(preference, systemDark) : 'dark'

  // Escribe los atributos de <html> cada vez que algo cambia.
  useEffect(() => {
    applyTheme(document.documentElement, resolved, accent, special)
  }, [resolved, accent, special])

  function choosePreference(next: ThemePreference) {
    setPreference(next)
    writeStored(THEME_STORAGE_KEY, next)
  }

  function chooseAccent(next: Accent) {
    setAccent(next)
    writeStored(ACCENT_STORAGE_KEY, next)
  }

  function chooseSpecial(next: SpecialTheme) {
    setSpecial(next)
    writeStored(SPECIAL_STORAGE_KEY, next)
  }

  return { preference, resolved, accent, special, choosePreference, chooseAccent, chooseSpecial }
}
