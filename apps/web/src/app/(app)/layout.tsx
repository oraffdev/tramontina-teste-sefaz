import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { AppProviders } from '@/components/providers/app-providers';
import { DesktopSidebar } from '@/components/layout/desktop-sidebar';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';
import { PullToRefreshHandler } from '@/components/layout/pull-to-refresh';
import { QrScannerSheet } from '@/components/scanner/qr-scanner-sheet';
import { formatCentsToBrl } from '@/lib/format';
import { makeQueryClient } from '@/lib/query-client';
import { QUERY_KEYS } from '@/lib/query-keys';
import { getServerApiClients } from '@/lib/tsr-server';

export const dynamic = 'force-dynamic';

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = makeQueryClient();
  const { directClient } = await getServerApiClients();

  const meRes = await directClient.auth.me();
  if (meRes.status !== 200) {
    redirect('/login');
  }

  const user = meRes.body;
  queryClient.setQueryData(QUERY_KEYS.me, meRes);

  const firstName = user.name.split(' ')[0] || user.name;
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <AppProviders enableSessionKeepAlive>
      <HydrationBoundary state={dehydrate(queryClient)}>
        <div className="min-h-[100dvh] bg-slate-100">
          <DesktopSidebar user={user} />
          <div className="max-w-[480px] mx-auto min-h-[100dvh] bg-slate-50 shadow-xl flex flex-col lg:max-w-none lg:shadow-none lg:pl-64">
            {/* Header Mobile Server-Rendered (aparece instantaneamente no HTML inicial sem flash!) */}
            <header className="lg:hidden sticky top-0 z-30 bg-emerald-950 text-white px-4 pt-safe pb-3.5 shadow-md">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    <span>NutriFin NFC-e</span>
                  </div>
                  <p className="text-sm xs:text-base font-bold truncate">
                    Olá, {firstName}
                  </p>
                </div>

                <Link
                  href="/profile"
                  className="flex items-center gap-2 rounded-2xl bg-white/10 hover:bg-white/15 px-2.5 py-1.5 ring-1 ring-white/15 shrink-0 transition"
                >
                  <div className="text-right hidden xs:block">
                    <span className="block text-[10px] text-emerald-200 leading-none">
                      Meta mensal
                    </span>
                    <span className="text-xs font-bold tabular-nums">
                      {formatCentsToBrl(user.monthlyBudgetCents)}
                    </span>
                  </div>
                  <div className="h-8 w-8 rounded-xl bg-emerald-500 text-emerald-950 font-extrabold text-xs flex items-center justify-center">
                    {initials || 'U'}
                  </div>
                </Link>
              </div>
            </header>

            <main className="flex-1 px-3.5 xs:px-4 pt-4 pb-28 lg:px-8 lg:py-8 lg:pb-12 lg:max-w-6xl lg:w-full lg:mx-auto">
              {children}
            </main>
          </div>
        </div>

        <PullToRefreshHandler />
        <MobileBottomNav />
        <QrScannerSheet />
      </HydrationBoundary>
    </AppProviders>
  );
}
