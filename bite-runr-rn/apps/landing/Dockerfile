FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.1 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# Vite reads VITE_* variables at build time, so Railway variables must be
# declared as Docker build args in the stage that runs `pnpm run build`.
ARG VITE_CONVEX_URL
ENV VITE_CONVEX_URL=$VITE_CONVEX_URL

RUN pnpm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
