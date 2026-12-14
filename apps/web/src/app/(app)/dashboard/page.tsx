import React from 'react';
import Link from 'next/link';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import { DashboardOverviewLive } from '@/components/analytics/dashboard-overview-live';
import { ReceiptsLiveList } from '@/components/receipts/receipts-live-list';
import { makeQueryClient } from '@/lib/query-client';
import { QUERY_KEYS } from '@/lib/query-keys';
import { getServerApiClients } from '@/lib/tsr-server';

export default async function DashboardPage() {
  const queryClient = makeQueryClient();
  const { directClient } = await getServerApiClients();

  const [analyticsRes, receiptsRes] = await Promise.all([
    directClient.analytics.overview({ query: {} }),
    directClient.receipts.list({ query: { limit: 5 } }),
  ]);

  if (analyticsRes.status === 200) {
    queryClient.setQueryData(QUERY_KEYS.analyticsOverview(), analyticsRes);
  }
  if (receiptsRes.status === 200) {
    queryClient.setQueryData(QUERY_KEYS.receiptsList(), receiptsRes);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <div className="space-y-4 lg:col-span-7">
          <DashboardOverviewLive />
        </div>

        {/* Ultimas Notas Fiscais (Hidratadas via SSR + Atualizacao ao Vivo da Fila) */}
        <section className="space-y-2.5 lg:col-span-5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              Últimas Notas Fiscais
            </h2>
            <Link href="/receipts" className="text-xs font-semibold text-emerald-700">
              Ver todas
            </Link>
          </div>

          <ReceiptsLiveList compact />
        </section>
      </div>
    </HydrationBoundary>
  );
}
