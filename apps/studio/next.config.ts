import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: [
    '@pocket-pet/shared',
    '@pocket-pet/schema',
    '@pocket-pet/core',
    '@pocket-pet/renderer',
    '@pocket-pet/sensor',
    '@pocket-pet/provider',
    '@pocket-pet/storage',
  ],
};

export default nextConfig;
