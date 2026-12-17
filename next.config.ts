import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const privateReportHeaders = [
      {
        key: "Referrer-Policy",
        value: "no-referrer",
      },
      {
        key: "X-Robots-Tag",
        value: "noindex, nofollow",
      },
      {
        key: "Cache-Control",
        value: "private, no-store, max-age=0, must-revalidate",
      },
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
    ];

    return [
      {
        source: "/report/:path*",
        headers: privateReportHeaders,
      },
      {
        source: "/api/reports/:path*",
        headers: privateReportHeaders,
      },
    ];
  },
};

export default nextConfig;
