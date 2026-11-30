import type { MetadataRoute } from "next";
import { allowIndexing, site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!site.origin || !allowIndexing) return [];
  const paths = ["/", "/how-it-works", "/features", "/downloads", "/waitlist", "/ios", "/faq", "/support", "/contact", "/delete-account", "/cookies", "/labels-and-markings"];
  return paths.map((path) => ({ url: `${site.origin}${path}`, changeFrequency: path === "/" ? "weekly" : "monthly", priority: path === "/" ? 1 : ["/features", "/downloads", "/waitlist"].includes(path) ? 0.8 : 0.5 }));
}
