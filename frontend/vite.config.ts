import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // El plugin de Tailwind v4 reemplaza al antiguo archivo tailwind.config.js:
  // detecta solo las clases que usas en tus archivos y genera el CSS necesario.
  plugins: [react(), tailwindcss()],
  server: {
    // PROXY de desarrollo: el navegador pide `/api/...` al MISMO origen que la
    // página (Vite, :5173) y Vite reenvía la petición al backend (:3000).
    // Ventajas: el frontend no tiene que conocer la URL del backend y no hay
    // problemas de CORS aunque Vite arranque en otro puerto (p. ej. 5174).
    // `API_PROXY` permite apuntar a OTRO backend sin tocar este archivo (p. ej. uno de
    // pruebas en el puerto 3999 mientras el de desarrollo sigue en el 3000):
    //   API_PROXY=http://localhost:3999 npm run dev
    proxy: {
      '/api': process.env.API_PROXY ?? 'http://localhost:3000',
    },
  },
})
