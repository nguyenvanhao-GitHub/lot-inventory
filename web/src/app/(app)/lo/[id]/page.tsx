'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import useSWR from 'swr';
import { LotLabel } from '@/components/lot-label';
import { ButtonLink, Expiry, Loaded, PageTitle, Table } from '@/components/ui';
import { DOCUMENT_NAME, formatDateTime, formatNumber, formatSigned, today } from '@/lib/format';
import type { Lot, LotMovement } from '@/lib/types';

export default function LotPage() {
  const { id } = useParams<{ id: string }>();
  const lot = useSWR<Lot>(`/lots/${id}`);
  const movements = useSWR<LotMovement[]>(`/lots/${id}/movements`);

  return (
    <Loaded query={lot}>
      {(data) => (
        <>
          <PageTitle
            actions={
              <ButtonLink variant="secondary" href={`/nhan?lo=${data.id}`}>
                In nhãn
              </ButtonLink>
            }
          >
            Lô {data.lotCode}
          </PageTitle>
          <div className="mb-8 grid gap-6 sm:grid-cols-[1fr_auto]">
            <div className="space-y-1">
              <p className="text-lg font-medium">{data.product.name}</p>
              <p className="text-muted">{data.product.sku}</p>
              <p>
                <Expiry expiresOn={data.expiresOn} now={today()} />
              </p>
              <Loaded query={movements}>
                {(rows) => <Balances rows={rows} unit={data.product.unit} />}
              </Loaded>
            </div>
            <LotLabel lot={data} />
          </div>

          <h2 className="mb-2">Lịch sử</h2>
          <Loaded query={movements} empty="Lô này chưa có phiếu nào.">
            {(rows) => (
              <Table
                head={
                  <>
                    <th>Phiếu</th>
                    <th>Kho</th>
                    <th className="text-right">Thay đổi</th>
                    <th className="text-right">Còn lại</th>
                    <th>Người lập</th>
                  </>
                }
              >
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">
                      <Link className="link" href={`/phieu/${row.documentId}`}>
                        {DOCUMENT_NAME[row.type]} {row.documentCode}
                      </Link>
                      <p className="text-sm">{formatDateTime(row.createdAt)}</p>
                    </td>
                    <td>{row.warehouseCode}</td>
                    <td className="text-right font-medium">{formatSigned(row.quantity)}</td>
                    <td className="text-right">{formatNumber(row.balanceAfter)}</td>
                    <td className="whitespace-nowrap">{row.createdBy}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Loaded>
        </>
      )}
    </Loaded>
  );
}

/** Lịch sử xếp mới nhất trước, nên dòng đầu tiên của mỗi kho chính là số tồn hiện tại. */
function Balances({ rows, unit }: { rows: LotMovement[]; unit: string }) {
  const latest = [...Map.groupBy(rows, (row) => row.warehouseCode).values()].map(([row]) => row);
  return (
    <ul className="pt-2">
      {latest.map((row) => (
        <li key={row.warehouseCode}>
          Kho {row.warehouseCode}: <strong>{formatNumber(row.balanceAfter)}</strong> {unit}
        </li>
      ))}
    </ul>
  );
}
