'use client';

import { useState } from 'react';
import { api, errorMessage, withQuery } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import type { Product, Suggestion } from '@/lib/types';
import { ProductName } from './new-lot-form';
import { SearchPicker } from './search-picker';
import { Button, ErrorNote, Field } from './ui';

/** Chọn sản phẩm và số lượng, hệ thống chọn lô hết hạn sớm nhất trước (FR-07). */
export function FefoForm({
  warehouseId,
  onSuggest,
}: {
  warehouseId: string;
  onSuggest: (product: Product, lines: Suggestion['lines']) => void;
}) {
  const [product, setProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!warehouseId) return <p className="text-muted">Chọn kho trước để biết kho còn lô nào.</p>;
  if (!product) {
    return (
      <SearchPicker<Product>
        label="Sản phẩm cần xuất"
        path="/products"
        placeholder="Tên hoặc SKU"
        empty="Không có sản phẩm này."
        render={(item) => <ProductName product={item} />}
        onPick={(item) => {
          setProduct(item);
          setError('');
        }}
      />
    );
  }

  const suggest = async () => {
    setBusy(true);
    setError('');
    try {
      const { lines, shortage } = await api<Suggestion>(
        withQuery('/stock/suggestions', { warehouseId, productId: product.id, quantity }),
      );
      if (shortage > 0) {
        const available = Number(quantity) - shortage;
        setError(
          `Kho này chỉ còn ${formatNumber(available)} ${product.unit} chưa hết hạn, thiếu ${formatNumber(shortage)}.`,
        );
        return;
      }
      onSuggest(product, lines);
      setProduct(null);
      setQuantity('');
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
      <Field label={`Số lượng cần xuất (${product.unit})`} className="max-w-60">
        <input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          className="field"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </Field>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Button
        variant="secondary"
        disabled={busy || !(Number(quantity) > 0)}
        onClick={() => void suggest()}
      >
        {busy ? 'Đang chọn lô...' : 'Chọn lô theo hạn dùng'}
      </Button>
    </div>
  );
}
