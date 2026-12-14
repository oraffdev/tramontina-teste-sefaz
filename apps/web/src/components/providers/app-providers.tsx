'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { getQueryClient } from '@/lib/query-client';
import { triggerSessionRefreshSingleFlight, tsr } from '@/lib/tsr-client';

interface ScannerModalContextValue {
  isOpen: boolean;
  openScanner: () => void;
  closeScanner: () => void;
}

const ScannerModalContext = createContext<ScannerModalContextValue>({
  isOpen: false,
  openScanner: () => {},
  closeScanner: () => {},
});

export function useScannerModal() {
  return useContext(ScannerModalContext);
}

export function AppProviders({
  children,
  enableSessionKeepAlive = false,
}: {
  children: React.ReactNode;
  enableSessionKeepAlive?: boolean;
}) {
  const queryClient = getQueryClient();
  const [isOpen, setIsOpen] = useState(false);

  const openScanner = useCallback(() => setIsOpen(true), []);
  const closeScanner = useCallback(() => setIsOpen(false), []);

  // Mantem a sessao renovada proativamente a cada 10 minutos enquanto o app estiver aberto
  useEffect(() => {
    if (!enableSessionKeepAlive) return;
    const interval = window.setInterval(
      () => {
        void triggerSessionRefreshSingleFlight();
      },
      10 * 60 * 1000,
    );
    return () => window.clearInterval(interval);
  }, [enableSessionKeepAlive]);

  return (
    <QueryClientProvider client={queryClient}>
      <tsr.ReactQueryProvider>
        <ScannerModalContext.Provider value={{ isOpen, openScanner, closeScanner }}>
          {children}
        </ScannerModalContext.Provider>
      </tsr.ReactQueryProvider>
    </QueryClientProvider>
  );
}
