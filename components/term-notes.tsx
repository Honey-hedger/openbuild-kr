import { ChevronDown } from "lucide-react";
import { termsIn } from "@/lib/terms";

/** Collapsed glossary for the words in `texts`. Renders nothing when there is nothing to explain. */
export function TermNotes({ texts }: { texts: readonly string[] }) {
  const terms = termsIn(texts);
  if (terms.length === 0) return null;
  return (
    <details className="group mt-3 rounded-lg border border-line" data-testid="term-notes">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between px-4 text-sm text-body">
        처음 보는 말 풀이
        <ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <dl className="space-y-3 border-t border-line px-4 py-3 text-sm leading-6">
        {terms.map((term) => (
          <div key={term.word}>
            <dt className="font-medium text-ink">{term.word}</dt>
            <dd className="text-muted">{term.meaningKo}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
