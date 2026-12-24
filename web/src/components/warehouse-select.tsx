'use client';

import useSWR from 'swr';
import type { Warehouse } from '@/lib/types';

export function WarehouseSelect({
  value,
  onChange,
  emptyLabel,
  required,
}: {
  value: string;
  onChange: (id: string) => void;
  emptyLabel: string;
  required?: boolean;
}) {
  const { data = [] } = useSWR<Warehouse[]>('/warehouses');
  return (
    <select
      className="field"
      value={value}
      required={required}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{emptyLabel}</option>
      {data.map((warehouse) => (
        <option key={warehouse.id} value={warehouse.id}>
          {warehouse.code}, {warehouse.name}
        </option>
      ))}
    </select>
  );
}
