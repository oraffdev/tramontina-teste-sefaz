export const SEFAZ_QUEUE_NAME = 'sefaz-receipts';

export interface SefazReceiptJobPayload {
  receiptId: string;
}

export const MAX_SEFAZ_ATTEMPTS = 12;
export const SHORT_RETRY_DELAY_MS = 5_000;
export const DEFAULT_COOLDOWN_DELAY_MS = 5 * 60 * 1000; // 5 minutos
export const DEFAULT_WORKER_TIMEOUT_MS = 10_000; // 10 segundos
