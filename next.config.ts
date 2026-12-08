import type { NextConfig } from "next";

const config: NextConfig = {
  devIndicators: false,
  // 정적 셸을 먼저 보내고 공고 데이터는 'use cache' + 태그 무효화로 다룬다(Next.js 16 Cache Components).
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // 연결이 끊기면 화면 이동·데이터 요청을 실패시키지 않고 기다렸다가, 다시 연결되면 자동으로 이어 받는다.
    useOffline: true,
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
      ],
    }, {
      // 서비스 워커는 항상 새로 받아 업데이트가 바로 퍼지게 한다.
      source: "/sw.js",
      headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
      ],
    }];
  },
};
export default config;
