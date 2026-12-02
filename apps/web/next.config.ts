/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    '@restaurant-os/auth',
    '@restaurant-os/business-logic',
    '@restaurant-os/database',
    '@restaurant-os/inventory-engine',
    '@restaurant-os/order-engine',
    '@restaurant-os/payment-engine',
    '@restaurant-os/printer',
    '@restaurant-os/types',
    '@restaurant-os/ui',
    '@restaurant-os/validation',
  ],
  webpack: (config: Record<string, any>, { isServer }: { isServer: boolean }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: false,
        fs: false,
        path: false,
      };
    }
    return config;
  },
};

export default nextConfig;