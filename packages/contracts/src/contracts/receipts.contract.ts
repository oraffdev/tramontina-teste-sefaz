import { initContract } from '@ts-rest/core';
import { z } from 'zod';
import { ApiErrorSchema } from '../schemas/auth.schema';
import {
  EnqueueReceiptBodySchema,
  IngestParsedReceiptBodySchema,
  ListReceiptsQuerySchema,
  ListReceiptsResponseSchema,
  ReceiptDetailDtoSchema,
  ReceiptMutationResponseSchema,
} from '../schemas/receipt.schema';

const c = initContract();

export const receiptsContract = c.router({
  ingestParsed: {
    method: 'POST',
    path: '/receipts/ingest-parsed',
    summary:
      'Persiste nota fiscal ja consultada pelo frontend em <= 3s, categoriza itens e gera feedback IA imediatamente',
    body: IngestParsedReceiptBodySchema,
    responses: {
      201: ReceiptMutationResponseSchema,
      200: ReceiptMutationResponseSchema,
      400: ApiErrorSchema,
      401: ApiErrorSchema,
    },
  },
  enqueue: {
    method: 'POST',
    path: '/receipts/enqueue',
    summary:
      'Salva URL/QRCode na fila BullMQ quando a SEFAZ excede 3s no frontend (worker tenta com timeout de 10s + cooldown de 5 min)',
    body: EnqueueReceiptBodySchema,
    responses: {
      202: ReceiptMutationResponseSchema,
      200: ReceiptMutationResponseSchema,
      400: ApiErrorSchema,
      401: ApiErrorSchema,
    },
  },
  list: {
    method: 'GET',
    path: '/receipts',
    summary: 'Lista notas fiscais do usuario e status atual da fila',
    query: ListReceiptsQuerySchema,
    responses: {
      200: ListReceiptsResponseSchema,
      401: ApiErrorSchema,
    },
  },
  getById: {
    method: 'GET',
    path: '/receipts/:id',
    summary: 'Busca detalhes completos da nota fiscal, itens categorizados e feedback Gemini',
    pathParams: z.object({ id: z.string() }),
    responses: {
      200: ReceiptDetailDtoSchema,
      401: ApiErrorSchema,
      404: ApiErrorSchema,
    },
  },
  retry: {
    method: 'POST',
    path: '/receipts/:id/retry',
    summary: 'Reenvia manualmente uma nota com falha ou em espera para a fila da SEFAZ',
    pathParams: z.object({ id: z.string() }),
    body: c.noBody(),
    responses: {
      200: ReceiptDetailDtoSchema,
      400: ApiErrorSchema,
      401: ApiErrorSchema,
      404: ApiErrorSchema,
    },
  },
  remove: {
    method: 'DELETE',
    path: '/receipts/:id',
    summary: 'Remove uma nota fiscal do historico do usuario',
    pathParams: z.object({ id: z.string() }),
    body: c.noBody(),
    responses: {
      200: z.object({ deleted: z.boolean() }),
      401: ApiErrorSchema,
      404: ApiErrorSchema,
    },
  },
});
