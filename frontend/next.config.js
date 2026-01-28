/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  skipTrailingSlashRedirect: true,  // Don't redirect trailing slashes - let backend handle it
  async rewrites() {
    const apiUrl = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    return {
      beforeFiles: [
        // Rewrite API calls with trailing slash
        {
          source: '/api/:path*/',
          destination: `${apiUrl}/api/:path*/`,
        },
        // Rewrite API calls without trailing slash - preserve as-is
        {
          source: '/api/:path*',
          destination: `${apiUrl}/api/:path*`,
        },
      ],
    };
  },
};

module.exports = nextConfig;
