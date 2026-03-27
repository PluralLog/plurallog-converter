/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  images: {
    unoptimized: true,
  },
  // if you're deploying to a subdirectory, set basePath here
  // basePath: '/converter',
};

module.exports = nextConfig;
