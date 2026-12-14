'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronRight,
  Clock,
  Flag,
  HeartPulse,
  Loader2,
  RefreshCw,
  Store,
  Wallet,
} from 'lucide-react';
import type { ItemCategory, ReceiptStatus, ReceiptSummaryDto } from '@sefaz/contracts';
import {
  formatCentsToBrl,
  formatDateTimeBr,
  formatTimeOnlyBr,
  getScoreTone,
  getStatusMeta,
} from '@/lib/format';
import { QUERY_KEYS } from '@/lib/query-keys';
import { tsr } from '@/lib/tsr-client';
import { ScanTriggerButton } from '@/components/layout/mobile-bottom-nav';

export function ReceiptsLiveList({
  filters,
  compact = false,
}: {
  filters?: {
    status?: ReceiptStatus;
    category?: ItemCategory;
    month?: string;
  };
  compact?: boolean;
}) {
  const router = useRouter();
  const tsrQueryClient = tsr.useQueryClient();
  const prevActiveQueueCountRef = useRef<number | null>(null);

  const { data } = tsr.receipts.list.useQuery({
    queryKey: QUERY_KEYS.receiptsList(filters),
    queryData: {
      query: {
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.category ? { category: filters.category } : {}),
        ...(filters?.month ? { month: filters.month } : {}),
        limit: compact ? 5 : 40,
      },
    },
    refetchOnMount: 'always',
    // Ativa atualizacao em tempo real SOMENTE enquanto houver notas na fila ou em cooldown
    refetchInterval: (query) => {
      const count = query.state.data?.body?.activeQueueCount ?? 0;
      return count > 0 ? 3000 : false;
    },
  });

  const activeQueueCount = data?.body?.activeQueueCount ?? 0;

  // Quando uma nota sai da fila (conclui em background), atualiza automaticamente /analytics e /dashboard
  useEffect(() => {
    const prev = prevActiveQueueCountRef.current;
    if (prev !== null && activeQueueCount < prev) {
      void tsrQueryClient.invalidateQueries({ queryKey: ['analytics'] });
      void tsrQueryClient.invalidateQueries({ queryKey: QUERY_KEYS.receiptsRoot });
      router.refresh();
    }
    prevActiveQueueCountRef.current = activeQueueCount;
  }, [activeQueueCount, router, tsrQueryClient]);

  const retryMutation = tsr.receipts.retry.useMutation({
    onSuccess: async () => {
      await tsrQueryClient.invalidateQueries({ queryKey: QUERY_KEYS.receiptsRoot });
    },
  });

  const items: ReceiptSummaryDto[] = data?.body?.items ?? [];

  if (items.length === 0) {
    return (
      <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-slate-200/70 shadow-xs">
        <div className="h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
          <Store className="h-6 w-6" />
        </div>
        <h3 className="text-sm font-bold text-slate-900">Nenhuma nota fiscal por aqui</h3>
        <p className="text-xs text-slate-500 mt-1 mb-4">
          Escaneie o QR Code de uma NFC-e para categorizar itens e receber feedback nutricional e
          financeiro da IA.
        </p>
        <ScanTriggerButton label="Ler primeira nota fiscal" />
      </div>
    );
  }

  return (
    <div
      className={
        compact
          ? 'space-y-2.5'
          : 'space-y-2.5 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3.5'
      }
    >
      {activeQueueCount > 0 && (
        <div
          className={`rounded-2xl bg-sky-50 ring-1 ring-sky-200 px-3.5 py-2.5 flex items-center justify-between gap-2 ${
            compact ? '' : 'lg:col-span-2'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Loader2 className="h-4 w-4 text-sky-600 animate-spin shrink-0" />
            <p className="text-xs font-medium text-sky-900 truncate">
              {activeQueueCount}{' '}
              {activeQueueCount === 1 ? 'nota em processamento' : 'notas em processamento'} na fila
              da SEFAZ
            </p>
          </div>
          <span className="text-[10px] font-semibold text-sky-700 uppercase tracking-wide shrink-0">
            Ao vivo
          </span>
        </div>
      )}

      {items.map((rec) => {
        const statusMeta = getStatusMeta(rec.status);
        const nutTone = getScoreTone(rec.nutritionalScore);
        const finTone = getScoreTone(rec.financialScore);

        return (
          <div
            key={rec.id}
            className="rounded-2xl bg-white p-3.5 xs:p-4 ring-1 ring-slate-200/80 shadow-xs hover:ring-emerald-300 transition"
          >
            <Link href={`/receipts/${rec.id}`} className="block">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.isPending && (
                        <Clock className="h-2.5 w-2.5 animate-pulse shrink-0" />
                      )}
                      {statusMeta.label}
                    </span>
                    {rec.cooldownFlag && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-semibold">
                        <Flag className="h-2.5 w-2.5" />
                        Retry às {formatTimeOnlyBr(rec.nextRetryAt)}
                      </span>
                    )}
                    {rec.uf && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        SEFAZ-{rec.uf}
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {rec.storeName || 'Consultando estabelecimento na SEFAZ...'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {formatDateTimeBr(rec.issuedAt ?? rec.createdAt)}
                    {rec.itemCount > 0 ? ` • ${rec.itemCount} itens` : ''}
                  </p>
                </div>

                <div className="text-right shrink-0 flex items-center gap-1">
                  <div>
                    <div className="text-sm xs:text-base font-extrabold text-slate-900 tabular-nums">
                      {formatCentsToBrl(rec.totalAmountCents)}
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {rec.processedVia === 'FAST_PATH_3S'
                        ? 'Instantânea (<3s)'
                        : rec.processedVia === 'QUEUE_WORKER_10S'
                          ? 'Via fila (10s)'
                          : `Tentativa #${rec.attempts}`}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              </div>

              {rec.status === 'COMPLETED' && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold ring-1 ${nutTone.bg} ${nutTone.text} ${nutTone.ring}`}
                  >
                    <HeartPulse className="h-3.5 w-3.5" />
                    Nutrição: {rec.nutritionalScore ?? '--'}/100
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-semibold ring-1 ${finTone.bg} ${finTone.text} ${finTone.ring}`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Finanças: {rec.financialScore ?? '--'}/100
                  </span>
                </div>
              )}

              {rec.status !== 'COMPLETED' && rec.lastError && (
                <p className="mt-2 text-[11px] text-slate-600 bg-slate-50 rounded-xl px-2.5 py-1.5">
                  {rec.lastError}
                </p>
              )}
            </Link>

            {(rec.status === 'FAILED' ||
              rec.status === 'COOLDOWN_RETRY' ||
              rec.status === 'MANUAL_REVIEW') && (
              <div className="mt-2.5 pt-2 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  disabled={retryMutation.isPending}
                  onClick={() =>
                    retryMutation.mutate({
                      params: { id: rec.id },
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${retryMutation.isPending ? 'animate-spin' : ''}`}
                  />
                  Tentar consulta agora
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
