import type {
  Receipt,
  ReceiptFeedback,
  ReceiptItem,
} from '@prisma/client';
import type {
  ReceiptDetailDto,
  ReceiptFeedbackDto,
  ReceiptItemDto,
  ReceiptSummaryDto,
  SmartSwapDto,
} from '@sefaz/contracts';

export type ReceiptWithRelations = Receipt & {
  items: ReceiptItem[];
  feedback: ReceiptFeedback | null;
};

export type ReceiptWithSummaryRelations = Receipt & {
  _count?: { items: number };
  items?: ReceiptItem[];
  feedback: Pick<ReceiptFeedback, 'nutritionalScore' | 'financialScore'> | null;
};

export function toReceiptSummaryDto(entity: ReceiptWithSummaryRelations): ReceiptSummaryDto {
  const itemCount = entity._count?.items ?? entity.items?.length ?? 0;
  return {
    id: entity.id,
    qrCodeUrl: entity.qrCodeUrl,
    accessKey: entity.accessKey,
    uf: entity.uf,
    status: entity.status,
    cooldownFlag: entity.cooldownFlag,
    attempts: entity.attempts,
    nextRetryAt: entity.nextRetryAt ? entity.nextRetryAt.toISOString() : null,
    lastError: entity.lastError,
    storeName: entity.storeName,
    storeCnpj: entity.storeCnpj,
    issuedAt: entity.issuedAt ? entity.issuedAt.toISOString() : null,
    totalAmountCents: entity.totalAmountCents,
    discountAmountCents: entity.discountAmountCents,
    paymentMethod: entity.paymentMethod,
    processedVia: entity.processedVia,
    itemCount,
    nutritionalScore: entity.feedback?.nutritionalScore ?? null,
    financialScore: entity.feedback?.financialScore ?? null,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

export function toReceiptDetailDto(entity: ReceiptWithRelations): ReceiptDetailDto {
  const summary = toReceiptSummaryDto(entity);

  const items: ReceiptItemDto[] = entity.items.map((item) => ({
    id: item.id,
    name: item.name,
    code: item.code,
    quantity: item.quantity,
    unit: item.unit,
    unitPriceCents: item.unitPriceCents,
    totalPriceCents: item.totalPriceCents,
    category: item.category,
    novaGroup: item.novaGroup,
  }));

  const feedback: ReceiptFeedbackDto | null = entity.feedback
    ? {
        id: entity.feedback.id,
        modelUsed: entity.feedback.modelUsed,
        nutritionalScore: entity.feedback.nutritionalScore,
        financialScore: entity.feedback.financialScore,
        summary: entity.feedback.summary,
        nutritionalHighlights: asStringArray(entity.feedback.nutritionalHighlights),
        financialHighlights: asStringArray(entity.feedback.financialHighlights),
        smartSwaps: asSmartSwapArray(entity.feedback.smartSwaps),
        createdAt: entity.feedback.createdAt.toISOString(),
      }
    : null;

  return {
    ...summary,
    storeAddress: entity.storeAddress,
    items,
    feedback,
  };
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function asSmartSwapArray(value: unknown): SmartSwapDto[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => {
    const rec = (v ?? {}) as Record<string, unknown>;
    return {
      originalItem: String(rec.originalItem ?? ''),
      suggestedAlternative: String(rec.suggestedAlternative ?? ''),
      estimatedSavingsCents: Math.max(0, Math.round(Number(rec.estimatedSavingsCents) || 0)),
      healthBenefit: String(rec.healthBenefit ?? ''),
    };
  });
}
