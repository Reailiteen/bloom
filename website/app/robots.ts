import type { MetadataRoute } from "next";
import { allowIndexing, site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  if (!site.origin || !allowIndexing) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/ios/manage", "/ios/verify"] }, sitemap: `${site.origin}/sitemap.xml`, host: site.origin };
}
