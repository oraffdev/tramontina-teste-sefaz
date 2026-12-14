'use client';

import { tsRestFetchApi, type ApiFetcherArgs } from '@ts-rest/core';
import { initTsrReactQuery } from '@ts-rest/react-query/v5';
import { apiContract } from '@sefaz/contracts';

let activeRefreshPromise: Promise<boolean> | null = null;

export async function triggerSessionRefreshSingleFlight(): Promise<boolean> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          accept: 'application/json',
        },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

const SKIP_REFRESH_PATHS = ['/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/refresh'];

async function clientApiWithAutoRefresh(args: ApiFetcherArgs) {
  const fetchArgs: ApiFetcherArgs = {
    ...args,
    credentials: 'include',
  };

  const firstResponse = await tsRestFetchApi(fetchArgs);

  const isAuthEndpoint = SKIP_REFRESH_PATHS.some((p) => args.path.includes(p));
  if (firstResponse.status === 401 && !isAuthEndpoint) {
    const refreshed = await triggerSessionRefreshSingleFlight();
    if (refreshed) {
      return tsRestFetchApi(fetchArgs);
    }
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
  }

  return firstResponse;
}

export const tsr = initTsrReactQuery(apiContract, {
  baseUrl: '',
  credentials: 'include',
  jsonQuery: false,
  api: clientApiWithAutoRefresh,
});
