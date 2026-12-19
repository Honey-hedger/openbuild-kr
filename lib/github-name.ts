const SAFE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;

export function isSafeRepoName(name: string): boolean {
  if (!SAFE_NAME.test(name)) return false;
  return name.split("/").every((part) => part !== "." && part !== ".." && !part.includes(".."));
}

export function publicRepoUrl(fullName: string): string | null {
  if (!isSafeRepoName(fullName)) return null;
  return `https://github.com/${fullName}`;
}
