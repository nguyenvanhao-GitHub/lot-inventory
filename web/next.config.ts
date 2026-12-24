import type { NextConfig } from 'next';
import { networkInterfaces } from 'node:os';

/** Địa chỉ của máy này trong mạng nội bộ, để mở bản phát triển từ điện thoại. */
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter(({ family, internal }) => family === 'IPv4' && !internal)
  .map(({ address }) => address);

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  allowedDevOrigins: lanAddresses,
  // Khi phát triển, web chuyển /api sang NestJS để trình duyệt chỉ thấy một địa chỉ.
  // Trên server, Caddy làm việc này nên request không đi qua Next.js.
  rewrites: async () => [
    {
      source: '/api/:path*',
      destination: `${process.env.API_URL ?? 'http://127.0.0.1:4000'}/api/:path*`,
    },
  ],
};

export default config;
