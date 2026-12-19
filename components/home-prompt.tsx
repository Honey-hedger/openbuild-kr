"use client";

import { ArrowRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { exploreHref } from "@/lib/flow";

export function HomePrompt() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const ready = query.trim().length >= 2;

  useEffect(() => {
    // Desktop only: focusing on a phone would pop the keyboard over the page.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  return (
    <main className="mx-auto flex min-h-[calc(100svh-9rem)] max-w-xl flex-col justify-center px-4 pb-24 pt-12">
      <h1 className="text-center text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">
        어떤 걸 만드시겠습니까?
      </h1>
      <form
        action="/explore"
        method="get"
        className="mt-7"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          router.push(exploreHref(query));
        }}
      >
        <label htmlFor="home-goal" className="sr-only">
          만들고 싶은 것
        </label>
        <div className="flex min-h-14 items-center gap-3 rounded-[10px] border border-line bg-elevated pl-4 pr-2 focus-within:border-line-strong">
          <Search className="h-4 w-4 shrink-0 text-ash" aria-hidden="true" />
          <input
            ref={inputRef}
            id="home-goal"
            name="q"
            data-testid="home-goal"
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ash"
            value={query}
            maxLength={400}
            autoComplete="off"
            enterKeyHint="go"
            placeholder="예: PDF 표를 엑셀로 뽑는 도구"
            onChange={(event) => setQuery(event.target.value)}
          />
          <button
            type="submit"
            data-testid="home-submit"
            aria-label="시작하기"
            className="cta-btn inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cta text-cta-ink disabled:opacity-30"
            disabled={!ready}
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </main>
  );
}
