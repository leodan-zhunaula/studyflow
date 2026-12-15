// =============================================================================
// theme/theme.ts — lógica PURA del tema (sin React), para poder probarla
// =============================================================================
// Dos preferencias independientes, guardadas en el navegador (localStorage;
// decisión D-05: no forman parte de la API):
//   - apariencia: 'system' (sigue al sistema operativo, por defecto), 'light' o 'dark'
//   - acento:     'red' (por defecto) o 'blue'
// La app las traduce a dos atributos de <html> (data-theme y data-accent) y
// tokens.css hace el resto: cada tema solo cambia los VALORES de las variables.
// -----------------------------------------------------------------------------

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'
export type Accent = 'red' | 'blue'
// Tema especial (pantallas 55–58): sustituye apariencia y acento mientras está activo.
export type SpecialTheme = 'none' | 'pinkfloyd' | 'wholelotta'

export const THEME_STORAGE_KEY = 'studyflow.theme'
export const ACCENT_STORAGE_KEY = 'studyflow.accent'
export const SPECIAL_STORAGE_KEY = 'studyflow.special'

// 'system' no es un tema real: se convierte en claro u oscuro según el sistema.
export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

// Lo guardado puede estar vacío o corrupto (alguien lo editó): cualquier cosa
// que no sea un valor válido cae en el valor por defecto.
export function parseThemePreference(value: string | null): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function parseAccent(value: string | null): Accent {
  return value === 'blue' ? 'blue' : 'red'
}

export function parseSpecial(value: string | null): SpecialTheme {
  return value === 'pinkfloyd' || value === 'wholelotta' ? value : 'none'
}

// `localStorage` puede lanzar (modo privado, almacenamiento bloqueado): en ese
// caso la app sigue funcionando con los valores por defecto.
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento: el cambio vale para esta sesión, pero no se recuerda.
  }
}

// Un tema especial es siempre oscuro; la apariencia y el acento elegidos quedan en pausa (no se
// borran: al volver a «Ninguno» se recuperan).
export function applyTheme(root: HTMLElement, theme: ResolvedTheme, accent: Accent, special: SpecialTheme = 'none'): void {
  root.dataset.theme = special === 'none' ? theme : 'dark'
  root.dataset.accent = accent
  if (special === 'none') delete root.dataset.special
  else root.dataset.special = special
}
