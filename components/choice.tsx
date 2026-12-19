import { Check } from "lucide-react";

/**
 * One look for every selectable control (option cards, chips, tabs, radio labels).
 *
 * Selected: blue tinted background, 2px blue border, outer ring, bold ink text and a check mark.
 * Not selected: calm surface, 2px quiet border, regular muted text. Both states use the same
 * border width so nothing shifts when the choice changes. Every option uses the same colour, so
 * no AI tool or key provider ever looks preferred.
 */
export function choiceClass(selected: boolean): string {
  return selected
    ? "choice border-2 border-select bg-select-bg font-semibold text-ink ring-2 ring-select-ring"
    : "choice choice-idle border-2 border-line bg-surface font-normal text-muted";
}

/** Underline tab variant (전체 / 저장함): thick blue underline plus bold text when selected. */
export function tabClass(selected: boolean): string {
  return selected
    ? "choice border-b-[3px] border-select font-semibold text-ink"
    : "choice choice-idle border-b-[3px] border-transparent font-normal text-muted";
}

/** Round radio-like mark for option cards: filled with a check when selected, empty ring otherwise. */
export function ChoiceMark({ selected, className = "" }: { selected: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-choice-mark={selected ? "on" : "off"}
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
        selected ? "bg-select text-select-ink" : "border-2 border-line-strong"
      } ${className}`}
    >
      {selected ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
    </span>
  );
}

/** Small inline check shown before a chip label only while it is selected. */
export function ChipCheck({ selected }: { selected: boolean }) {
  if (!selected) return null;
  return <Check aria-hidden="true" data-choice-mark="on" className="h-4 w-4 shrink-0 text-select" strokeWidth={3} />;
}
