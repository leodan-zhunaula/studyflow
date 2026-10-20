import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // El plugin de Tailwind v4 reemplaza al antiguo archivo tailwind.config.js:
  // detecta solo las clases que usas en tus archivos y genera el CSS necesario.
  plugins: [react(), tailwindcss()],
})
