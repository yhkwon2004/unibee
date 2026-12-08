import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import { siteDescription, siteName, siteUrl } from "../lib/site";
import "./globals.css";

// 한글 글꼴은 유니코드 범위별 조각으로 나뉘어 있어, 미리 받지 않고(preload: false) 화면에 쓰인 글자 조각만 받는다.
const sans = Noto_Sans_KR({ weight: "variable", display: "swap", preload: false, variable: "--font-sans", fallback: ["Apple SD Gothic Neo", "Malgun Gothic", "system-ui", "sans-serif"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${siteName} | 공모전 갤러리`, template: `%s | ${siteName}` },
  description: siteDescription,
  applicationName: siteName,
  icons: { icon: "/unibi-bee.png", apple: "/icons/apple-touch-icon.png" },
  // 아이폰 홈 화면에 설치했을 때 앱처럼 전체 화면으로 열린다.
  appleWebApp: { capable: true, title: siteName, statusBarStyle: "default" },
  openGraph: { type: "website", locale: "ko_KR", siteName, title: `${siteName} | 공모전 갤러리`, description: siteDescription, url: "/", images: [{ url: "/unibi-bee.png", width: 192, height: 192 }] },
  twitter: { card: "summary", title: `${siteName} | 공모전 갤러리`, description: siteDescription },
  alternates: { canonical: "/" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fffbf5" },
    { media: "(prefers-color-scheme: dark)", color: "#17130b" },
  ],
  colorScheme: "light dark",
  viewportFit: "cover",
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: siteName,
  url: `${siteUrl}/`,
  inLanguage: "ko-KR",
  potentialAction: { "@type": "SearchAction", target: `${siteUrl}/?q={search_term_string}`, "query-input": "required name=search_term_string" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={sans.variable}>
      <body>
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd).replace(/</g, "\\u003c") }} />
      </body>
    </html>
  );
}
