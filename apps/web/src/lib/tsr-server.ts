import { initClient, type ApiFetcherArgs } from '@ts-rest/core';
import { initTsrReactQuery } from '@ts-rest/react-query/v5';
import { cookies } from 'next/headers';
import { apiContract } from '@sefaz/contracts';
import { getBackendInternalUrl } from './auth-cookies';

async function createRscSafeServerFetcher(cookieHeader: string) {
  return async (args: ApiFetcherArgs) => {
    const res = await fetch(args.path, {
      method: args.method,
      headers: {
        ...args.headers,
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
      },
      body: args.body,
      cache: 'no-store',
    });

    const contentType = res.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await res.json()
      : await res.text();

    // Objeto plano sem instancia de classe Headers para serializacao segura pelo React Flight (RSC -> HydrationBoundary)
    return {
      status: res.status,
      body,
      headers: {} as unknown as Headers,
    };
  };
}

export async function getServerApiClients() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const baseUrl = getBackendInternalUrl();
  const api = await createRscSafeServerFetcher(cookieHeader);

  const directClient = initClient(apiContract, {
    baseUrl,
    jsonQuery: false,
    api,
  });

  const tsrServer = initTsrReactQuery(apiContract, {
    baseUrl,
    jsonQuery: false,
    api,
  });

  return { directClient, tsrServer, cookieHeader };
}
