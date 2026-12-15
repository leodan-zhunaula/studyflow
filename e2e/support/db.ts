// Acceso tipado a la base E2E desde las pruebas (reset y consultas de comprobación).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pg = require('./pg.cjs') as {
  resetData: () => Promise<void>
  dropDatabase: () => Promise<void>
  query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
}

export const resetData = pg.resetData
export const dropDatabase = pg.dropDatabase
export const query = pg.query
