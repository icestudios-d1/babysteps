import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Node.js-only packages — loaded at runtime from the standalone node_modules.
  serverExternalPackages: ['postgres', 'drizzle-orm', 'bcryptjs', 'web-push'],
};

export default nextConfig;
