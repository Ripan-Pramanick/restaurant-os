/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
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
  webpack: (config, { isServer, webpack }) => {
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
        resource.request = resource.request.replace(/^node:/, '');
      })
    );

    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: false,
        fs: false,
        path: false,
        stream: false,
        buffer: false,
      };
    }

    return config;
  },
};

export default nextConfig;