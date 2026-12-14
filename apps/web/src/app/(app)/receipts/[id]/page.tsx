import React from 'react';
import { HydrationBoundary, dehydrate } from '@tanstack/react-query';
import { ReceiptDetailLive } from '@/components/receipts/receipt-detail-live';
import { makeQueryClient } from '@/lib/query-client';
import { QUERY_KEYS } from '@/lib/query-keys';
import { getServerApiClients } from '@/lib/tsr-server';

export default async function ReceiptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const queryClient = makeQueryClient();
  const { directClient } = await getServerApiClients();

  const detailRes = await directClient.receipts.getById({
    params: { id },
  });

  if (detailRes.status === 200) {
    queryClient.setQueryData(QUERY_KEYS.receiptDetail(id), detailRes);
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ReceiptDetailLive receiptId={id} />
    </HydrationBoundary>
  );
}
