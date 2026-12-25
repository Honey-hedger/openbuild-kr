import "server-only";

import { cacheLife } from "next/cache";
import type { CacheStore } from "./cache";
import {
  findCatalogCard,
  loadCatalog,
  loadErrorPatterns,
  type CatalogResult,
  type ErrorPatternResult,
} from "./catalog-db";
import type { ProjectCard } from "./types";

/**
 * Page-facing reads of the catalog and the error 119 patterns (Cache Components `use cache`).
 *
 * - The result is cached by Next.js and regenerated in the background about every 5 minutes, so an
 *   edit in Supabase shows up on /store, /error-119 and the repo pages without a redeploy.
 * - Without SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (local, CI, `next build` without env) the
 *   loaders return the static lists, so pages still prerender.
 * - A slow (1.5 s limit), failing or empty database also falls back to the static lists.
 * - Only public catalog data passes through here. Nothing from visitors.
 */

// `use cache` is the only cache layer here, so a Supabase edit is visible within one revalidate.
const PASS_THROUGH: CacheStore = {
  async get() {
    return undefined;
  },
  async set() {},
  async delete() {},
};

const PROFILE = { stale: 300, revalidate: 300, expire: 86_400 } as const;

export async function getStoreCatalog(): Promise<CatalogResult> {
  "use cache";
  cacheLife(PROFILE);
  return loadCatalog({ cache: PASS_THROUGH });
}

export async function getErrorPatterns(): Promise<ErrorPatternResult> {
  "use cache";
  cacheLife(PROFILE);
  return loadErrorPatterns({ cache: PASS_THROUGH });
}

/** The card for a repo page: the database row when there is one, else the static seed, else null. */
export async function getCatalogCard(fullName: string): Promise<ProjectCard | null> {
  const { cards } = await getStoreCatalog();
  return findCatalogCard(cards, fullName);
}
