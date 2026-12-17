// Normaliza para buscar: sin tildes y en minúsculas, así «calculo» encuentra «Cálculo».
// `NFD` separa la letra de su tilde y `\p{M}` borra esas marcas (necesita la bandera `u`).
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

// ¿El texto contiene lo buscado, sin distinguir mayúsculas ni tildes?
export function matches(text: string, query: string): boolean {
  return fold(text).includes(fold(query.trim()))
}
