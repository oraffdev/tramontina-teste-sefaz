'use client';

import React from 'react';
import { Apple, Flame, PiggyBank, ShieldAlert, TrendingUp } from 'lucide-react';
import { formatCentsToBrl, getScoreTone } from '@/lib/format';
import { QUERY_KEYS } from '@/lib/query-keys';
import { tsr } from '@/lib/tsr-client';

export function AnalyticsOverviewLive() {
  const { data } = tsr.analytics.overview.useQuery({
    queryKey: QUERY_KEYS.analyticsOverview(),
    queryData: { query: {} },
    refetchOnMount: 'always',
    refetchInterval: (query) => {
      const qs = query.state.data?.body?.queueSummary;
      const active =
        (qs?.queuedCount ?? 0) + (qs?.processingCount ?? 0) + (qs?.cooldownRetryCount ?? 0);
      return active > 0 ? 3500 : false;
    },
  });

  const overview = data?.body ?? null;

  if (!overview) {
    return (
      <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-slate-200">
        <p className="text-sm text-slate-600">Não foi possível carregar os indicadores.</p>
      </div>
    );
  }

  const nutTone = getScoreTone(overview.nutritional.averageNutritionalScore);
  const finTone = getScoreTone(overview.financial.averageFinancialScore);

  const novaBars = [
    {
      label: 'In Natura (Frutas, Verduras, Ovos, Carnes)',
      pct: overview.nutritional.inNaturaPercent,
      color: 'bg-emerald-500',
    },
    {
      label: 'Minimamente Processados (Arroz, Feijão, Aveia)',
      pct: overview.nutritional.minimallyProcessedPercent,
      color: 'bg-teal-500',
    },
    {
      label: 'Ingredientes Culinários (Azeite, Sal, Café)',
      pct: overview.nutritional.culinaryIngredientsPercent,
      color: 'bg-sky-500',
    },
    {
      label: 'Processados (Queijos, Pães)',
      pct: overview.nutritional.processedPercent,
      color: 'bg-amber-500',
    },
    {
      label: 'Ultraprocessados (Refrigerantes, Biscoitos, Snacks)',
      pct: overview.nutritional.ultraprocessedPercent,
      color: 'bg-rose-500',
    },
    {
      label: 'Não Alimentares (Limpeza & Higiene)',
      pct: overview.nutritional.nonFoodPercent,
      color: 'bg-slate-400',
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <div>
        <h1 className="text-lg lg:text-2xl font-extrabold text-slate-900">
          Saúde & Gastos ({overview.month})
        </h1>
        <p className="text-xs lg:text-sm text-slate-500">
          Balanço nutricional (classificação NOVA) e eficiência financeira das suas compras
        </p>
      </div>

      {/* Linha 1 Desktop: Resumo Duplo + Impacto Cruzado */}
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-5 lg:items-stretch">
        {/* Resumo Duplo */}
        <section className="grid grid-cols-2 gap-2.5 lg:col-span-5 lg:gap-4">
          <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200/80 shadow-xs flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-slate-500">Score Nutricional</span>
            <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl lg:text-3xl font-black text-slate-900 tabular-nums">
                {overview.nutritional.averageNutritionalScore ?? '--'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${nutTone.bg} ${nutTone.text}`}
              >
                {nutTone.label}
              </span>
            </div>
            <p className="text-[11px] text-emerald-700 font-medium mt-1">
              {overview.nutritional.healthyFoodSharePercent}% comida de verdade
            </p>
          </div>

          <div className="rounded-3xl bg-white p-4 ring-1 ring-slate-200/80 shadow-xs flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-slate-500">Score Financeiro</span>
            <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
              <span className="text-2xl lg:text-3xl font-black text-slate-900 tabular-nums">
                {overview.financial.averageFinancialScore ?? '--'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${finTone.bg} ${finTone.text}`}
              >
                {finTone.label}
              </span>
            </div>
            <p className="text-[11px] text-sky-700 font-medium mt-1">
              Descontos: {formatCentsToBrl(overview.financial.totalDiscountsCents)}
            </p>
          </div>
        </section>

        {/* Alerta Nutricional & Impacto Financeiro dos Ultraprocessados */}
        <section className="rounded-3xl bg-slate-900 text-white p-4 xs:p-5 shadow-md space-y-3 lg:col-span-7">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-300 uppercase tracking-wider">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>Impacto Cruzado: Bolso &times; Nutrição</span>
        </div>
        <p className="text-xs xs:text-sm text-slate-200 leading-relaxed">
          {overview.nutritional.mainAlert}
        </p>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div className="rounded-2xl bg-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-rose-300 font-semibold">
              <Flame className="h-3.5 w-3.5" /> Gasto Ultraprocessados
            </div>
            <p className="text-base font-extrabold tabular-nums mt-0.5">
              {formatCentsToBrl(overview.financial.ultraprocessedSpendCents)}
            </p>
            <span className="text-[10px] text-slate-300">
              {overview.financial.ultraprocessedSpendPercent}% de tudo o que comprou
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 p-3">
            <div className="flex items-center gap-1 text-[11px] text-emerald-300 font-semibold">
              <PiggyBank className="h-3.5 w-3.5" /> Economia Potencial
            </div>
            <p className="text-base font-extrabold tabular-nums mt-0.5">
              {formatCentsToBrl(Math.round(overview.financial.ultraprocessedSpendCents * 0.4))}
            </p>
            <span className="text-[10px] text-slate-300">Substituindo por itens naturais</span>
          </div>
        </div>
      </section>
      </div>

      {/* Linha 2 Desktop: Qualidade NOVA + Gastos por Categoria lado a lado */}
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-5 lg:items-start">
      {/* Distribuicao Alimentar NOVA */}
      <section className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 mb-3">
          <Apple className="h-4 w-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">Qualidade da Cesta (Padrão NOVA)</h2>
        </div>

        <div className="space-y-3">
          {novaBars.map((bar) => (
            <div key={bar.label}>
              <div className="flex items-center justify-between text-xs mb-1 gap-2">
                <span className="text-slate-700 font-medium truncate">{bar.label}</span>
                <span className="font-bold text-slate-900 tabular-nums shrink-0">{bar.pct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${bar.color}`}
                  style={{ width: `${Math.min(100, bar.pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Gastos por Categoria de Mercado */}
      <section className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Gastos por Categoria</h2>
        {overview.byCategory.length === 0 ? (
          <p className="text-xs text-slate-500">
            Escaneie notas fiscais para visualizar a divisão de gastos por categoria.
          </p>
        ) : (
          <div className="space-y-3">
            {overview.byCategory.map((cat) => (
              <div key={cat.category} className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-800 truncate">{cat.label}</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatCentsToBrl(cat.totalCents)} ({cat.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{ width: `${Math.min(100, cat.percentage)}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </div>

      {/* Evolucao Semanal */}
      <section className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 mb-3">
          <TrendingUp className="h-4 w-4 text-sky-600" />
          <h2 className="text-sm font-bold text-slate-900">Evolução por Semana do Mês</h2>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {overview.weeklyTrend.map((w) => (
            <div
              key={w.weekLabel}
              className="rounded-2xl bg-slate-50 p-2.5 text-center ring-1 ring-slate-200/60"
            >
              <span className="text-[10px] font-bold uppercase text-slate-500 block">
                {w.weekLabel}
              </span>
              <span className="text-xs font-extrabold text-slate-900 tabular-nums block mt-1">
                {formatCentsToBrl(w.spentCents)}
              </span>
              <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">
                Nutri: {w.nutritionalScore ?? '--'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
