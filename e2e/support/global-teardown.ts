import { dropDatabase } from './db'

// Al terminar se borra la base desechable `studyflow_test_e2e`.
export default async function globalTeardown() {
  if (process.env.E2E_KEEP_DB === 'true') return
  await dropDatabase()
}
