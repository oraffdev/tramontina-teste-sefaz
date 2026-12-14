# NutriFin NFC-e SEFAZ — Monitor Nutricional & Financeiro com IA

Plataforma web para leitura de QR Codes de Notas Fiscais de Consumidor Eletrônicas (**NFC-e / SEFAZ**, padrão **SVRS — RJ, RS, SC, ES e conveniados**), categorização automática de compras, monitoramento de orçamento e feedback nutricional + financeiro via **Google Gemini**.

## Arquitetura

- `packages/contracts` (`@sefaz/contracts`): Contratos `@ts-rest/core` + schemas `Zod` compartilhados ponta a ponta com autocomplete total entre backend e frontend.
- `packages/sefaz-parser` (`@sefaz/sefaz-parser`): Extrator de chave de acesso/UF e parser HTML DANFE NFC-e (SVRS) com `AbortSignal` estrito.
- `apps/api` (`@sefaz/api`): Backend modular em **NestJS** + **Prisma ORM (PostgreSQL)** + **PassportJS JWT via Cookies `HttpOnly`** (guard global em todas as requisições + rotação de refresh token) + **BullMQ (Redis)** + **Swagger OpenAPI** gerado automaticamente dos contratos (`/docs`).
- `apps/web` (`@sefaz/web`): Frontend **Next.js 15 (App Router)** priorizando **React Server Components (RSC)**, Middleware de auto-refresh antes do SSR, **TanStack Query v5** (`HydrationBoundary` + `@ts-rest/react-query/v5`) e layout responsivo.

## Fluxo de Consulta à SEFAZ (3s Fast-Path + Fila 10s + Cooldown de 5 Minutos)

1. **Consulta Rápida no Servidor do Frontend (`<= 3s`):** Ao escanear o QR Code, uma Server Action do Next.js consulta a SEFAZ com timeout estrito de **3 segundos**. Se retornar a tempo, os itens já são salvos no PostgreSQL, categorizados e analisados pela IA, hidratando o cache do TanStack Query na hora.
2. **Fallback em Fila (`> 3s`):** Se a SEFAZ não responder em 3s, o QR Code é salvo e enfileirado no **BullMQ (Redis)**, onde o worker do NestJS tenta buscar os dados com timeout de **10 segundos**.
3. **Cooldown de 5 Minutos (`> 10s`):** Se a consulta do worker exceder 10s, a nota recebe `cooldownFlag = true`, `status = COOLDOWN_RETRY` e `nextRetryAt = +5 min` no PostgreSQL e é agendada no **Delayed ZSET** nativo do BullMQ (`delay: 300_000ms`), evitando polling desnecessário no banco e garantindo visibilidade em tempo real no celular.

## Rodando Localmente com Docker

1. Configure (opcionalmente) sua `GEMINI_API_KEY` no arquivo `.env` (copiado de `.env.example`):
   ```bash
   cp .env.example .env
   ```
2. Suba toda a infraestrutura (`postgres`, `redis`, `api` e `web`) em Docker:
   ```bash
   docker compose up -d --build
   ```
3. Acesse:
   - **No Celular:** execute `pnpm tunnel:url` para obter a URL `https://*.trycloudflare.com` ativa do container `sefaz-tunnel`.
   - **Frontend Local (Next.js):** `http://localhost:3100`
   - **Documentação Swagger OpenAPI (NestJS):** `http://localhost:3101/docs`
   - **Healthcheck da API:** `http://localhost:3101/api/v1/health`
