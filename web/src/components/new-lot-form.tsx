'use client';

import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import type { Lot, Product } from '@/lib/types';
import { SearchPicker } from './search-picker';
import { Button, ErrorNote, Field } from './ui';

/** Khai báo lô vừa nhận từ nhà cung cấp. Không dùng thẻ form vì nằm trong form lập phiếu. */
export function NewLotForm({ onCreated }: { onCreated: (lot: Lot) => void }) {
  const [product, setProduct] = useState<Product | null>(null);
  const [lotCode, setLotCode] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!product) {
    return (
      <SearchPicker<Product>
        label="Sản phẩm"
        path="/products"
        placeholder="Tên hoặc SKU"
        empty="Không có sản phẩm này. Quản lý thêm sản phẩm ở trang Danh mục."
        render={(item) => <ProductName product={item} />}
        onPick={setProduct}
      />
    );
  }

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const body = { productId: product.id, lotCode, expiresOn: expiresOn || undefined };
      onCreated(await api<Lot>('/lots', { method: 'POST', body }));
      setLotCode('');
      setExpiresOn('');
      setProduct(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p>
        <ProductName product={product} />{' '}
        <button type="button" className="link ml-2" onClick={() => setProduct(null)}>
          Đổi sản phẩm
        </button>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mã lô" hint="Theo mã in trên thùng hàng">
          <input
            className="field uppercase"
            value={lotCode}
            maxLength={64}
            onChange={(event) => setLotCode(event.target.value)}
          />
        </Field>
        <Field label="Hạn dùng" hint="Bỏ trống nếu hàng không có hạn">
          <input
            type="date"
            className="field"
            value={expiresOn}
            onChange={(event) => setExpiresOn(event.target.value)}
          />
        </Field>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Button variant="secondary" disabled={busy || !lotCode.trim()} onClick={() => void create()}>
        {busy ? 'Đang tạo lô...' : 'Tạo lô và thêm vào phiếu'}
      </Button>
    </div>
  );
}

export function ProductName({ product }: { product: Product }) {
  return (
    <>
      <span className="font-medium">{product.name}</span>{' '}
      <span className="text-sm text-muted">{product.sku}</span>
    </>
  );
}
