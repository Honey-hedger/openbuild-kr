"use client";

import { ArrowRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EXAMPLES } from "@/lib/examples";
import { exploreHref } from "@/lib/flow";

const HOME_EXAMPLES = EXAMPLES.slice(0, 4);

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
    <main className="mx-auto flex min-h-[calc(100svh-8rem)] max-w-2xl flex-col justify-center px-4 py-12">
      <h1 className="text-center text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">
        어떤 걸 만드시겠습니까?
      </h1>
      <p className="mt-3 text-center text-sm leading-6 text-muted">
        검증된 오픈소스로 시작할지, AI로 새로 만들지 다음 화면에서 비교해 드려요.
      </p>

      <form
        action="/explore"
        method="get"
        className="mt-8"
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
          <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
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
            aria-label="갈래 보기"
            className="cta-btn inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cta text-cta-ink disabled:opacity-30"
            disabled={!ready}
          >
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </form>

      <div className="mt-4 flex flex-wrap justify-center gap-2" aria-label="예시로 채우기">
        {HOME_EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            className="ghost-btn inline-flex min-h-11 items-center rounded-full border border-line-soft px-4 text-sm text-muted"
            onClick={() => {
              setQuery(example.query);
              inputRef.current?.focus();
            }}
          >
            {example.label}
          </button>
        ))}
      </div>
    </main>
  );
}
