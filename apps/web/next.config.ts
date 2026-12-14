import type { NextConfig } from 'next';

const backendInternalUrl = process.env.BACKEND_INTERNAL_URL || 'http://localhost:3101';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@sefaz/contracts', '@sefaz/sefaz-parser'],
  experimental: {
    serverActions: {
      allowedOrigins: [
        'localhost:3100',
        '127.0.0.1:3100',
        '*.trycloudflare.com',
        '*.vercel.app',
      ],
    },
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendInternalUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
