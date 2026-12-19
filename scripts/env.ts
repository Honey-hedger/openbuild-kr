import { existsSync } from "node:fs";

/** Loads .env.local then .env for local script runs. Values already in the environment win. */
export function loadLocalEnv(): void {
  for (const file of [".env.local", ".env"]) {
    if (!existsSync(file)) continue;
    try {
      process.loadEnvFile(file);
    } catch {
      // A malformed env file is ignored; the script reports missing settings itself.
    }
  }
}

export function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(name);
}
