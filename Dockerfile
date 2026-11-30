FROM node:24-alpine AS base

FROM base AS deps

WORKDIR /app

COPY package*.json .

RUN npm ci

FROM deps AS builder

COPY . .

RUN npm run build

FROM base AS runner

WORKDIR /app

COPY --from=builder ./app/.next/standalone ./
COPY --from=builder ./app/.next/static ./.next/static
COPY --from=builder ./app/public ./public

CMD ["node" ,"server.js"]
