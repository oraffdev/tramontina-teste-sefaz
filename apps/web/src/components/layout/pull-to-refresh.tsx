'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, Loader2 } from 'lucide-react';
import { tsr } from '@/lib/tsr-client';

const PULL_THRESHOLD_PX = 68;
const MAX_PULL_PX = 104;

export function PullToRefreshHandler() {
  const router = useRouter();
  const tsrQueryClient = tsr.useQueryClient();

  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const isRefreshingRef = useRef(false);

  const triggerRefresh = useCallback(async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    setPullDistance(52);

    try {
      await tsrQueryClient.invalidateQueries();
      router.refresh();
      await new Promise((resolve) => setTimeout(resolve, 450));
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
      setPullDistance(0);
      pullDistanceRef.current = 0;
    }
  }, [router, tsrQueryClient]);

  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      if (isRefreshingRef.current) return;
      if (window.scrollY <= 2 && e.touches.length === 1) {
        startYRef.current = e.touches[0].clientY;
        pullingRef.current = true;
      } else {
        startYRef.current = null;
        pullingRef.current = false;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!pullingRef.current || startYRef.current === null || isRefreshingRef.current) return;
      if (window.scrollY > 2) {
        pullingRef.current = false;
        setPullDistance(0);
        pullDistanceRef.current = 0;
        return;
      }

      const delta = e.touches[0].clientY - startYRef.current;
      if (delta > 8) {
        const damped = Math.min(MAX_PULL_PX, Math.round((delta - 8) * 0.55));
        pullDistanceRef.current = damped;
        setPullDistance(damped);
      } else {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    const handleTouchEnd = () => {
      if (!pullingRef.current) return;
      pullingRef.current = false;
      startYRef.current = null;

      if (pullDistanceRef.current >= PULL_THRESHOLD_PX) {
        void triggerRefresh();
      } else {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [triggerRefresh]);

  if (pullDistance === 0 && !isRefreshing) {
    return null;
  }

  const ready = pullDistance >= PULL_THRESHOLD_PX;

  return (
    <div
      className="fixed top-2 inset-x-0 z-50 flex justify-center pointer-events-none transition-transform duration-150"
      style={{ transform: `translateY(${Math.min(pullDistance, 64)}px)` }}
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-slate-900/90 text-white px-3.5 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-xs">
        {isRefreshing ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            <span>Atualizando...</span>
          </>
        ) : (
          <>
            <ArrowDown
              className={`h-3.5 w-3.5 text-emerald-400 transition-transform ${
                ready ? 'rotate-180' : ''
              }`}
            />
            <span>{ready ? 'Solte para atualizar' : 'Puxe para atualizar'}</span>
          </>
        )}
      </div>
    </div>
  );
}
