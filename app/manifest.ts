import type { MetadataRoute } from "next";
import { siteDescription, siteName } from "../lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${siteName} · 공모전 갤러리`,
    short_name: siteName,
    description: siteDescription,
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#fffbf2",
    theme_color: "#fffbf5",
    id: "/",
    scope: "/",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "관심 공고", url: "/?liked=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "마감 임박", url: "/?due=week&sort=deadline", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "마감 캘린더", url: "/?view=calendar", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
