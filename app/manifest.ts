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
    theme_color: "#ffd34d",
    icons: [{ src: "/unibi-bee.png", sizes: "192x192", type: "image/png", purpose: "any" }],
    shortcuts: [{ name: "마감 캘린더", url: "/?view=calendar" }],
  };
}
