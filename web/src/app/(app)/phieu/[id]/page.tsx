'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { useUser } from '@/components/app-shell';
import { Dialog } from '@/components/dialog';
import {
  Button,
  ButtonLink,
  ErrorNote,
  Expiry,
  Field,
  Loaded,
  PageTitle,
  Table,
} from '@/components/ui';
import { api, errorMessage, newIdempotencyKey } from '@/lib/api';
import { DOCUMENT_NAME, formatDateTime, formatNumber, formatSigned, today } from '@/lib/format';
import type { DocumentDetail } from '@/lib/types';

export default function DocumentPage() {
  const { id } = useParams<{ id: string }>();
  const { isManager } = useUser();
  const [reversing, setReversing] = useState(false);
  const document = useSWR<DocumentDetail>(`/documents/${id}`);
  const now = today();

  return (
    <Loaded query={document}>
      {(doc) => (
        <>
          <PageTitle
            actions={
              <>
                {doc.type === 'RECEIPT' && (
                  <ButtonLink
                    variant="secondary"
                    href={`/nhan?lo=${doc.lines.map((line) => line.lotId).join(',')}`}
                  >
                    In nhãn lô
                  </ButtonLink>
                )}
                {isManager && doc.type !== 'REVERSAL' && !doc.reversedByCode && (
                  <Button variant="secondary" onClick={() => setReversing(true)}>
                    Đảo phiếu
                  </Button>
                )}
              </>
            }
          >
            {DOCUMENT_NAME[doc.type]} {doc.code}
          </PageTitle>

          <dl className="mb-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 [&_dt]:text-muted">
            <dt>Kho</dt>
            <dd>{doc.warehouseCode}</dd>
            <dt>Người lập</dt>
            <dd>{doc.createdBy}</dd>
            <dt>Thời gian</dt>
            <dd>{formatDateTime(doc.createdAt)}</dd>
            {doc.note && (
              <>
                <dt>Ghi chú</dt>
                <dd>{doc.note}</dd>
              </>
            )}
            {doc.reversesCode && (
              <>
                <dt>Đảo lại phiếu</dt>
                <dd>{doc.reversesCode}</dd>
              </>
            )}
            {doc.reversedByCode && (
              <>
                <dt>Đã bị đảo bởi</dt>
                <dd>{doc.reversedByCode}</dd>
              </>
            )}
          </dl>

          <Table
            head={
              <>
                <th>Hàng</th>
                <th className="text-right">Số lượng</th>
                <th className="text-right">Tồn sau phiếu</th>
              </>
            }
          >
            {doc.lines.map((line) => (
              <tr key={line.lotId}>
                <td className="min-w-44">
                  {line.productName}
                  <p className="text-sm">
                    <Link className="link" href={`/lo/${line.lotId}`}>
                      {line.lotCode}
                    </Link>{' '}
                    <Expiry expiresOn={line.expiresOn} now={now} />
                  </p>
                </td>
                <td className="text-right font-medium whitespace-nowrap">
                  {formatSigned(line.quantity)} {line.unit}
                </td>
                <td className="text-right">{formatNumber(line.balanceAfter)}</td>
              </tr>
            ))}
          </Table>

          {reversing && <ReverseDialog document={doc} onClose={() => setReversing(false)} />}
        </>
      )}
    </Loaded>
  );
}

function ReverseDialog({ document, onClose }: { document: DocumentDetail; onClose: () => void }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [idempotencyKey] = useState(newIdempotencyKey);

  const reverse = async () => {
    setBusy(true);
    setError('');
    try {
      const reversal = await api<DocumentDetail>(`/documents/${document.id}/reverse`, {
        method: 'POST',
        body: { note: note.trim() || undefined },
        idempotencyKey,
      });
      router.push(`/phieu/${reversal.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Đảo phiếu ${document.code}?`} onClose={onClose}>
      <p className="mb-4">
        Hệ thống lập một phiếu mới ngược lại phiếu này để trả tồn kho về như cũ. Phiếu gốc vẫn còn
        trong lịch sử, và phiếu đảo không đảo lại được.
      </p>
      <Field label="Lý do">
        <input
          className="field"
          value={note}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      {error && (
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
        <Button variant="danger" disabled={busy} onClick={() => void reverse()}>
          {busy ? 'Đang đảo...' : 'Đảo phiếu'}
        </Button>
      </div>
    </Dialog>
  );
}
