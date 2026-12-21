FROM node:26-slim AS build
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN npm install --global pnpm@12.23.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @nak/frontend build

FROM build AS backend
ENV NODE_ENV=production
ENV PATH="/app/apps/backend/node_modules/.bin:${PATH}"
WORKDIR /app/apps/backend
USER node
CMD ["tsx", "src/main.ts"]

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/frontend/dist /srv
