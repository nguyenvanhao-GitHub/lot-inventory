'use client';

import { type FormEvent, type ReactNode, useState } from 'react';
import { useSWRConfig } from 'swr';
import { api, errorMessage } from '@/lib/api';
import type { Product, Warehouse } from '@/lib/types';
import { Dialog } from './dialog';
import { Button, ErrorNote, Field } from './ui';

/** null: đang đóng. 'new': thêm mới. Còn lại: mục đang sửa. */
export type Editing<T> = T | 'new' | null;

interface Props<T> {
  editing: T | 'new';
  onClose: () => void;
}

export function ProductDialog({ editing, onClose }: Props<Product>) {
  const product = editing === 'new' ? null : editing;
  return (
    <CatalogDialog
      title={product ? `Sửa ${product.name}` : 'Thêm sản phẩm'}
      path="/products"
      id={product?.id}
      onClose={onClose}
      toBody={(form) => ({
        name: form.get('name'),
        minStock: Number(form.get('minStock')),
        ...(product
          ? { isActive: form.get('isActive') === 'on' }
          : { sku: form.get('sku'), unit: form.get('unit') }),
      })}
    >
      <Field label="Tên">
        <input
          name="name"
          className="field"
          required
          maxLength={200}
          defaultValue={product?.name}
        />
      </Field>
      {!product && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="SKU" hint="Không sửa được về sau">
            <input name="sku" className="field uppercase" required maxLength={64} />
          </Field>
          <Field label="Đơn vị" hint="Không sửa được về sau">
            <input name="unit" className="field" required maxLength={32} placeholder="hộp" />
          </Field>
        </div>
      )}
      <Field label="Mức tối thiểu" hint="Tổng tồn dưới mức này thì báo quản lý">
        <input
          name="minStock"
          type="number"
          inputMode="numeric"
          min={0}
          max={1_000_000}
          step={1}
          required
          className="field"
          defaultValue={product?.minStock ?? 0}
        />
      </Field>
      {product && <ActiveField isActive={product.isActive} />}
    </CatalogDialog>
  );
}

export function WarehouseDialog({ editing, onClose }: Props<Warehouse>) {
  const warehouse = editing === 'new' ? null : editing;
  return (
    <CatalogDialog
      title={warehouse ? `Sửa ${warehouse.name}` : 'Thêm kho'}
      path="/warehouses"
      id={warehouse?.id}
      onClose={onClose}
      toBody={(form) => ({
        name: form.get('name'),
        ...(warehouse ? { isActive: form.get('isActive') === 'on' } : { code: form.get('code') }),
      })}
    >
      <Field label="Tên">
        <input
          name="name"
          className="field"
          required
          maxLength={120}
          defaultValue={warehouse?.name}
        />
      </Field>
      {warehouse ? (
        <ActiveField isActive={warehouse.isActive} />
      ) : (
        <Field label="Mã kho" hint="Không sửa được về sau">
          <input name="code" className="field uppercase" required maxLength={32} />
        </Field>
      )}
    </CatalogDialog>
  );
}

function ActiveField({ isActive }: { isActive: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-2">
      <input
        name="isActive"
        type="checkbox"
        defaultChecked={isActive}
        className="size-5 accent-steel"
      />
      Đang dùng
    </label>
  );
}

function CatalogDialog({
  title,
  path,
  id,
  toBody,
  onClose,
  children,
}: {
  title: string;
  path: string;
  /** Có id là sửa, không có là thêm mới. */
  id?: string;
  toBody: (form: FormData) => object;
  onClose: () => void;
  children: ReactNode;
}) {
  const { mutate } = useSWRConfig();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = toBody(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      await api(id ? `${path}/${id}` : path, { method: id ? 'PATCH' : 'POST', body });
      await mutate((key) => typeof key === 'string' && key.startsWith(path));
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(event) => void save(event)} className="space-y-4">
        {children}
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Đóng
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
