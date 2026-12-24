const KEY = 'warehouseId';

/** Nhớ kho dùng lần trước. Trình duyệt có thể chặn localStorage, khi đó coi như chưa chọn. */
export function rememberedWarehouse(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberWarehouse(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Không lưu được cũng không sao.
  }
}
