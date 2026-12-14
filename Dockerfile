FROM node:24-alpine AS base

FROM base AS deps

WORKDIR /app

COPY package*.json .

RUN npm ci

FROM deps AS builder

COPY . .

ARG DEPLOYMENT_VERSION
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    RATE_LIMIT_SECRET=build-placeholder-rate-limit-key \
    UPSTASH_REDIS_REST_URL=https://example.invalid \
    UPSTASH_REDIS_REST_TOKEN=build-placeholder \
    npm run build

FROM base AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=8080

COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public

USER node
EXPOSE 8080

CMD ["node", "server.js"]
