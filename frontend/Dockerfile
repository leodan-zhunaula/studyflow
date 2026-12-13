# syntax=docker/dockerfile:1
# =============================================================================
# frontend/Dockerfile — imagen del frontend de StudyFlow
# =============================================================================
# Dos etapas (multi-stage):
#   1. «build»: instala dependencias y ejecuta `npm run build` (Vite genera dist/).
#   2. Imagen final: nginx sirviendo SOLO esos archivos estáticos (unos 50 MB, sin
#      Node ni código fuente) y reenviando /api al backend (ver nginx.conf).
# Se construye desde la carpeta frontend/ (el compose lo hace con `context: ./frontend`).
# -----------------------------------------------------------------------------

FROM node:22-alpine AS build
WORKDIR /app

# Primero solo los manifiestos: mientras no cambien las dependencias, Docker reutiliza
# esta capa y no vuelve a ejecutar `npm ci` en cada cambio de código.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Vite lee las variables VITE_* al CONSTRUIR (quedan escritas en el JavaScript), no al
# arrancar el contenedor. Por defecto false = backend real; true = ajustes y conexión
# con Moodle simulados (solo para maquetar sin backend); ver src/api/mode.ts.
ARG VITE_USE_MOCKS=false
ENV VITE_USE_MOCKS=$VITE_USE_MOCKS
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
