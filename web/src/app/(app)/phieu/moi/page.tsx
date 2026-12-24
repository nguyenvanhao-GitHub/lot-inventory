'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { DocumentForm, type FormKind, FORMS } from '@/components/document-form';
import { PageTitle } from '@/components/ui';

function NewDocument() {
  const type = useSearchParams().get('loai') ?? '';
  const kind: FormKind = type in FORMS ? (type as FormKind) : 'xuat';
  return (
    <>
      <PageTitle>{FORMS[kind].title}</PageTitle>
      {/* Đổi loại phiếu thì bắt đầu lại từ đầu. */}
      <DocumentForm key={kind} kind={kind} />
    </>
  );
}

export default function NewDocumentPage() {
  return (
    <Suspense>
      <NewDocument />
    </Suspense>
  );
}
