import React from 'react';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import { AnalyticsOverviewLive } from '@/components/analytics/analytics-overview-live';
import { makeQueryClient } from '@/lib/query-client';
import { QUERY_KEYS } from '@/lib/query-keys';
import { getServerApiClients } from '@/lib/tsr-server';

export default async function AnalyticsPage() {
  const queryClient = makeQueryClient();
  const { directClient } = await getServerApiClients();
  const res = await directClient.analytics.overview({ query: {} });

  if (res.status === 200) {
    queryClient.setQueryData(QUERY_KEYS.analyticsOverview(), res);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AnalyticsOverviewLive />
    </HydrationBoundary>
  );
}
