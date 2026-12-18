import { recommend } from "@/lib/recommend";
import { parseRecommendInput } from "@/lib/types";

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > 20_000) {
    return Response.json({ error: "요청이 너무 큽니다." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "JSON 본문이 필요합니다." }, { status: 400 });
  }

  const input = parseRecommendInput(body);
  if (!input) {
    return Response.json({ error: "질문과 조건을 확인해 주세요." }, { status: 400 });
  }

  try {
    const result = await recommend(input, request.headers);
    return Response.json(result);
  } catch (error) {
    console.error("recommend failed", error instanceof Error ? error.name : "error");
    return Response.json({ error: "추천을 만들지 못했습니다." }, { status: 500 });
  }
}
