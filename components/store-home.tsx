"use client";

import { ChipCheck, choiceClass, tabClass } from "./choice";
import Link from "next/link";
import { Bookmark, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CategoryIconTile } from "@/components/category-icon";
import { useBookmarks } from "@/components/bookmark-button";
import { RepoSubmitForm } from "@/components/repo-submit-form";
import { StoreCard } from "@/components/store-card";
import { searchStore } from "@/lib/gallery";
import { repoHref } from "@/lib/repo-route";
import {
  GALLERY_CATEGORIES,
  GALLERY_DIFFICULTIES,
  SORT_OPTIONS,
  type GalleryCategory,
  type ProjectCard,
  type GalleryDifficulty,
  type SortOption,
} from "@/lib/types";

/**
 * `catalog` is the list the server read (Supabase rows, or the static 215 when the database is off).
 * Search, filters, sort, the saved tab and the count all use this one list.
 */
export function StoreHome({ catalog }: { catalog: ProjectCard[] }) {
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GalleryCategory>("all");
  const [difficulty, setDifficulty] = useState<GalleryDifficulty>("all");
  const [sort, setSort] = useState<SortOption>("popular");
  const [view, setView] = useState<"all" | "saved">("all");
  const bookmarks = useBookmarks();

  const searched = useMemo(
    () => searchStore({ query, category, difficulty, sort, cards: catalog }),
    [query, category, difficulty, sort, catalog],
  );
  const cards = useMemo(
    () => (view === "saved" ? searched.filter((card) => bookmarks.includes(card.id)) : searched),
    [view, searched, bookmarks],
  );
  // Repos saved from a live-search detail page are not in the catalog; list them as plain links.
  const savedOutside = useMemo(
    () => (view === "saved" ? bookmarks.filter((name) => !catalog.some((card) => card.id === name)) : []),
    [view, bookmarks, catalog],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      event.preventDefault();
      searchRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function resetFilters() {
    setQuery("");
    setCategory("all");
    setDifficulty("all");
    setSort("popular");
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <section className="max-w-3xl">
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">
          한국어로 고르는 오픈소스 스토어
        </h1>
        <p className="mt-3 text-sm leading-7 text-body sm:text-base">
          검증된 공개 저장소를 카테고리와 난이도로 둘러보고, 카드를 눌러 상세와 시작 가이드로 이어 갑니다.
        </p>
        <label className="mt-6 block" htmlFor="store-search">
          <span className="sr-only">스토어 검색</span>
          <div className="flex min-h-14 items-center gap-3 rounded-[10px] border border-line bg-elevated px-4 focus-within:border-line-strong">
            <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <input
              ref={searchRef}
              id="store-search"
              data-testid="store-search"
              className="h-14 w-full bg-transparent text-base text-ink outline-none placeholder:text-ash"
              value={query}
              maxLength={400}
              placeholder="저장소 이름, 하는 일, 스택으로 찾기"
              onChange={(event) => setQuery(event.target.value)}
            />
            <kbd className="hidden rounded-md border border-line px-2 py-1 text-xs text-muted sm:inline">/</kbd>
          </div>
        </label>
      </section>

      <div className="mt-8 lg:grid lg:grid-cols-[220px_1fr] lg:gap-8">
        <aside className="hidden lg:block">
          <p className="px-2 text-xs font-medium text-muted">카테고리</p>
          <div className="mt-2 space-y-1" role="tablist" aria-label="카테고리">
            {GALLERY_CATEGORIES.map((item) => {
              const selected = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm ${choiceClass(selected)}`}
                  onClick={() => setCategory(item.id)}
                >
                  <CategoryIconTile category={item.id} size="sm" />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  <ChipCheck selected={selected} />
                </button>
              );
            })}
          </div>
        </aside>

        <section>
          <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 tab-scroll lg:hidden" role="tablist" aria-label="카테고리">
            {GALLERY_CATEGORIES.map((item) => {
              const selected = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(selected)}`}
                  onClick={() => setCategory(item.id)}
                >
                  <ChipCheck selected={selected} />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex gap-1 border-b border-line-soft" role="tablist" aria-label="보기">
            {(
              [
                { id: "all", label: "전체" },
                { id: "saved", label: "저장함" },
              ] as const
            ).map((item) => {
              const selected = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  data-testid={`store-view-${item.id}`}
                  aria-selected={selected}
                  className={`-mb-px inline-flex min-h-11 items-center gap-1.5 px-3 text-sm ${tabClass(selected)}`}
                  onClick={() => setView(item.id)}
                >
                  {item.id === "saved" ? <Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                  {item.label}
                  {item.id === "saved" && bookmarks.length > 0 ? (
                    <span className="tabular-nums text-xs text-muted">{bookmarks.length}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {GALLERY_DIFFICULTIES.map((item) => {
                const selected = difficulty === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ${choiceClass(selected)}`}
                    aria-pressed={selected}
                    onClick={() => setDifficulty(item.id)}
                  >
                    <ChipCheck selected={selected} />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <p className="text-sm text-muted">
                <span className="tabular-nums">{catalog.length}</span>개 중{" "}
                <span className="tabular-nums">{cards.length}</span>개
              </p>
              <label className="text-sm text-muted" htmlFor="store-sort">
                정렬
              </label>
              <select
                id="store-sort"
                className="choice min-h-11 rounded-lg border-2 border-select bg-select-bg px-3 text-sm font-semibold text-ink"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortOption)}
              >
                {SORT_OPTIONS.map((item) => (
                  <option key={item.id} value={item.id} className="bg-elevated font-normal">
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {view === "saved" && bookmarks.length === 0 ? (
            <div className="mt-8 rounded-[10px] border border-line bg-card p-6" data-testid="saved-empty">
              <p className="text-sm text-body">아직 저장한 오픈소스가 없어요.</p>
              <p className="mt-1 text-sm text-muted">카드 오른쪽 위 책갈피를 누르면 이 브라우저에 담아 둡니다.</p>
              <button
                type="button"
                className="ghost-btn mt-4 inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                onClick={() => setView("all")}
              >
                전체 보기
              </button>
            </div>
          ) : cards.length === 0 && savedOutside.length === 0 ? (
            <div className="mt-8 rounded-[10px] border border-line bg-card p-6">
              <p className="text-sm text-body">조건에 맞는 저장소가 없어요.</p>
              <button
                type="button"
                className="ghost-btn mt-4 inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm"
                onClick={resetFilters}
              >
                필터 초기화
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {cards.map((project) => (
                <StoreCard key={project.id} project={project} />
              ))}
            </div>
          )}
          {savedOutside.length > 0 ? (
            <div className="mt-6">
              <p className="text-xs text-muted">검색으로 찾아 저장한 저장소</p>
              <ul className="mt-2 space-y-1">
                {savedOutside.map((name) => {
                  const href = repoHref(name);
                  return href ? (
                    <li key={name}>
                      <Link href={href} className="inline-flex min-h-11 items-center text-sm text-body hover:text-ink">
                        {name}
                      </Link>
                    </li>
                  ) : null;
                })}
              </ul>
            </div>
          ) : null}
          <RepoSubmitForm />
        </section>
      </div>
    </main>
  );
}
