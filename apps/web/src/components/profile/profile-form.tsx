'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2, LogOut, Save } from 'lucide-react';
import type { NutritionalGoal, UserDto } from '@sefaz/contracts';
import { NUTRITIONAL_GOAL_LABELS } from '@/lib/format';
import { QUERY_KEYS } from '@/lib/query-keys';
import { tsr } from '@/lib/tsr-client';

export function ProfileSettingsForm({ initialUser }: { initialUser: UserDto }) {
  const router = useRouter();
  const tsrQueryClient = tsr.useQueryClient();

  const { data } = tsr.auth.me.useQuery({
    queryKey: QUERY_KEYS.me,
  });

  const user = data?.body ?? initialUser;

  const [name, setName] = useState(user.name);
  const [budgetReais, setBudgetReais] = useState(String(Math.round(user.monthlyBudgetCents / 100)));
  const [goal, setGoal] = useState<NutritionalGoal>(user.nutritionalGoal);
  const [savedToast, setSavedToast] = useState(false);

  const updateMutation = tsr.auth.updateProfile.useMutation({
    onSuccess: async (res) => {
      tsrQueryClient.auth.me.setQueryData(QUERY_KEYS.me, res);
      await tsrQueryClient.invalidateQueries({ queryKey: ['analytics'] });
      setSavedToast(true);
      router.refresh();
      setTimeout(() => setSavedToast(false), 2500);
    },
  });

  const logoutMutation = tsr.auth.logout.useMutation({
    onSettled: () => {
      tsrQueryClient.clear();
      router.replace('/login');
      router.refresh();
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.max(0, Math.round((Number(budgetReais.replace(',', '.')) || 0) * 100));
    updateMutation.mutate({
      body: {
        name,
        monthlyBudgetCents: cents,
        nutritionalGoal: goal,
      },
    });
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSave}
        className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Nome</label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail da conta</label>
          <input
            type="email"
            disabled
            value={user.email}
            className="w-full h-11 rounded-xl border border-slate-100 bg-slate-50 px-3.5 text-sm text-slate-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Meta de orçamento mensal (R$)
          </label>
          <input
            type="number"
            min={0}
            step={50}
            value={budgetReais}
            onChange={(e) => setBudgetReais(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Foco do consultor Gemini IA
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

        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="w-full h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
        >
          {updateMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : savedToast ? (
            <>
              <Check className="h-4 w-4" /> Preferências salvas!
            </>
          ) : (
            <>
              <Save className="h-4 w-4" /> Salvar configurações
            </>
          )}
        </button>
      </form>

      <div className="rounded-3xl bg-white p-4 xs:p-5 ring-1 ring-slate-200/80 shadow-xs">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Sessão</h3>
        <button
          type="button"
          disabled={logoutMutation.isPending}
          onClick={() => logoutMutation.mutate({})}
          className="w-full h-11 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold flex items-center justify-center gap-2 transition"
        >
          <LogOut className="h-4 w-4" />
          Encerrar sessão neste aparelho
        </button>
      </div>
    </div>
  );
}
