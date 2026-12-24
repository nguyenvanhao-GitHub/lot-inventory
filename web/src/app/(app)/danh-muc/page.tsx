'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { useUser } from '@/components/app-shell';
import { type Editing, ProductDialog, WarehouseDialog } from '@/components/catalog-dialogs';
import { Button, Loaded, Table } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import type { Product, Warehouse } from '@/lib/types';

export default function CatalogPage() {
  const { isManager } = useUser();
  const products = useSWR<Product[]>('/products?includeInactive=true');
  const warehouses = useSWR<Warehouse[]>('/warehouses?includeInactive=true');
  const [product, setProduct] = useState<Editing<Product>>(null);
  const [warehouse, setWarehouse] = useState<Editing<Warehouse>>(null);

  return (
    <>
      <h1 className="mb-6">Danh mục</h1>
      <section className="mb-10">
        <div className="mb-3 flex items-center justify-between">
          <h2>Sản phẩm</h2>
          {isManager && <Button onClick={() => setProduct('new')}>Thêm sản phẩm</Button>}
        </div>
        <Loaded query={products} empty="Chưa có sản phẩm nào.">
          {(items) => (
            <Table
              head={
                <>
                  <th>Tên</th>
                  <th>SKU</th>
                  <th>Đơn vị</th>
                  <th className="text-right">Mức tối thiểu</th>
                  {isManager && <th />}
                </>
              }
            >
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="min-w-44">
                    <NameWithState item={item} />
                  </td>
                  <td className="whitespace-nowrap">{item.sku}</td>
                  <td>{item.unit}</td>
                  <td className="text-right">{formatNumber(item.minStock)}</td>
                  {isManager && (
                    <td className="text-right">
                      <EditButton name={item.name} onClick={() => setProduct(item)} />
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          )}
        </Loaded>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2>Kho</h2>
          {isManager && <Button onClick={() => setWarehouse('new')}>Thêm kho</Button>}
        </div>
        <Loaded query={warehouses} empty="Chưa có kho nào.">
          {(items) => (
            <Table
              head={
                <>
                  <th>Tên</th>
                  <th>Mã</th>
                  {isManager && <th />}
                </>
              }
            >
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <NameWithState item={item} />
                  </td>
                  <td>{item.code}</td>
                  {isManager && (
                    <td className="text-right">
                      <EditButton name={item.name} onClick={() => setWarehouse(item)} />
                    </td>
                  )}
                </tr>
              ))}
            </Table>
          )}
        </Loaded>
      </section>

      {product && <ProductDialog editing={product} onClose={() => setProduct(null)} />}
      {warehouse && <WarehouseDialog editing={warehouse} onClose={() => setWarehouse(null)} />}
    </>
  );
}

function NameWithState({ item }: { item: { name: string; isActive: boolean } }) {
  return (
    <>
      {item.name}
      {!item.isActive && <span className="text-muted"> (ngừng dùng)</span>}
    </>
  );
}

function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button type="button" className="link" onClick={onClick}>
      Sửa<span className="sr-only"> {name}</span>
    </button>
  );
}
