'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, QrCode, ShieldCheck, Sparkles } from 'lucide-react';
import type { NutritionalGoal } from '@sefaz/contracts';
import { NUTRITIONAL_GOAL_LABELS } from '@/lib/format';
import { QUERY_KEYS } from '@/lib/query-keys';
import { tsr } from '@/lib/tsr-client';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const tsrQueryClient = tsr.useQueryClient();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [budgetReais, setBudgetReais] = useState('1500');
  const [goal, setGoal] = useState<NutritionalGoal>('BALANCED');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loginMutation = tsr.auth.login.useMutation({
    onSuccess: (res) => {
      tsrQueryClient.auth.me.setQueryData(QUERY_KEYS.me, {
        status: 200,
        body: res.body.user,
        headers: new Headers(),
      });
      router.replace('/dashboard');
      router.refresh();
    },
    onError: (err: any) => {
      setErrorMsg(err?.body?.message || 'Credenciais inválidas. Verifique seu e-mail e senha.');
    },
  });

  const registerMutation = tsr.auth.register.useMutation({
    onSuccess: (res) => {
      tsrQueryClient.auth.me.setQueryData(QUERY_KEYS.me, {
        status: 200,
        body: res.body.user,
        headers: new Headers(),
      });
      router.replace('/dashboard');
      router.refresh();
    },
    onError: (err: any) => {
      setErrorMsg(err?.body?.message || 'Não foi possível criar sua conta.');
    },
  });

  const isPending = loginMutation.isPending || registerMutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'login') {
      loginMutation.mutate({
        body: { email, password },
      });
      return;
    }

    const parsedBudget = Math.max(0, Math.round((Number(budgetReais.replace(',', '.')) || 1500) * 100));
    registerMutation.mutate({
      body: {
        name,
        email,
        password,
        monthlyBudgetCents: parsedBudget,
        nutritionalGoal: goal,
      },
    });
  };

  return (
    <div className="min-h-[100dvh] flex flex-col justify-center bg-gradient-to-b from-emerald-950 via-slate-900 to-slate-950 px-4 py-8 lg:px-8">
      <div className="w-full max-w-[420px] lg:max-w-4xl mx-auto lg:grid lg:grid-cols-2 lg:gap-12 lg:items-center">
        {/* Coluna Editorial Desktop (oculta no mobile para manter 100% intocado) */}
        <div className="hidden lg:block text-white space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-3 w-3" /> SEFAZ + Gemini IA
              </span>
              <h1 className="text-2xl font-extrabold text-white leading-tight">NutriFin NFC-e</h1>
            </div>
          </div>

          <h2 className="text-3xl font-black leading-tight text-slate-50">
            Suas notas fiscais da SEFAZ transformadas em saúde e economia.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Escaneie no celular ou cole a URL/chave no computador. Classificamos cada item no
            padrão nutricional NOVA e acompanhamos seu orçamento mensal em tempo real.
          </p>

          <div className="space-y-2.5 pt-2 text-xs text-emerald-100/90">
            <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-3.5">
              <strong className="text-emerald-300 block mb-0.5">Fast-Path 3s + Fila Resiliente</strong>
              Se a SEFAZ responder rápido, o cupom salva na hora; se demorar, entra em fila automática.
            </div>
            <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-3.5">
              <strong className="text-emerald-300 block mb-0.5">Diagnóstico com Google Gemini</strong>
              Scores de nutrição e finanças com trocas inteligentes para economizar no mercado.
            </div>
          </div>
        </div>

        <div className="w-full max-w-[420px] mx-auto">
        <div className="flex items-center gap-3 mb-6 lg:hidden">
          <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <QrCode className="h-6 w-6" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3 w-3" /> SEFAZ + Gemini IA
            </span>
            <h1 className="text-xl font-bold text-white leading-tight">NutriFin NFC-e</h1>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-5 xs:p-6 shadow-2xl">
          <h2 className="text-lg font-bold text-slate-900">
            {mode === 'login' ? 'Entrar na sua conta' : 'Criar conta gratuita'}
          </h2>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {mode === 'login'
              ? 'Monitore suas notas fiscais da SEFAZ com saúde financeira e nutricional.'
              : 'Configure seu orçamento mensal e receba diagnósticos em cada ida ao mercado.'}
          </p>

          {errorMsg && (
            <div className="mb-4 rounded-2xl bg-rose-50 ring-1 ring-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Seu nome</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Marina Costa"
                  className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Senha</label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Orçamento mensal de mercado (R$)
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={budgetReais}
                    onChange={(e) => setBudgetReais(e.target.value)}
                    className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Objetivo principal
                  </label>
                  <select
                    value={goal}
                    onChange={(e) => setGoal(e.target.value as NutritionalGoal)}
                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs xs:text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
                  >
                    {(Object.keys(NUTRITIONAL_GOAL_LABELS) as NutritionalGoal[]).map((key) => (
                      <option key={key} value={key}>
                        {NUTRITIONAL_GOAL_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={isPending}
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-600/25 mt-2"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Autenticando...
                </>
              ) : mode === 'login' ? (
                'Entrar agora'
              ) : (
                'Criar minha conta'
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
            {mode === 'login' ? (
              <>
                Ainda não tem conta?{' '}
                <Link href="/register" className="font-semibold text-emerald-700 hover:underline">
                  Cadastre-se grátis
                </Link>
              </>
            ) : (
              <>
                Já possui cadastro?{' '}
                <Link href="/login" className="font-semibold text-emerald-700 hover:underline">
                  Fazer login
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Sessão segura via Cookies JWT HttpOnly com refresh automático
        </div>
        </div>
      </div>
    </div>
  );
}
