import { useEffect, useState } from 'react';

/** Trả về giá trị sau khi người dùng ngừng gõ một lúc, để không gọi API ở mỗi phím bấm. */
export function useDebounced<T>(value: T, delayMs = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
