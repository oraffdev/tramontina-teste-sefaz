'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Flag,
  HeartPulse,
  Loader2,
  RefreshCw,
  Sparkles,
  Store,
  Trash2,
  Wallet,
} from 'lucide-react';
import { CATEGORY_LABELS } from '@sefaz/contracts';
import {
  formatCentsToBrl,
  formatDateTimeBr,
  formatTimeOnlyBr,
  getNovaBadgeMeta,
  getScoreTone,
  getStatusMeta,
} from '@/lib/format';
import { QUERY_KEYS } from '@/lib/query-keys';
import { tsr } from '@/lib/tsr-client';

export function ReceiptDetailLive({ receiptId }: { receiptId: string }) {
  const router = useRouter();
  const tsrQueryClient = tsr.useQueryClient();
  const prevStatusRef = useRef<string | null>(null);

  const { data } = tsr.receipts.getById.useQuery({
    queryKey: QUERY_KEYS.receiptDetail(receiptId),
    queryData: {
      params: { id: receiptId },
    },
    refetchInterval: (query) => {
      const st = query.state.data?.body?.status;
      return st === 'QUEUED' || st === 'PROCESSING' || st === 'COOLDOWN_RETRY' ? 2500 : false;
    },
  });

  const currentStatus = data?.body?.status ?? null;
  useEffect(() => {
    const prev = prevStatusRef.current;
    if (prev && prev !== 'COMPLETED' && currentStatus === 'COMPLETED') {
      void tsrQueryClient.invalidateQueries({ queryKey: ['analytics'] });
      void tsrQueryClient.invalidateQueries({ queryKey: QUERY_KEYS.receiptsRoot });
      router.refresh();
    }
    if (currentStatus) {
      prevStatusRef.current = currentStatus;
    }
  }, [currentStatus, router, tsrQueryClient]);

  const retryMutation = tsr.receipts.retry.useMutation({
    onSuccess: (res) => {
      tsrQueryClient.receipts.getById.setQueryData(QUERY_KEYS.receiptDetail(receiptId), res);
    },
  });

  const deleteMutation = tsr.receipts.remove.useMutation({
    onSuccess: async () => {
      await Promise.all([
        tsrQueryClient.invalidateQueries({ queryKey: QUERY_KEYS.receiptsRoot }),
        tsrQueryClient.invalidateQueries({ queryKey: ['analytics'] }),
      ]);
      router.replace('/receipts');
    },
  });

  const receipt = data?.body;

  if (!receipt) {
    return (
      <div className="rounded-3xl bg-white p-6 text-center ring-1 ring-slate-200">
        <p className="text-sm font-semibold text-slate-700">Nota fiscal não encontrada.</p>
        <Link
          href="/receipts"
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar para notas
        </Link>
      </div>
    );
  }

  const statusMeta = getStatusMeta(receipt.status);
  const nutTone = getScoreTone(receipt.feedback?.nutritionalScore);
  const finTone = getScoreTone(receipt.feedback?.financialScore);

  return (
    <div className="space-y-4">
      {/* Barra de topo */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/receipts"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80"
        >
          <ArrowLeft className="h-4 w-4" />
          Notas
        </Link>

        <button
          type="button"
          disabled={deleteMutation.isPending}
          onClick={() => {
            deleteMutation.mutate({ params: { id: receipt.id } });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 ring-1 ring-slate-200/80"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Excluir
        </button>
      </div>

      {/* Conteudo em 2 colunas no Desktop (Cupom+Itens | Feedback IA) */}
      <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <div className="space-y-4 lg:col-span-5">
      {/* Cabecalho do Cupom Fiscal */}
      <section className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap mb-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
          >
            {statusMeta.label}
          </span>
          {receipt.uf && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              SEFAZ-{receipt.uf}
            </span>
          )}
          {receipt.processedVia === 'FAST_PATH_3S' && (
            <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold">
              Consulta rápida &le;3s
            </span>
          )}
        </div>

        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base xs:text-lg font-extrabold text-slate-900 leading-snug break-words">
              {receipt.storeName || 'Aguardando retorno da SEFAZ...'}
            </h1>
            {receipt.storeCnpj && (
              <p className="text-[11px] text-slate-500">CNPJ {receipt.storeCnpj}</p>
            )}
            {receipt.storeAddress && (
              <p className="text-[11px] text-slate-500 mt-0.5">{receipt.storeAddress}</p>
            )}
          </div>
        </div>

        <div className="mt-4 pt-3.5 border-t border-slate-100 grid grid-cols-2 gap-3">
          <div>
            <span className="text-[11px] text-slate-500 block">Total pago</span>
            <span className="text-xl font-extrabold text-slate-900 tabular-nums">
              {formatCentsToBrl(receipt.totalAmountCents)}
            </span>
            {(receipt.discountAmountCents ?? 0) > 0 && (
              <span className="block text-[11px] font-semibold text-emerald-700">
                Economia de {formatCentsToBrl(receipt.discountAmountCents)} em descontos
              </span>
            )}
          </div>
          <div className="text-right">
            <span className="text-[11px] text-slate-500 block">Emissão & Pagamento</span>
            <span className="text-xs font-semibold text-slate-800 block">
              {formatDateTimeBr(receipt.issuedAt ?? receipt.createdAt)}
            </span>
            {receipt.paymentMethod && (
              <span className="text-[11px] text-slate-500 block mt-0.5">
                {receipt.paymentMethod}
              </span>
            )}
          </div>
        </div>

        {receipt.accessKey && (
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block">
              Chave de Acesso NFC-e
            </span>
            <span className="text-[11px] font-mono text-slate-600 break-all">
              {receipt.accessKey}
            </span>
          </div>
        )}
      </section>

      {/* Card de Estado da Fila (se ainda nao concluida) */}
      {receipt.status !== 'COMPLETED' && (
        <section className="rounded-3xl bg-amber-50/90 ring-1 ring-amber-200 p-4 xs:p-5 space-y-3">
          <div className="flex items-start gap-3">
            {receipt.status === 'QUEUED' || receipt.status === 'PROCESSING' ? (
              <Loader2 className="h-5 w-5 text-amber-700 animate-spin shrink-0 mt-0.5" />
            ) : (
              <Flag className="h-5 w-5 text-amber-800 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-amber-950">
                {receipt.status === 'COOLDOWN_RETRY'
                  ? `Flag de Espera Ativa — Nova tentativa às ${formatTimeOnlyBr(receipt.nextRetryAt)}`
                  : receipt.status === 'PROCESSING'
                    ? 'Worker consultando a SEFAZ (timeout de 10s)...'
                    : receipt.status === 'QUEUED'
                      ? 'Nota aguardando na fila do servidor'
                      : 'Consulta pendente de revisão'}
              </h2>
              <p className="text-xs text-amber-900/90 mt-1">
                {receipt.lastError ||
                  'Assim que o portal da SEFAZ retornar os itens, esta tela atualizará sozinha.'}
              </p>
              <div className="mt-2 flex items-center gap-3 text-[11px] font-medium text-amber-800">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> Tentativas realizadas: {receipt.attempts}
                </span>
                {receipt.cooldownFlag && <span>• Cooldown de 5 min ativo</span>}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={retryMutation.isPending}
            onClick={() => retryMutation.mutate({ params: { id: receipt.id } })}
            className="w-full h-10 rounded-xl bg-amber-900 hover:bg-amber-950 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retryMutation.isPending ? 'animate-spin' : ''}`} />
            Forçar tentativa imediata na fila
          </button>
        </section>
      )}

      {/* Lista de Itens Categorizados (na coluna esquerda no desktop; no mobile fica abaixo do feedback via order) */}
        </div>

        <div className="space-y-4 lg:col-span-7 lg:sticky lg:top-6">
      {/* Diagnostico de IA (Google Gemini 3.1 Flash-Lite) */}
      {receipt.feedback && (
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 text-white p-4 xs:p-5 shadow-lg">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 ring-1 ring-emerald-400/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Feedback IA • {receipt.feedback.modelUsed}
            </span>
          </div>

          {/* Scores lado a lado adaptados p/ telas pequenas */}
          <div className="grid grid-cols-2 gap-2.5 mb-4">
            <div className="rounded-2xl bg-white/10 p-3 backdrop-blur-xs">
              <div className="flex items-center gap-1.5 text-xs text-emerald-300 font-semibold">
                <HeartPulse className="h-4 w-4 shrink-0" />
                <span>Saúde Nutricional</span>
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black tabular-nums">
                  {receipt.feedback.nutritionalScore}
                </span>
                <span className="text-xs text-slate-300">/100 • {nutTone.label}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-white/10 p-3 backdrop-blur-xs">
              <div className="flex items-center gap-1.5 text-xs text-sky-300 font-semibold">
                <Wallet className="h-4 w-4 shrink-0" />
                <span>Saúde Financeira</span>
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black tabular-nums">
                  {receipt.feedback.financialScore}
                </span>
                <span className="text-xs text-slate-300">/100 • {finTone.label}</span>
              </div>
            </div>
          </div>

          <p className="text-xs xs:text-sm text-slate-100 leading-relaxed bg-white/5 rounded-2xl p-3.5">
            {receipt.feedback.summary}
          </p>

          <div className="mt-4 space-y-3">
            {receipt.feedback.nutritionalHighlights.length > 0 && (
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 mb-1.5">
                  Destaques Nutricionais
                </h3>
                <ul className="space-y-1.5">
                  {receipt.feedback.nutritionalHighlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {receipt.feedback.financialHighlights.length > 0 && (
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-1.5">
                  Destaques Financeiros
                </h3>
                <ul className="space-y-1.5">
                  {receipt.feedback.financialHighlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {receipt.feedback.smartSwaps.length > 0 && (
            <div className="mt-4 pt-3.5 border-t border-white/10">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2 flex items-center gap-1.5">
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Trocas Inteligentes Sugeridas
              </h3>
              <div className="space-y-2">
                {receipt.feedback.smartSwaps.map((swap, idx) => (
                  <div key={idx} className="rounded-2xl bg-white/10 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="line-through text-rose-300 font-medium">
                        {swap.originalItem}
                      </span>
                      {swap.estimatedSavingsCents > 0 && (
                        <span className="rounded-full bg-emerald-500/25 text-emerald-200 px-2 py-0.5 text-[10px] font-bold">
                          Economia ~{formatCentsToBrl(swap.estimatedSavingsCents)}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-white mt-1">
                      &rarr; {swap.suggestedAlternative}
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5">{swap.healthBenefit}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Lista de Itens Categorizados */}
      {receipt.items.length > 0 && (
        <section className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">
              Itens Comprados ({receipt.items.length})
            </h2>
            <span className="text-[11px] text-slate-500">Categorizados automaticamente</span>
          </div>

          <div className="divide-y divide-slate-100">
            {receipt.items.map((item) => {
              const novaMeta = getNovaBadgeMeta(item.novaGroup);
              return (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs xs:text-sm font-semibold text-slate-900 break-words">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        {item.quantity} {item.unit} &times; {formatCentsToBrl(item.unitPriceCents)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs xs:text-sm font-bold text-slate-900 tabular-nums">
                        {formatCentsToBrl(item.totalPriceCents)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                    <span
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold ${novaMeta.className}`}
                    >
                      {novaMeta.shortLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
        </div>
      </div>
    </div>
  );
}
