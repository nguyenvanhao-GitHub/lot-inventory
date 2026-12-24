'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import useSWR from 'swr';
import { LotLabel } from '@/components/lot-label';
import { Button, Loaded, PageTitle } from '@/components/ui';
import { api } from '@/lib/api';
import type { Lot } from '@/lib/types';

function Labels() {
  const ids = (useSearchParams().get('lo') ?? '').split(',').filter(Boolean);
  const lots = useSWR(['labels', ...ids], () =>
    Promise.all(ids.map((id) => api<Lot>(`/lots/${encodeURIComponent(id)}`))),
  );
  return (
    <>
      <div className="print:hidden">
        <PageTitle actions={<Button onClick={() => window.print()}>In</Button>}>Nhãn lô</PageTitle>
      </div>
      <Loaded query={lots} empty="Chưa chọn lô nào để in.">
        {(items) => (
          <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
            {items.map((lot) => (
              <LotLabel key={lot.id} lot={lot} />
            ))}
          </div>
        )}
      </Loaded>
    </>
  );
}

export default function LabelsPage() {
  return (
    <Suspense>
      <Labels />
    </Suspense>
  );
}
