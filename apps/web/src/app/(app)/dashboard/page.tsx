import React from 'react';
import Link from 'next/link';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  HeartPulse,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { ScanTriggerButton } from '@/components/layout/mobile-bottom-nav';
import { ReceiptsLiveList } from '@/components/receipts/receipts-live-list';
import { formatCentsToBrl, getScoreTone } from '@/lib/format';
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

  const overview = analyticsRes.status === 200 ? analyticsRes.body : null;
  const nutTone = getScoreTone(overview?.nutritional.averageNutritionalScore);
  const finTone = getScoreTone(overview?.financial.averageFinancialScore);
  const budgetPct = Math.min(100, overview?.financial.budgetUsagePercent ?? 0);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="space-y-4">
        {/* Card Principal de Orcamento & Acao Rapida */}
        <section className="rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-950 to-slate-900 text-white p-4 xs:p-5 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Gastos no mês ({overview?.month ?? 'Atual'})
              </span>
              <div className="text-2xl xs:text-3xl font-black tabular-nums mt-0.5">
                {formatCentsToBrl(overview?.financial.totalSpentCents ?? 0)}
              </div>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                de {formatCentsToBrl(overview?.financial.monthlyBudgetCents ?? 0)} planejados (
                {overview?.financial.budgetUsagePercent ?? 0}%)
              </p>
            </div>
            <span className="rounded-2xl bg-white/10 px-2.5 py-1 text-xs font-bold tabular-nums">
              {overview?.financial.receiptCount ?? 0} notas
            </span>
          </div>

          {/* Barra de Progresso do Orcamento */}
          <div className="mt-3.5 h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                (overview?.financial.budgetUsagePercent ?? 0) > 90
                  ? 'bg-rose-400'
                  : (overview?.financial.budgetUsagePercent ?? 0) > 75
                    ? 'bg-amber-300'
                    : 'bg-emerald-400'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[11px] text-slate-300">
              Ticket médio:{' '}
              <strong className="text-white tabular-nums">
                {formatCentsToBrl(overview?.financial.averageTicketCents ?? 0)}
              </strong>
            </div>
            <ScanTriggerButton
              label="Ler QR Code NFC-e"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold text-xs px-3.5 py-2 shadow-md transition"
            />
          </div>
        </section>

        {/* Scores Consolidados de Saude Nutricional & Financeira */}
        <section className="grid grid-cols-2 gap-2.5">
          <Link
            href="/analytics"
            className="rounded-3xl bg-white p-3.5 xs:p-4 ring-1 ring-slate-200/80 shadow-xs block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">Saúde Nutricional</span>
              <HeartPulse className="h-4 w-4 text-emerald-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {overview?.nutritional.averageNutritionalScore ?? '--'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${nutTone.bg} ${nutTone.text}`}
              >
                {nutTone.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {overview?.nutritional.healthyFoodSharePercent ?? 0}% alimentos naturais
            </p>
          </Link>

          <Link
            href="/analytics"
            className="rounded-3xl bg-white p-3.5 xs:p-4 ring-1 ring-slate-200/80 shadow-xs block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">Saúde Financeira</span>
              <Wallet className="h-4 w-4 text-sky-600 shrink-0" />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {overview?.financial.averageFinancialScore ?? '--'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${finTone.bg} ${finTone.text}`}
              >
                {finTone.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Ultraprocessados: {overview?.financial.ultraprocessedSpendPercent ?? 0}%
            </p>
          </Link>
        </section>

        {/* Insight / Alerta da IA Gemini */}
        {overview && (
          <section className="rounded-3xl bg-white p-4 ring-1 ring-slate-200/80 shadow-xs">
            <div className="flex items-start gap-2.5">
              <div className="h-9 w-9 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                {overview.nutritional.ultraprocessedPercent > 28 ? (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Diagnóstico Inteligente
                  </h2>
                  <Link
                    href="/analytics"
                    className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-0.5"
                  >
                    Detalhes <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                  {overview.recentFeedbackTip || overview.nutritional.mainAlert}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Ultimas Notas Fiscais (Hidratadas via SSR + Atualizacao ao Vivo da Fila) */}
        <section className="space-y-2.5">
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
