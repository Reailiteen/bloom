import type { MetadataRoute } from "next";
import { allowIndexing, site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!site.origin || !allowIndexing) return [];
  const paths = ["/", "/download", "/waitlist", "/ios", "/faq", "/support", "/contact", "/delete-account", "/cookies"];
  return paths.map((path) => ({ url: `${site.origin}${path}`, changeFrequency: path === "/" ? "weekly" : "monthly", priority: path === "/" ? 1 : path === "/download" || path === "/waitlist" ? 0.8 : 0.5 }));
}
