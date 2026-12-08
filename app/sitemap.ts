import type { MetadataRoute } from "next";
import { siteUrl } from "../lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${siteUrl}/`, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/?view=calendar`, changeFrequency: "daily", priority: 0.5 },
    { url: `${siteUrl}/llms.txt`, changeFrequency: "daily", priority: 0.3 },
  ];
}
