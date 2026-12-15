// Fixture común: cada prueba parte de los mismos datos de ejemplo (seed.sql).
import { test as base, expect } from '@playwright/test'
import { resetData } from './support/db'

export const API = `http://localhost:${process.env.E2E_BACKEND_PORT || '3211'}/api`
export const MOODLE = `http://localhost:${process.env.FAKE_MOODLE_PORT || '3212'}`

export const test = base.extend<{ clean: void }>({
  clean: [
    async ({ request }, use) => {
      await resetData()
      await request.post(`${MOODLE}/reset`) // el Moodle falso vuelve a su calendario inicial
      await use()
    },
    { auto: true },
  ],
})
export { expect }
