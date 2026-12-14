'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Home, QrCode, ReceiptText, Sparkles, User } from 'lucide-react';
import type { UserDto } from '@sefaz/contracts';
import { useScannerModal } from '@/components/providers/app-providers';
import { formatCentsToBrl } from '@/lib/format';

export function DesktopSidebar({ user }: { user: UserDto }) {
  const pathname = usePathname();
  const { openScanner } = useScannerModal();

  const navItems = [
    { href: '/dashboard', label: 'Início', icon: Home },
    { href: '/receipts', label: 'Minhas Notas', icon: ReceiptText },
    { href: '/analytics', label: 'Saúde & Gastos', icon: BarChart3 },
    { href: '/profile', label: 'Perfil & Metas', icon: User },
  ];

  const firstName = user.name.split(' ')[0] || user.name;
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-emerald-950 text-white border-r border-emerald-900/80 z-30">
      <div className="p-6 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-emerald-500/20 ring-1 ring-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <QrCode className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3 w-3" /> SEFAZ + Gemini IA
            </span>
            <h1 className="text-base font-extrabold text-white leading-tight truncate">
              NutriFin NFC-e
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={openScanner}
          className="mt-5 w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-emerald-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition"
        >
          <QrCode className="h-4 w-4 shrink-0" />
          <span>Ler / Colar QR Code</span>
        </button>
      </div>

      <nav aria-label="Navegação desktop" className="flex-1 px-3.5 py-5 space-y-1.5">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition ${
                active
                  ? 'bg-emerald-500/20 text-emerald-200 font-semibold ring-1 ring-emerald-400/30'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-300' : ''}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <Link
          href="/profile"
          className="flex items-center gap-3 rounded-2xl bg-white/10 hover:bg-white/15 p-3 ring-1 ring-white/10 transition"
        >
          <div className="h-9 w-9 rounded-xl bg-emerald-500 text-emerald-950 font-extrabold text-xs flex items-center justify-center shrink-0">
            {initials || 'U'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">Olá, {firstName}</p>
            <p className="text-[11px] text-emerald-200 tabular-nums truncate">
              Meta: {formatCentsToBrl(user.monthlyBudgetCents)}
            </p>
          </div>
        </Link>
      </div>
    </aside>
  );
}
