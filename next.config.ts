import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 모든 화면이 DB 저장 데이터로 요청 시 렌더링되므로 Cache Components는 사용하지 않는다.
  serverExternalPackages: ["@prisma/client"],
  poweredByHeader: false,
  // 예전 서비스(단골집 지도·사장님용 화면) 주소로 들어오면 첫 화면으로 보낸다. 임시 이동(307).
  async redirects() {
    return ["/dangol", "/dangol/:path*", "/admin", "/admin/:path*", "/owner", "/diagnosis/:path*", "/draft/:path*", "/share/:id", "/site/:path*"].map((source) => ({
      source,
      destination: "/",
      permanent: false,
    }));
  },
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
