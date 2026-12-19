/**
 * Upserts the static catalog (215 repos) and error patterns into Supabase.
 *   npm run db:seed              # needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
 *   npm run db:seed -- --dry-run # print what would be written, touch nothing
 *
 * Idempotent: run it as often as you like. Stars and pushed_at already in the database are kept
 * when they are newer than the static values, so a re-seed never undoes `npm run db:sync`.
 * The service role key is read from the environment only and never printed.
 */
import { curatedRows, errorPatternRows, type CuratedRepoRow } from "../lib/catalog-rows";
import { getSupabaseAdmin, readSupabaseConfig } from "../lib/supabase";
import { hasFlag, loadLocalEnv } from "./env";

const CHUNK = 50;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function main() {
  loadLocalEnv();
  const repos = curatedRows();
  const errors = errorPatternRows();
  const byShelf = new Map<string, number>();
  for (const row of repos) byShelf.set(row.category, (byShelf.get(row.category) ?? 0) + 1);
  console.log(`catalog: ${repos.length} repos (${[...byShelf].map(([k, v]) => `${k} ${v}`).join(", ")}), ${errors.length} error patterns`);

  if (hasFlag("--dry-run")) {
    console.log("dry run: nothing written.");
    return;
  }
  if (!readSupabaseConfig()) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set (or malformed). Nothing written.");
    process.exit(1);
  }
  const db = getSupabaseAdmin();
  if (!db) process.exit(1);

  // Keep fresher GitHub numbers that a previous sync wrote.
  const { data: existing, error: readError } = await db.from("curated_repos").select("full_name, stars, pushed_at");
  if (readError) throw new Error(`read curated_repos failed (${readError.code ?? "error"})`);
  const live = new Map((existing ?? []).map((row) => [String(row.full_name).toLowerCase(), row as { stars: number; pushed_at: string | null }]));
  const merged: CuratedRepoRow[] = repos.map((row) => {
    const current = live.get(row.full_name.toLowerCase());
    if (!current) return row;
    return {
      ...row,
      stars: Math.max(row.stars, Number(current.stars) || 0),
      pushed_at: [row.pushed_at, current.pushed_at].filter((v): v is string => Boolean(v)).sort().at(-1) ?? null,
    };
  });

  for (const part of chunks(merged, CHUNK)) {
    const { error } = await db.from("curated_repos").upsert(part, { onConflict: "full_name" });
    if (error) throw new Error(`upsert curated_repos failed (${error.code ?? "error"})`);
  }
  for (const part of chunks(errors, CHUNK)) {
    const { error } = await db.from("error_patterns").upsert(part, { onConflict: "id" });
    if (error) throw new Error(`upsert error_patterns failed (${error.code ?? "error"})`);
  }

  const [{ count: repoCount }, { count: errorCount }] = await Promise.all([
    db.from("curated_repos").select("full_name", { count: "exact", head: true }),
    db.from("error_patterns").select("id", { count: "exact", head: true }),
  ]);
  console.log(`done: curated_repos ${repoCount ?? "?"} rows, error_patterns ${errorCount ?? "?"} rows.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "seed failed");
  process.exit(1);
});
