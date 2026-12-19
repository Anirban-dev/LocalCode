import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  allowedDevOrigins: ['3000-code.apcorp.binaryabyss.com', 'immerse-royal-decoy.ngrok-free.dev'],
  output: 'export',
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
        ],
      },
    ];
  },
};

export default nextConfig;
