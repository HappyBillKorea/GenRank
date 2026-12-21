// 음식 종류 칩의 모양. 조회 카드·목록 탭·지도의 음식 고르기가 같은 모양을 쓴다(서버·클라이언트 공용).
// - 고른 것: 진한 바탕
// - 단골집이 찍힌 종류: 연한 초록
// - 아직 없는 종류: 회색 점선 ("아직 없음"의 표시와 같다)
export const chipClass = (on: boolean, has = true) =>
  `inline-flex min-h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-3.5 text-sm font-bold ${
    on ? "border-ink bg-ink text-white" : has ? "border-brand/30 bg-brand-soft text-brand-dark" : "border-dashed border-mute bg-white text-sub"
  }`;

/** 칩을 늘어놓는 줄: 화면 폭에 맞춰 여러 줄로 접힌다(옆으로 밀어야 보이는 칩을 두지 않는다) */
export const CHIP_ROW = "flex flex-wrap gap-1.5";
