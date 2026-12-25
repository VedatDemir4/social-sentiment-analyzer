import type { NextConfig } from 'next';
import pkg from './package.json' with { type: 'json' };

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: ['127.0.0.1'],
  env: {
    // Alt bilgideki sürüm numarası package.json'dan gelir.
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  async redirects() {
    return [{ source: '/', destination: '/tekli', permanent: false }];
  },
};

export default nextConfig;
