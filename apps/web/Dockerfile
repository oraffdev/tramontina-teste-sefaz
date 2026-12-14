FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat wget && corepack enable && corepack prepare pnpm@10.28.1 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/sefaz-parser/package.json ./packages/sefaz-parser/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --no-frozen-lockfile

FROM deps AS builder
ARG NEXT_PUBLIC_APP_URL=http://localhost:3100
ARG BACKEND_INTERNAL_URL=http://api:3101
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV BACKEND_INTERNAL_URL=${BACKEND_INTERNAL_URL}
ENV NEXT_TELEMETRY_DISABLED=1

COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm --filter @sefaz/contracts build \
  && pnpm --filter @sefaz/sefaz-parser build \
  && pnpm --filter @sefaz/web build

FROM node:22-alpine AS runner
RUN apk add --no-cache libc6-compat wget
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3100
ENV HOSTNAME=0.0.0.0

COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static

EXPOSE 3100
CMD ["node", "apps/web/server.js"]
