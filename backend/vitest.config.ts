import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Antes de las pruebas: localiza/crea la base de PostgreSQL y falla si no hay (ver el archivo).
    globalSetup: ['./src/testing/pg.globalSetup.ts'],
    // Procesos separados: más estables en Windows con poca memoria virtual.
    pool: 'forks',
  },
})
