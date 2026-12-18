import { EXAMPLES } from "@/lib/examples";

export function LandingStep({
  query,
  onQuery,
  onNext,
}: {
  query: string;
  onQuery: (value: string) => void;
  onNext: () => void;
}) {
  const ready = query.trim().length >= 2;

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onNext();
      }}
    >
      <div className="space-y-3">
        <p className="text-sm font-medium text-accent">로그인 없이</p>
        <h1 className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">
          어떤 걸 만들고 싶으신가요?
        </h1>
        <p className="max-w-2xl text-base leading-7 text-muted">
          한국어로 한 줄만 적으면, 조건 세 가지를 고른 뒤 쓸 만한 오픈소스와 작은 새 프로젝트, 그리고 쓰는 AI
          도구에 붙여 넣을 프롬프트까지 이어집니다.
        </p>
      </div>
      <label className="block" htmlFor="goal">
        <span className="sr-only">만들고 싶은 것</span>
        <input
          id="goal"
          data-testid="goal-input"
          className="w-full rounded-3xl border border-line bg-card px-5 py-4 text-base text-ink outline-none focus:border-ink"
          value={query}
          maxLength={400}
          placeholder="예: 영수증 PDF를 엑셀로 정리하고 싶어요"
          enterKeyHint="next"
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {EXAMPLES.map((example) => {
          const selected = query === example.query;
          return (
            <button
              key={example.label}
              type="button"
              className={`min-h-11 rounded-full border px-4 text-sm ${
                selected ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-ink/40"
              }`}
              aria-pressed={selected}
              onClick={() => onQuery(example.query)}
            >
              {example.label}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          data-testid="next-input"
          className="h-12 rounded-full bg-ink px-6 text-sm text-paper disabled:opacity-40"
          disabled={!ready}
        >
          조건 고르기
        </button>
        <p className="text-sm text-muted">예시 칩을 눌러도 됩니다.</p>
      </div>
    </form>
  );
}
