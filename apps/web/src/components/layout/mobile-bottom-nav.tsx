'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, Home, QrCode, ReceiptText, User } from 'lucide-react';
import { useScannerModal } from '@/components/providers/app-providers';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { openScanner } = useScannerModal();

  const navItems = [
    { href: '/dashboard', label: 'Início', icon: Home },
    { href: '/receipts', label: 'Notas', icon: ReceiptText },
    { href: '/analytics', label: 'Saúde', icon: BarChart3 },
    { href: '/profile', label: 'Perfil', icon: User },
  ];

  return (
    <nav
      aria-label="Navegação principal"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-none"
    >
      <div className="max-w-[480px] mx-auto bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 pt-1.5 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)] pointer-events-auto">
        <div className="grid grid-cols-5 items-center">
          {navItems.slice(0, 2).map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center min-h-[46px] rounded-xl transition ${
                  active ? 'text-emerald-700 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className="text-[10px] xs:text-[11px] mt-0.5 leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </Link>
            );
          })}

          <div className="flex flex-col items-center justify-center -mt-5">
            <button
              type="button"
              onClick={openScanner}
              aria-label="Escanear QR Code da Nota Fiscal"
              className="h-13 w-13 p-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-lg shadow-emerald-600/35 ring-4 ring-white flex items-center justify-center transition"
            >
              <QrCode className="h-6 w-6" />
            </button>
            <span className="text-[10px] font-semibold text-emerald-700 mt-0.5">Ler QR</span>
          </div>

          {navItems.slice(2).map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center min-h-[46px] rounded-xl transition ${
                  active ? 'text-emerald-700 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className="text-[10px] xs:text-[11px] mt-0.5 leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

export function ScanTriggerButton({
  label = 'Escanear QR Code',
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  const { openScanner } = useScannerModal();
  return (
    <button
      type="button"
      onClick={openScanner}
      className={
        className ||
        'inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] px-4 py-3 text-xs xs:text-sm font-semibold text-white shadow-md shadow-emerald-600/20 transition'
      }
    >
      <QrCode className="h-4 w-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
