import type { ItemCategory, ReceiptStatus } from '@sefaz/contracts';

export const QUERY_KEYS = {
  me: ['auth', 'me'] as const,
  receiptsRoot: ['receipts'] as const,
  receiptsList: (filters?: {
    status?: ReceiptStatus;
    category?: ItemCategory;
    month?: string;
  }) =>
    [
      'receipts',
      'list',
      filters?.status ?? 'ALL',
      filters?.category ?? 'ALL',
      filters?.month ?? 'ALL',
    ] as const,
  receiptDetail: (id: string) => ['receipts', 'detail', id] as const,
  analyticsOverview: (month?: string) => ['analytics', 'overview', month ?? 'CURRENT'] as const,
};
