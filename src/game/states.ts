// 자료가 없거나, 늦거나, 오류가 났을 때의 안내. 실제 화면과 ?state= 로 여는 화면과 첫 화면의 설명이 모두 이 글을 쓴다.
export type DataState = "empty" | "loading" | "error";
export const STATES: Record<DataState, { when: string; title: string; text: string }> = {
  empty: { when: "이번 주 자료가 비어 있을 때", title: "아직 보여 줄 자료가 없어요", text: "GenRank.com의 이번 주 측정이 끝나면 저절로 채워져요. 가짜 숫자로 채우지 않아요." },
  loading: { when: "응답이 5초 넘게 늦을 때", title: "자료를 불러오는 중이에요", text: "응답이 평소보다 늦어지고 있어요. 10초 뒤에 저절로 다시 불러와요." },
  error: { when: "서버나 GenRank API에 오류가 났을 때", title: "자료를 불러오지 못했어요", text: "잠시 문제가 생겼어요. 저장된 내 기록은 그대로예요. 아래 버튼을 누르면 다시 불러와요." },
};
export const isState = (v: unknown): v is DataState => typeof v === "string" && Object.hasOwn(STATES, v);
