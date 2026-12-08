import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // 정적 셸을 먼저 보내고 공고 데이터는 'use cache' + 태그 무효화로 다룬다(Next.js 16 Cache Components).
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
      ],
    }];
  },
};
export default config;
