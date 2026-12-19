import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-[28px] font-semibold tracking-tight">페이지를 찾을 수 없어요</h1>
      <p className="mt-3 text-sm leading-7 text-body">주소가 잘못됐거나, 저장소 이름이 허용 형식이 아닙니다.</p>
      <Link
        href="/"
        className="cta-btn mt-6 inline-flex min-h-11 items-center rounded-lg bg-cta px-4 text-sm font-medium text-cta-ink"
      >
        스토어로 돌아가기
      </Link>
    </main>
  );
}
