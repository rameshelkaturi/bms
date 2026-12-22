# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
# Rewrites are resolved at build time, so the backend address must be known here.
ARG TNK_BACKEND_URL=http://backend:8080
ENV TNK_BACKEND_URL=$TNK_BACKEND_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S tnk && adduser -S -G tnk tnk
COPY --from=build --chown=tnk:tnk /app/.next/standalone ./
COPY --from=build --chown=tnk:tnk /app/.next/static ./.next/static
COPY --from=build --chown=tnk:tnk /app/public ./public
USER tnk
EXPOSE 3000
CMD ["node", "server.js"]
