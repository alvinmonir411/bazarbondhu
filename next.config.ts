import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ['pg', 'mongodb', 'multer'],
};

export default nextConfig;
