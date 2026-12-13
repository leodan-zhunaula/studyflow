# Imagen de producción/desarrollo del backend StudyFlow.
# La clave de cifrado (MOODLE_ENCRYPTION_KEY) y DATABASE_URL NO se incluyen
# en la imagen: se inyectan en tiempo de ejecución desde variables de entorno.
FROM node:22-alpine AS builder

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY db ./db
RUN npm run build

FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/db ./db

EXPOSE 3000
CMD ["node", "dist/server.js"]
