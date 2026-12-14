import { z } from 'zod';

export const ReceiptStatusSchema = z.enum([
  'QUEUED',
  'PROCESSING',
  'COOLDOWN_RETRY',
  'COMPLETED',
  'FAILED',
  'MANUAL_REVIEW',
]);

export type ReceiptStatus = z.infer<typeof ReceiptStatusSchema>;

export const ProcessedViaSchema = z.enum([
  'FAST_PATH_3S',
  'QUEUE_WORKER_10S',
  'PENDING',
]);

export type ProcessedVia = z.infer<typeof ProcessedViaSchema>;

export const ItemCategorySchema = z.enum([
  'HORTIFRUTI',
  'PROTEINAS',
  'LATICINIOS',
  'GRAOS_CEREAIS',
  'PADARIA_MASSAS',
  'BEBIDAS',
  'ULTRAPROCESSADOS_DOCES',
  'MERCEARIA_TEMPEROS',
  'LIMPEZA_CASA',
  'HIGIENE_PESSOAL',
  'OUTROS',
]);

export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const NovaGroupSchema = z.enum([
  'IN_NATURA',
  'MINIMAMENTE_PROCESSADO',
  'INGREDIENTE_CULINARIO',
  'PROCESSADO',
  'ULTRAPROCESSADO',
  'NAO_ALIMENTAR',
]);

export type NovaGroup = z.infer<typeof NovaGroupSchema>;

export const ParsedSefazItemSchema = z.object({
  name: z.string().min(1),
  code: z.string().nullable().optional(),
  quantity: z.number().positive(),
  unit: z.string().default('UN'),
  unitPriceCents: z.number().int().nonnegative(),
  totalPriceCents: z.number().int().nonnegative(),
});

export type ParsedSefazItemDto = z.infer<typeof ParsedSefazItemSchema>;

export const ParsedSefazReceiptSchema = z.object({
  accessKey: z.string().nullable().optional(),
  uf: z.string().min(2).max(2).default('RJ'),
  storeName: z.string().min(1),
  storeCnpj: z.string().nullable().optional(),
  storeAddress: z.string().nullable().optional(),
  issuedAt: z.string().nullable().optional(),
  totalAmountCents: z.number().int().nonnegative(),
  discountAmountCents: z.number().int().nonnegative().default(0),
  paymentMethod: z.string().nullable().optional(),
  items: z.array(ParsedSefazItemSchema).min(1),
});

export type ParsedSefazReceiptDto = z.infer<typeof ParsedSefazReceiptSchema>;

export const SmartSwapSchema = z.object({
  originalItem: z.string(),
  suggestedAlternative: z.string(),
  estimatedSavingsCents: z.number().int().nonnegative(),
  healthBenefit: z.string(),
});

export type SmartSwapDto = z.infer<typeof SmartSwapSchema>;

export const ReceiptFeedbackDtoSchema = z.object({
  id: z.string(),
  modelUsed: z.string(),
  nutritionalScore: z.number().int().min(0).max(100),
  financialScore: z.number().int().min(0).max(100),
  summary: z.string(),
  nutritionalHighlights: z.array(z.string()),
  financialHighlights: z.array(z.string()),
  smartSwaps: z.array(SmartSwapSchema),
  createdAt: z.string(),
});

export type ReceiptFeedbackDto = z.infer<typeof ReceiptFeedbackDtoSchema>;

export const ReceiptItemDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string().nullable(),
  quantity: z.number(),
  unit: z.string(),
  unitPriceCents: z.number().int(),
  totalPriceCents: z.number().int(),
  category: ItemCategorySchema,
  novaGroup: NovaGroupSchema,
});

export type ReceiptItemDto = z.infer<typeof ReceiptItemDtoSchema>;

export const ReceiptSummaryDtoSchema = z.object({
  id: z.string(),
  qrCodeUrl: z.string(),
  accessKey: z.string().nullable(),
  uf: z.string().nullable(),
  status: ReceiptStatusSchema,
  cooldownFlag: z.boolean(),
  attempts: z.number().int(),
  nextRetryAt: z.string().nullable(),
  lastError: z.string().nullable(),
  storeName: z.string().nullable(),
  storeCnpj: z.string().nullable(),
  issuedAt: z.string().nullable(),
  totalAmountCents: z.number().int().nullable(),
  discountAmountCents: z.number().int().nullable(),
  paymentMethod: z.string().nullable(),
  processedVia: ProcessedViaSchema,
  itemCount: z.number().int(),
  nutritionalScore: z.number().int().nullable(),
  financialScore: z.number().int().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ReceiptSummaryDto = z.infer<typeof ReceiptSummaryDtoSchema>;

export const ReceiptDetailDtoSchema = ReceiptSummaryDtoSchema.extend({
  storeAddress: z.string().nullable(),
  items: z.array(ReceiptItemDtoSchema),
  feedback: ReceiptFeedbackDtoSchema.nullable(),
});

export type ReceiptDetailDto = z.infer<typeof ReceiptDetailDtoSchema>;

export const IngestParsedReceiptBodySchema = z.object({
  qrCodeUrl: z.string().min(4),
  parsed: ParsedSefazReceiptSchema,
});

export type IngestParsedReceiptBodyDto = z.infer<typeof IngestParsedReceiptBodySchema>;

export const EnqueueReceiptBodySchema = z.object({
  qrCodeUrl: z.string().min(4),
  reason: z.string().optional(),
});

export type EnqueueReceiptBodyDto = z.infer<typeof EnqueueReceiptBodySchema>;

export const ReceiptMutationResponseSchema = z.object({
  receipt: ReceiptDetailDtoSchema,
  deduplicated: z.boolean(),
});

export type ReceiptMutationResponseDto = z.infer<typeof ReceiptMutationResponseSchema>;

export const ListReceiptsQuerySchema = z.object({
  status: ReceiptStatusSchema.optional(),
  category: ItemCategorySchema.optional(),
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type ListReceiptsQueryDto = z.infer<typeof ListReceiptsQuerySchema>;

export const ListReceiptsResponseSchema = z.object({
  items: z.array(ReceiptSummaryDtoSchema),
  activeQueueCount: z.number().int(),
});

export type ListReceiptsResponseDto = z.infer<typeof ListReceiptsResponseSchema>;
