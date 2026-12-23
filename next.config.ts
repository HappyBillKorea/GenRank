import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 첫 화면이 DB 저장 데이터로 요청 시 렌더링되므로 Cache Components는 사용하지 않는다.
  serverExternalPackages: ["@prisma/client", "@node-rs/argon2"],
  poweredByHeader: false,
  // 예전 서비스(구매 후회 방지 시뮬레이터 등) 주소로 들어오면 게임으로 보낸다. 임시 이동(307).
  async redirects() {
    return [{ source: "/opengraph-image", destination: "/og.png", permanent: false }, ...["/category/:path*", "/v/:path*", "/how", "/saved", "/add", "/dangol/:path*", "/admin/:path*", "/owner"].map((source) => ({ source, destination: "/", permanent: false }))];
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
