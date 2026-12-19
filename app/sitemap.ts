import type { MetadataRoute } from "next";
import { repoHref } from "@/lib/repo-route";
import { SEED_REPOS } from "@/lib/seed-catalog";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/store`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/error-119`, changeFrequency: "monthly", priority: 0.7 },
  ];
  const repos: MetadataRoute.Sitemap = SEED_REPOS.flatMap((repo) => {
    const href = repoHref(repo.fullName);
    if (!href) return [];
    return [
      {
        url: `${SITE_URL}${href}`,
        lastModified: repo.pushedAt ? new Date(`${repo.pushedAt.slice(0, 10)}T00:00:00Z`) : undefined,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      },
    ];
  });
  return [...pages, ...repos];
}
