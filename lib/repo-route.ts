import { isSafeRepoName, publicRepoUrl } from "./github-name";
import { seedToCard } from "./gallery";
import { seedByName } from "./seed-catalog";
import type { ProjectCard, RepoDetailResponse } from "./types";

function decodeSegment(value: string): string | null {
  try {
    const decoded = decodeURIComponent(value).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

export function parseRepoRoute(owner: string, name: string): string | null {
  const decodedOwner = decodeSegment(owner);
  const decodedName = decodeSegment(name);
  if (!decodedOwner || !decodedName) return null;
  if (decodedOwner.includes("/") || decodedName.includes("/")) return null;
  const fullName = `${decodedOwner}/${decodedName}`;
  return isSafeRepoName(fullName) ? fullName : null;
}

export function catalogCard(fullName: string): ProjectCard | null {
  const seed = seedByName(fullName);
  return seed ? seedToCard(seed) : null;
}

export function splitRepoName(fullName: string): { owner: string; name: string } | null {
  if (!isSafeRepoName(fullName)) return null;
  const slash = fullName.indexOf("/");
  return { owner: fullName.slice(0, slash), name: fullName.slice(slash + 1) };
}

export function repoHref(fullName: string): string | null {
  const parts = splitRepoName(fullName);
  if (!parts) return null;
  return `/repo/${encodeURIComponent(parts.owner)}/${encodeURIComponent(parts.name)}`;
}

export function startHref(fullName: string): string | null {
  const href = repoHref(fullName);
  return href ? `${href}/start` : null;
}

export function githubHref(fullName: string): string | null {
  return publicRepoUrl(fullName);
}

export function cardFromDetail(detail: RepoDetailResponse, catalog: ProjectCard | null): ProjectCard {
  const url = publicRepoUrl(detail.fullName);
  if (catalog) {
    return {
      ...catalog,
      id: catalog.id,
      title: catalog.title,
      url,
      stars: detail.stars,
      updatedAt: detail.pushedAt ?? catalog.updatedAt,
      license: detail.license ?? catalog.license,
      language: detail.language ?? catalog.language,
      prerequisites: catalog.prerequisites.length > 0 ? catalog.prerequisites : detail.prerequisites,
      install: detail.parsed.commands.length > 0 ? uniqueLines([...catalog.install, ...detail.parsed.commands]) : catalog.install,
    };
  }

  const headline = detail.headlineKo || detail.description || detail.fullName;
  const commands = detail.parsed.commands.length > 0 ? detail.parsed.commands : [`git clone https://github.com/${detail.fullName}.git`];
  return {
    kind: "repo",
    id: detail.fullName,
    title: detail.fullName,
    url,
    summaryKo: [
      headline,
      detail.useCaseKo || "공개 GitHub 저장소입니다. README의 빠른 시작을 기준으로 확인하세요.",
      detail.watchoutKo || "설치 명령은 README에서 추출한 힌트입니다. 확실하지 않으면 공식 문서를 따르세요.",
    ],
    difficulty: "intermediate",
    stars: detail.stars,
    updatedAt: detail.pushedAt,
    license: detail.license,
    language: detail.language,
    form: "library",
    prerequisites: detail.prerequisites.length > 0 ? detail.prerequisites : detail.parsed.requirements,
    stack: detail.language ? [detail.language] : ["README"],
    install: commands,
    run: ["README의 빠른 시작을 따라 한 번 실행합니다."],
    note: "설치 명령은 공개 README에서 추출했습니다. 확실하지 않으면 README를 기준으로 확인하세요.",
    files: ["README.md"],
    headlineKo: headline,
    useCaseKo: detail.useCaseKo ?? undefined,
    prosKo: detail.prosKo ?? undefined,
    watchoutKo: detail.watchoutKo ?? undefined,
    setupMinutes: detail.setupMinutes ?? undefined,
  };
}

function uniqueLines(lines: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const line of lines) {
    const key = line.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(line);
  }
  return result;
}
