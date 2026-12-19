"use client";

import { Bookmark } from "lucide-react";
import { useSyncExternalStore } from "react";
import { trackRepoEvent } from "@/lib/stats-client";
import { getBookmarksServerSnapshot, getBookmarksSnapshot, subscribeBookmarks, toggleBookmark } from "@/lib/storage";

export function useBookmarks(): readonly string[] {
  return useSyncExternalStore(subscribeBookmarks, getBookmarksSnapshot, getBookmarksServerSnapshot);
}

/** Small 44px icon button. Saved repos live only in this browser. */
export function BookmarkButton({
  fullName,
  label,
  className = "",
  bordered = false,
}: {
  fullName: string;
  label: string;
  className?: string;
  bordered?: boolean;
}) {
  const saved = useBookmarks().includes(fullName);
  return (
    <button
      type="button"
      data-testid="bookmark-button"
      aria-pressed={saved}
      aria-label={saved ? `${label} 저장 해제` : `${label} 저장`}
      title={saved ? "저장함에서 빼기" : "저장함에 담기"}
      className={`bookmark-btn inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
        bordered ? "border border-line" : ""
      } ${saved ? "bg-select-bg text-select" : "text-ash"} ${className}`}
      onClick={() => {
        if (toggleBookmark(fullName)) trackRepoEvent(fullName, "bookmark");
      }}
    >
      <Bookmark className="h-[18px] w-[18px]" fill={saved ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}
