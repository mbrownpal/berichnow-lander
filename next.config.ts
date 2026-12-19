import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: '/books',
        destination: '/store',
        permanent: false,
      },
      {
        source: '/kickstarter-temp',
        destination: '/store',
        permanent: false,
      },
      {
        source: '/kickstarter-temp.html',
        destination: '/store',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/mastermind',
        destination: '/mastermind.html',
      },
    ];
  },
};

export default nextConfig;
