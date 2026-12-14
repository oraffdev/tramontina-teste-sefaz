FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat wget && corepack enable && corepack prepare pnpm@10.28.1 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY packages/sefaz-parser/package.json ./packages/sefaz-parser/
COPY apps/api/package.json ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
RUN pnpm install --no-frozen-lockfile

FROM deps AS builder
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm --filter @sefaz/contracts build \
  && pnpm --filter @sefaz/sefaz-parser build \
  && pnpm --filter @sefaz/api prisma:generate \
  && pnpm --filter @sefaz/api build

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/dist ./apps/api/dist

WORKDIR /app/apps/api
EXPOSE 3101
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
