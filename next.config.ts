import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 모든 화면이 DB 저장 데이터로 요청 시 렌더링되므로 Cache Components는 사용하지 않는다.
  serverExternalPackages: ["@prisma/client"],
  poweredByHeader: false,
  // 예전 사장님용 화면(가게 확인·시안 신청·결과 공유)은 없앴다. 저장해 둔 주소로 들어오면 단골집 지도로 보낸다.
  // 다시 쓸 수도 있는 주소라 영구 이동(308)이 아니라 임시 이동(307)으로 둔다.
  async redirects() {
    return ["/owner", "/diagnosis/:path*", "/draft/:path*", "/share/:id", "/site/:path*"].map((source) => ({ source, destination: "/", permanent: false }));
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
