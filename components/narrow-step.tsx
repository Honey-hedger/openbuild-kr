import { ChoiceGroup } from "@/components/choice-group";
import { EXPERIENCE_LABEL, OPS_LABEL, WHERE_LABEL, type Experience, type Ops, type Where } from "@/lib/types";

const whereOptions = (Object.keys(WHERE_LABEL) as Where[]).map((id) => ({ id, label: WHERE_LABEL[id] }));
const experienceOptions = (Object.keys(EXPERIENCE_LABEL) as Experience[]).map((id) => ({
  id,
  label: EXPERIENCE_LABEL[id],
}));
const opsOptions = (Object.keys(OPS_LABEL) as Ops[]).map((id) => ({ id, label: OPS_LABEL[id] }));

export function NarrowStep({
  where,
  experience,
  ops,
  loading,
  error,
  onWhere,
  onExperience,
  onOps,
  onBack,
  onNext,
}: {
  where: Where;
  experience: Experience;
  ops: Ops;
  loading: boolean;
  error: string | null;
  onWhere: (value: Where) => void;
  onExperience: (value: Experience) => void;
  onOps: (value: Ops) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <form
      className="space-y-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (!loading) onNext();
      }}
    >
      <div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">세 가지만 고르면 됩니다</h1>
        <p className="mt-2 text-sm leading-6 text-muted">추천대로 둔 채 바로 찾아도 됩니다.</p>
      </div>
      <ChoiceGroup legend="어디서 쓸 건가요?" name="where" value={where} options={whereOptions} onChange={onWhere} />
      <ChoiceGroup
        legend="코딩 경험은?"
        name="experience"
        value={experience}
        options={experienceOptions}
        onChange={onExperience}
      />
      <ChoiceGroup legend="운영 조건은?" name="ops" value={ops} options={opsOptions} onChange={onOps} />
      {error ? (
        <p className="text-sm text-accent" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" className="h-12 rounded-full border border-line px-5 text-sm" onClick={onBack}>
          이전
        </button>
        <button
          type="submit"
          data-testid="find-repos"
          className="h-12 rounded-full bg-ink px-6 text-sm text-paper disabled:opacity-50"
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? "고르는 중…" : "저장소 찾기"}
        </button>
      </div>
      {loading ? (
        <p className="text-sm text-muted" role="status">
          GitHub와 기본 목록에서 고르는 중입니다.
        </p>
      ) : null}
    </form>
  );
}
