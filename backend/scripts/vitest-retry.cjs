// =============================================================================
// scripts/vitest-retry.cjs — Ejecuta Vitest y reintenta SOLO ante un fallo conocido del propio Vitest
// =============================================================================
// En Windows, Vitest a veces falla al cargar un archivo recién creado o modificado con
//   «Vitest failed to find the runner»  o  «Cannot read properties of undefined (reading 'config')»
// aunque el código esté bien; al repetir pasa. Es un fallo intermitente del ejecutor, no de las pruebas.
// Este script repite la ejecución (hasta 3 veces) únicamente si aparece esa firma. Un fallo real de una
// prueba (aserción, tiempo agotado, error de tipos…) NO se reintenta: sale rojo a la primera.
// Uso: node scripts/vitest-retry.cjs run [filtros y opciones de vitest]
// -----------------------------------------------------------------------------
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const root = fs.realpathSync.native(path.join(__dirname, '..'))
const bin = path.join(root, 'node_modules', 'vitest', 'vitest.mjs')
const FLAKY = [/Vitest failed to find the runner/, /Vitest failed to find the current suite/, /Cannot read properties of undefined \(reading 'config'\)/]
const MAX_ATTEMPTS = 3

let result
for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
  result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd: root, encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  const knownFlake = result.status !== 0 && FLAKY.some((re) => re.test(output))
  if (!knownFlake || attempt === MAX_ATTEMPTS) {
    process.stdout.write(result.stdout ?? '')
    process.stderr.write(result.stderr ?? '')
    break
  }
  console.warn(`\n⚠ Fallo intermitente conocido de Vitest (intento ${attempt}/${MAX_ATTEMPTS}). Se repite…\n`)
}
process.exit(result.status ?? 1)
