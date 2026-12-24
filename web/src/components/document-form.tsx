'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { api, ApiError, errorMessage, newIdempotencyKey } from '@/lib/api';
import { formatNumber, today } from '@/lib/format';
import { rememberedWarehouse, rememberWarehouse } from '@/lib/remembered-warehouse';
import type { DocumentDetail, Lot } from '@/lib/types';
import { FefoForm } from './fefo-form';
import { LineStock } from './line-stock';
import { NewLotForm, ProductName } from './new-lot-form';
import { QrScanner } from './qr-scanner';
import { SearchPicker } from './search-picker';
import { Button, ErrorNote, Expiry, Field, Notice } from './ui';
import { WarehouseSelect } from './warehouse-select';

export type FormKind = 'nhap' | 'xuat' | 'huy';
type AddMode = 'product' | 'new' | 'scan' | 'search';

const MODE_LABEL: Record<AddMode, string> = {
  product: 'Theo sản phẩm',
  new: 'Lô mới',
  scan: 'Quét mã QR',
  search: 'Tìm lô',
};

export const FORMS: Record<
  FormKind,
  { path: string; title: string; submit: string; modes: AddMode[] }
> = {
  nhap: {
    path: '/receipts',
    title: 'Nhập kho',
    submit: 'Nhập kho',
    modes: ['new', 'scan', 'search'],
  },
  xuat: {
    path: '/issues',
    title: 'Xuất kho',
    submit: 'Xuất kho',
    modes: ['product', 'scan', 'search'],
  },
  huy: { path: '/disposals', title: 'Hủy hàng', submit: 'Hủy hàng', modes: ['scan', 'search'] },
};

interface Line {
  lot: Lot;
  /** Giữ nguyên chữ người dùng gõ, chỉ đổi sang số khi gửi. */
  quantity: string;
  /** Số còn lại do API báo khi thiếu hàng. */
  available?: number;
}

interface Shortage {
  lotId: string;
  available: number;
}

export function DocumentForm({ kind }: { kind: FormKind }) {
  const { path, submit: submitLabel, modes } = FORMS[kind];
  const router = useRouter();
  const [warehouseId, setWarehouseId] = useState(rememberedWarehouse);
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [mode, setMode] = useState<AddMode>(modes[0]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // Một khóa cho cả lần lập phiếu này. Mạng lỗi rồi bấm lại vẫn là khóa cũ, nên không trùng phiếu.
  const [idempotencyKey] = useState(newIdempotencyKey);
  const now = today();
  const quantities = new Map(lines.map(({ lot, quantity }) => [lot.id, Number(quantity)]));

  const addLine = (lot: Lot, quantity = '') => {
    setLines((current) =>
      current.some((line) => line.lot.id === lot.id) ? current : [...current, { lot, quantity }],
    );
    const exists = lines.some((line) => line.lot.id === lot.id);
    setMessage(exists ? `Lô ${lot.lotCode} đã có trong phiếu.` : `Đã thêm lô ${lot.lotCode}.`);
  };

  // Hai nhãn quét liền nhau có thể tải xong lộn thứ tự, nên xếp hàng lần lượt.
  const scanQueue = useRef(Promise.resolve());
  const addScanned = (lotId: string) => {
    scanQueue.current = scanQueue.current
      .then(async () => addLine(await api<Lot>(`/lots/${lotId}`)))
      .catch((e: unknown) => setMessage(errorMessage(e)));
  };

  const updateQuantity = (lotId: string, quantity: string) =>
    setLines((current) =>
      current.map((line) => (line.lot.id === lotId ? { lot: line.lot, quantity } : line)),
    );
  const removeLine = (lotId: string) =>
    setLines((current) => current.filter((line) => line.lot.id !== lotId));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      const body = {
        warehouseId,
        note: note.trim() || undefined,
        lines: lines.map(({ lot, quantity }) => ({ lotId: lot.id, quantity: Number(quantity) })),
      };
      const document = await api<DocumentDetail>(path, { method: 'POST', body, idempotencyKey });
      rememberWarehouse(warehouseId);
      router.push(`/phieu/${document.id}`);
    } catch (e) {
      const failure = e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', errorMessage(e));
      if (failure.code === 'INSUFFICIENT_STOCK') markShortages(failure.details as Shortage[]);
      setError(failure);
      setBusy(false);
    }
  };

  /** Giữ nguyên phiếu, chỉ ghi số còn lại cạnh dòng bị thiếu để sửa. */
  const markShortages = (shortages: Shortage[]) => {
    const available = new Map(shortages.map((s) => [s.lotId, s.available]));
    setLines((current) =>
      current.map((line) => ({ ...line, available: available.get(line.lot.id) })),
    );
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kho">
          <WarehouseSelect
            value={warehouseId}
            onChange={setWarehouseId}
            emptyLabel="Chọn kho"
            required
          />
        </Field>
        <Field label={kind === 'huy' ? 'Lý do hủy' : 'Ghi chú'}>
          <input
            className="field"
            value={note}
            maxLength={500}
            required={kind === 'huy'}
            placeholder={kind === 'huy' ? 'Ví dụ: hết hạn, vỡ khi xếp dỡ' : 'Không bắt buộc'}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </div>

      <section aria-labelledby="add-title" className="border border-line bg-surface p-4">
        <h2 id="add-title" className="mb-3">
          Thêm hàng vào phiếu
        </h2>
        <div role="group" aria-labelledby="add-title" className="mb-4 flex flex-wrap gap-2">
          {modes.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => setMode(item)}
              className="min-h-11 rounded-sm border border-muted px-3 aria-pressed:border-steel aria-pressed:bg-steel-soft aria-pressed:font-semibold"
            >
              {MODE_LABEL[item]}
            </button>
          ))}
        </div>
        {mode === 'product' && (
          <FefoForm
            warehouseId={warehouseId}
            onSuggest={(product, suggested) => {
              // Lô nào đã có trong phiếu thì lấy số lượng mới được gợi ý.
              const ids = new Set(suggested.map((line) => line.lotId));
              setLines((current) => [
                ...current.filter((line) => !ids.has(line.lot.id)),
                ...suggested.map(({ lotId, lotCode, expiresOn, quantity }) => ({
                  lot: { id: lotId, lotCode, expiresOn, product },
                  quantity: String(quantity),
                })),
              ]);
              setMessage(`Đã chọn ${suggested.length} lô của ${product.name}.`);
            }}
          />
        )}
        {mode === 'new' && <NewLotForm onCreated={addLine} />}
        {mode === 'scan' && <QrScanner onScan={addScanned} />}
        {mode === 'search' && (
          <SearchPicker<Lot>
            label="Lô"
            path="/lots"
            placeholder="Mã lô hoặc tên sản phẩm"
            empty="Không có lô nào khớp."
            render={(lot) => (
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span>
                  <span className="font-medium">{lot.lotCode}</span> {lot.product.name}
                </span>
                <Expiry expiresOn={lot.expiresOn} now={now} />
              </span>
            )}
            onPick={addLine}
          />
        )}
        <p role="status" className="mt-3 min-h-6 text-steel">
          {message}
        </p>
      </section>

      <section aria-labelledby="lines-title">
        <h2 id="lines-title" className="mb-2">
          Hàng trong phiếu
        </h2>
        {lines.length === 0 ? (
          <p className="text-muted">Chưa có lô nào.</p>
        ) : (
          <ul className="border-y border-line">
            {lines.map(({ lot, quantity, available }) => (
              <li
                key={lot.id}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 border-t border-line py-3 first:border-0 sm:grid-cols-[1fr_auto_auto]"
              >
                <div className="col-span-2 sm:col-span-1">
                  <ProductName product={lot.product} />
                  <p className="text-sm">
                    Lô {lot.lotCode} <Expiry expiresOn={lot.expiresOn} now={now} />
                  </p>
                  {kind !== 'nhap' && warehouseId && (
                    <LineStock
                      lot={lot}
                      warehouseId={warehouseId}
                      quantities={quantities}
                      warnEarlier={kind === 'xuat'}
                    />
                  )}
                  {available !== undefined && (
                    <p className="font-medium text-danger">
                      Kho chỉ còn {formatNumber(available)} {lot.product.unit}
                    </p>
                  )}
                </div>
                <label className="flex items-center gap-2">
                  <span className="sr-only">Số lượng lô {lot.lotCode}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={1_000_000}
                    step={1}
                    required
                    aria-invalid={available !== undefined}
                    className="field w-28 text-right aria-invalid:border-2 aria-invalid:border-danger"
                    value={quantity}
                    onChange={(event) => updateQuantity(lot.id, event.target.value)}
                  />
                  {lot.product.unit}
                </label>
                <button
                  type="button"
                  className="link min-h-11 justify-self-end"
                  onClick={() => removeLine(lot.id)}
                >
                  Bỏ<span className="sr-only"> lô {lot.lotCode}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && <SubmitError error={error} />}
      <Button
        type="submit"
        variant={kind === 'huy' ? 'danger' : 'primary'}
        disabled={busy || lines.length === 0}
        className="w-full sm:w-auto sm:min-w-48"
      >
        {busy ? 'Đang lập phiếu...' : submitLabel}
      </Button>
    </form>
  );
}

function SubmitError({ error }: { error: ApiError }) {
  // Lần gửi trước thực ra đã thành công, chỉ là câu trả lời bị mất trên đường về.
  if (error.code === 'IDEMPOTENCY_KEY_REUSED') {
    return (
      <Notice>
        Phiếu gửi lần trước đã được lập với nội dung trước khi bạn sửa. Mở trang Phiếu để kiểm tra,
        rồi lập phiếu mới nếu còn thiếu.
      </Notice>
    );
  }
  if (error.code === 'NETWORK' || error.code === 'UNAVAILABLE') {
    return (
      <ErrorNote>
        {error.message} Phiếu vẫn còn trên màn hình, bấm lại nút lập phiếu sẽ không tạo phiếu trùng.
      </ErrorNote>
    );
  }
  return <ErrorNote>{error.message}</ErrorNote>;
}
