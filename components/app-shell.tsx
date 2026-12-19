"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import { ConnectModal } from "@/components/connect-modal";
import { ConnectProvider, useConnect } from "@/components/connect-context";
import { clearAllUserState, getLlmServerSnapshot, getLlmSnapshot, subscribeLlm } from "@/lib/storage";
import { LLM_PROVIDER_LABEL } from "@/lib/types";

const NAV = [
  { href: "/", label: "스토어" },
  { href: "/recommend", label: "AI 추천" },
  { href: "/error-119", label: "에러 119" },
] as const;

function navActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/repo/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Navbar() {
  const pathname = usePathname();
  const { openConnect } = useConnect();
  const provider = useSyncExternalStore(subscribeLlm, getLlmSnapshot, getLlmServerSnapshot);
  const connectLabel = provider ? `${LLM_PROVIDER_LABEL[provider]} 연결됨` : "AI 연결";

  return (
    <header
      className="sticky top-0 z-30 border-b border-line bg-surface"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="inline-flex min-h-11 shrink-0 items-center text-[17px] font-semibold tracking-tight text-ink">
          openbuild.kr
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="주요 페이지">
          {NAV.map((item) => {
            const active = navActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link inline-flex min-h-11 items-center rounded-lg px-3 text-sm ${
                  active ? "bg-elevated text-ink" : "text-muted"
                }`}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <button
          type="button"
          className="ghost-btn inline-flex min-h-11 items-center rounded-lg border border-line bg-elevated px-3 text-sm text-ink"
          onClick={openConnect}
        >
          {connectLabel}
        </button>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-3 tab-scroll md:hidden" aria-label="주요 페이지">
        {NAV.map((item) => {
          const active = navActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm ${
                active ? "bg-elevated text-ink" : "border border-line text-muted"
              }`}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

function Footer() {
  const [wiped, setWiped] = useState(false);
  return (
    <footer
      className="mx-auto max-w-6xl px-4 pb-10 pt-8 text-xs leading-5 text-muted"
      style={{ paddingBottom: "calc(2.5rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <p>
        키는 기본으로 이 탭에만 남고, 탭을 닫으면 지워집니다. &quot;이 브라우저에 기억&quot;을 켠 경우에만 브라우저에
        남습니다. GitHub 검색과 README 조회는 서버에서 하고, 없거나 한도에 걸리면 기본 목록을 씁니다.
      </p>
      <button
        type="button"
        data-testid="wipe-user-data"
        className="ghost-btn mt-3 inline-flex min-h-11 items-center rounded-lg border border-line bg-card px-4 text-sm text-ink"
        onClick={() => {
          clearAllUserState();
          setWiped(true);
        }}
      >
        내 키·기록 전부 지우기
      </button>
      {wiped ? (
        <p className="mt-2" role="status">
          이 브라우저의 키와 기록을 모두 지웠습니다.
        </p>
      ) : null}
    </footer>
  );
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const { open, closeConnect } = useConnect();
  const provider = useSyncExternalStore(subscribeLlm, getLlmSnapshot, getLlmServerSnapshot);
  return (
    <div className="min-h-full bg-canvas text-ink">
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:px-3 focus:py-2"
        href="#main"
      >
        본문으로
      </a>
      <Suspense fallback={<div className="h-[57px] border-b border-line bg-surface" />}>
        <Navbar />
      </Suspense>
      <div id="main">{children}</div>
      <Footer />
      <ConnectModal open={open} savedProvider={provider} onClose={closeConnect} />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ConnectProvider>
      <ShellFrame>{children}</ShellFrame>
    </ConnectProvider>
  );
}
