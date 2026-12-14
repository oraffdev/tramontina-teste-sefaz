import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { ApiErrorSchema } from '../schemas/auth.schema';
import { AnalyticsOverviewSchema, AnalyticsQuerySchema } from '../schemas/analytics.schema';

const c = initContract();

export const analyticsContract = c.router({
  overview: {
    method: 'GET',
    path: '/analytics/overview',
    summary: 'Retorna indicadores consolidados financeiros, nutricionais (NOVA) e tendencias por periodo',
    query: AnalyticsQuerySchema,
    responses: {
      200: AnalyticsOverviewSchema,
      401: ApiErrorSchema,
    },
  },
});

export const healthContract = c.router({
  check: {
    method: 'GET',
    path: '/health',
    summary: 'Healthcheck publico da API, banco PostgreSQL e fila Redis',
    responses: {
      200: z.object({
        status: z.enum(['ok', 'degraded']),
        timestamp: z.string(),
        services: z.object({
          database: z.string(),
          redis: z.string(),
        }),
      }),
    },
  },
});
