import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 모든 화면이 DB 저장 데이터로 요청 시 렌더링되므로 Cache Components는 사용하지 않는다.
  serverExternalPackages: ["@prisma/client"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
