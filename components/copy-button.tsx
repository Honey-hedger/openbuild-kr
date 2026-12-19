"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "@/lib/clipboard";

export function CopyButton({
  text,
  label = "복사",
  copiedLabel = "복사됨",
  primary = false,
  disabled = false,
  onCopied,
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  primary?: boolean;
  disabled?: boolean;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <button
      type="button"
      className={
        primary
          ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-cta px-4 text-sm font-medium text-cta-ink disabled:opacity-40"
          : "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-line bg-elevated px-4 text-sm text-ink disabled:opacity-40"
      }
      disabled={disabled || text.trim().length === 0}
      onClick={() => {
        void copyText(text).then((ok) => {
          setCopied(ok);
          if (ok) onCopied?.();
        });
      }}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      {copied ? copiedLabel : label}
    </button>
  );
}
