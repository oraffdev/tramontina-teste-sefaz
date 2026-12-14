'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import type { ReceiptDetailDto } from '@sefaz/contracts';
import {
  SefazInvalidUrlError,
  SefazTimeoutError,
  fetchAndParseSefazQrCode,
} from '@sefaz/sefaz-parser';
import { getBackendInternalUrl } from '@/lib/auth-cookies';

export type ScanReceiptActionResult =
  | {
      ok: true;
      mode: 'FAST_COMPLETED';
      deduplicated: boolean;
      elapsedMs: number;
      receipt: ReceiptDetailDto;
    }
  | {
      ok: true;
      mode: 'QUEUED_FALLBACK';
      deduplicated: boolean;
      elapsedMs: number;
      reason: string;
      receipt: ReceiptDetailDto;
    }
  | {
      ok: false;
      error: string;
    };

export async function scanSefazQrCodeAction(rawQrCodeUrl: string): Promise<ScanReceiptActionResult> {
  const trimmed = rawQrCodeUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Informe ou escaneie um QR Code válido da NFC-e.' };
  }

  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const backendBase = getBackendInternalUrl();
  const frontendTimeoutMs = Number(process.env.SEFAZ_FRONTEND_TIMEOUT_MS || 3000);
  const startedAt = Date.now();

  try {
    // 1. Consulta direta a SEFAZ pelo servidor do Frontend com timeout estrito de 3s!
    const parsed = await fetchAndParseSefazQrCode(trimmed, {
      timeoutMs: frontendTimeoutMs,
    });

    const ingestRes = await fetch(`${backendBase}/api/v1/receipts/ingest-parsed`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader,
      },
      body: JSON.stringify({
        qrCodeUrl: trimmed,
        parsed,
      }),
      cache: 'no-store',
    });

    if (!ingestRes.ok) {
      const errBody = await ingestRes.json().catch(() => null);
      return {
        ok: false,
        error: errBody?.message || `Erro ao salvar nota no servidor (HTTP ${ingestRes.status})`,
      };
    }

    const data = (await ingestRes.json()) as {
      receipt: ReceiptDetailDto;
      deduplicated: boolean;
    };

    revalidatePath('/dashboard');
    revalidatePath('/receipts');
    revalidatePath('/analytics');

    return {
      ok: true,
      mode: 'FAST_COMPLETED',
      deduplicated: data.deduplicated,
      elapsedMs: Date.now() - startedAt,
      receipt: data.receipt,
    };
  } catch (err) {
    if (err instanceof SefazInvalidUrlError) {
      return { ok: false, error: err.message };
    }

    // 2. Se a SEFAZ nao respondeu dentro de 3s (ou oscilou), salva o QRCode na fila BullMQ do Backend!
    const reason =
      err instanceof SefazTimeoutError
        ? `SEFAZ não respondeu em ${Math.round(frontendTimeoutMs / 1000)}s. Enviada para processamento em fila (tentativas de 10s).`
        : `Portal SEFAZ instável na consulta rápida (${err instanceof Error ? err.message : 'erro'}). Enviada para fila do servidor.`;

    const enqueueRes = await fetch(`${backendBase}/api/v1/receipts/enqueue`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader,
      },
      body: JSON.stringify({
        qrCodeUrl: trimmed,
        reason,
      }),
      cache: 'no-store',
    });

    if (!enqueueRes.ok) {
      const errBody = await enqueueRes.json().catch(() => null);
      return {
        ok: false,
        error: errBody?.message || 'Não foi possível enviar o QR Code para a fila.',
      };
    }

    const data = (await enqueueRes.json()) as {
      receipt: ReceiptDetailDto;
      deduplicated: boolean;
    };

    revalidatePath('/dashboard');
    revalidatePath('/receipts');

    return {
      ok: true,
      mode: 'QUEUED_FALLBACK',
      deduplicated: data.deduplicated,
      elapsedMs: Date.now() - startedAt,
      reason,
      receipt: data.receipt,
    };
  }
}
