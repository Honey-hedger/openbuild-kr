"use client";

import Link from "next/link";
import { KeyRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import { ConnectModal } from "@/components/connect-modal";
import { ConnectProvider, useConnect } from "@/components/connect-context";
import { clearAllUserState, getLlmServerSnapshot, getLlmSnapshot, subscribeLlm } from "@/lib/storage";
import { LLM_PROVIDER_LABEL } from "@/lib/types";

const NAV = [
  { href: "/store", label: "스토어" },
  { href: "/error-119", label: "에러 119" },
] as const;

function navActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Navbar() {
  const pathname = usePathname();
  const { openConnect } = useConnect();
  const provider = useSyncExternalStore(subscribeLlm, getLlmSnapshot, getLlmServerSnapshot);

  const home = pathname === "/";

  return (
    <header
      className={`sticky top-0 z-30 bg-canvas ${home ? "border-b border-transparent" : "border-b border-line-soft"}`}
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="safe-x mx-auto flex max-w-6xl items-center gap-0.5 py-1.5 sm:gap-1">
        <Link
          href="/"
          className="mr-auto inline-flex min-h-11 shrink-0 items-center text-[15px] font-semibold tracking-tight text-body"
        >
          openbuild.kr
        </Link>
        <nav className="flex items-center" aria-label="보조 메뉴">
          {NAV.map((item) => {
            const active = navActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-[13px] sm:px-3 ${
                  active ? "text-ink" : "text-ash"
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
          data-testid="open-connect"
          className="nav-link inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-ash sm:px-3"
          onClick={openConnect}
          aria-label={provider ? `${LLM_PROVIDER_LABEL[provider]} 연결됨, 연결 설정 열기` : "내 AI 연결 (선택)"}
        >
          {provider ? (
            <span className="h-1.5 w-1.5 rounded-full bg-[#59d499]" aria-hidden="true" />
          ) : (
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {provider ? (
            <>
              <span className="sm:hidden">연결됨</span>
              <span className="hidden sm:inline">{LLM_PROVIDER_LABEL[provider]} 연결됨</span>
            </>
          ) : (
            "AI 연결"
          )}
        </button>
      </div>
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
        AI 키는 기본으로 이 탭을 닫으면 지워지고, &quot;이 브라우저에 기억&quot;을 켠 경우에만 남습니다. 서버에는
        저장하지 않습니다. 키가 없거나 검색 한도에 걸리면 기본 목록으로 찾아 드려요.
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
      <Suspense fallback={<div className="h-[57px] bg-canvas" />}>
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
