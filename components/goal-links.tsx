"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { exploreReposHref, startGoalHref } from "@/lib/flow";
import { startHref } from "@/lib/repo-route";
import { cleanGoal } from "@/lib/scratch-plan";

/** The user's goal from `?q=`, carried from step 2 through the repo pages. */
export function useGoal(): string {
  const params = useSearchParams();
  return cleanGoal(params.get("q"));
}

function StartLinkInner({ fullName, className, children }: StartLinkProps) {
  const goal = useGoal();
  const href = startGoalHref(fullName, goal);
  if (!href) return null;
  return (
    <Link href={href} className={className} data-testid="start-guide-link">
      {children}
    </Link>
  );
}

type StartLinkProps = { fullName: string; className: string; children: React.ReactNode };

export function StartGuideLink(props: StartLinkProps) {
  const fallbackHref = startHref(props.fullName);
  return (
    <Suspense
      fallback={
        fallbackHref ? (
          <Link href={fallbackHref} className={props.className}>
            {props.children}
          </Link>
        ) : null
      }
    >
      <StartLinkInner {...props} />
    </Suspense>
  );
}

const CRUMB = "inline-flex min-h-11 items-center hover:text-ink";

function OriginCrumbInner() {
  const goal = useGoal();
  if (goal) {
    return (
      <Link href={exploreReposHref(goal)} className={CRUMB}>
        추천 오픈소스
      </Link>
    );
  }
  return (
    <Link href="/store" className={CRUMB}>
      스토어
    </Link>
  );
}

/** First breadcrumb: back to the Top 3 list when the user came from it, otherwise the store. */
export function OriginCrumb() {
  return (
    <Suspense
      fallback={
        <Link href="/store" className={CRUMB}>
          스토어
        </Link>
      }
    >
      <OriginCrumbInner />
    </Suspense>
  );
}
