// =============================================================================
// server.ts — Punto de entrada del servidor HTTP
// =============================================================================
// Inicializa la app y empieza a escuchar peticiones en el puerto configurado.
// -----------------------------------------------------------------------------

import { createApp } from './app.js'
import { ENV } from './config/env.js'

const app = createApp()

app.listen(ENV.PORT, () => {
  console.log(`🚀 Servidor StudyFlow ejecutándose en http://localhost:${ENV.PORT}`)
  console.log(`📡 Endpoints disponibles en:`)
  console.log(`   - GET    /api/health`)
  console.log(`   - GET    /api/subjects`)
  console.log(`   - GET    /api/tasks`)
  console.log(`   - POST   /api/tasks`)
  console.log(`   - PUT    /api/tasks/:id`)
  console.log(`   - PATCH  /api/tasks/:id/toggle`)
  console.log(`   - DELETE /api/tasks/:id`)
})
