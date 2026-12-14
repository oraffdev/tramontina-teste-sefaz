import React from 'react';
import { redirect } from 'next/navigation';
import { ProfileSettingsForm } from '@/components/profile/profile-form';
import { getServerApiClients } from '@/lib/tsr-server';

export default async function ProfilePage() {
  const { directClient } = await getServerApiClients();
  const meRes = await directClient.auth.me();

  if (meRes.status !== 200) {
    redirect('/login');
  }

  return (
    <div className="space-y-4 lg:max-w-xl">
      <div>
        <h1 className="text-lg font-extrabold text-slate-900">Meu Perfil & Metas</h1>
        <p className="text-xs text-slate-500">
          Personalize seu orçamento mensal e o foco das análises do Gemini IA
        </p>
      </div>

      <ProfileSettingsForm initialUser={meRes.body} />
    </div>
  );
}
