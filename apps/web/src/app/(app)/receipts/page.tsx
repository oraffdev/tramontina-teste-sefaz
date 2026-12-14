import React from 'react';
import Link from 'next/link';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import { ReceiptStatusSchema, type ReceiptStatus } from '@sefaz/contracts';
import { ScanTriggerButton } from '@/components/layout/mobile-bottom-nav';
import { ReceiptsLiveList } from '@/components/receipts/receipts-live-list';
import { makeQueryClient } from '@/lib/query-client';
import { QUERY_KEYS } from '@/lib/query-keys';
import { getServerApiClients } from '@/lib/tsr-server';

const STATUS_FILTERS: Array<{ label: string; value?: ReceiptStatus }> = [
  { label: 'Todas' },
  { label: 'Concluídas', value: 'COMPLETED' },
  { label: 'Na Fila', value: 'QUEUED' },
  { label: 'Cooldown 5m', value: 'COOLDOWN_RETRY' },
  { label: 'Com Falha', value: 'FAILED' },
];

export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const resolvedParams = await searchParams;
  const parsedStatus = ReceiptStatusSchema.safeParse(resolvedParams.status);
  const statusFilter = parsedStatus.success ? parsedStatus.data : undefined;

  const queryClient = makeQueryClient();
  const { directClient } = await getServerApiClients();

  const listRes = await directClient.receipts.list({
    query: {
      ...(statusFilter ? { status: statusFilter } : {}),
      limit: 40,
    },
  });

  if (listRes.status === 200) {
    queryClient.setQueryData(QUERY_KEYS.receiptsList({ status: statusFilter }), listRes);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">Minhas Notas NFC-e</h1>
            <p className="text-xs text-slate-500">
              Histórico completo da SEFAZ e fila em segundo plano
            </p>
          </div>
          <ScanTriggerButton
            label="Nova nota"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white shadow-xs"
          />
        </div>

        {/* Filtros Server-Side (Zero JS extra) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {STATUS_FILTERS.map((f) => {
            const active = f.value === statusFilter;
            const href = f.value ? `/receipts?status=${f.value}` : '/receipts';
            return (
              <Link
                key={f.label}
                href={href}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </Link>
            );
          })}
        </div>

        <ReceiptsLiveList filters={{ status: statusFilter }} />
      </div>
    </HydrationBoundary>
  );
}
