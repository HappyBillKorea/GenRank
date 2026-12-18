export const PROSPECT_STATUS: Record<string, string> = {
  candidate: "후보",
  permitted: "허락받음",
  delivered: "시안 전달함",
  viewed: "열람함",
  consulting: "상담 중",
  contracted: "계약",
  rejected: "거절",
  delete_requested: "삭제 요청",
};
export const LEAD_STATUS: Record<string, string> = {
  received: "접수",
  consulting: "상담 중",
  contracted: "계약",
  on_hold: "보류",
  rejected: "거절",
};
export const LEAD_TYPE: Record<string, string> = {
  diagnosis_detail: "내 가게 확인 신청",
  draft: "시안 생성",
  application: "제작 신청",
};
export const BUSINESS_STATUS: Record<string, string> = {
  draft: "시안 (noindex)",
  published: "홈페이지 공개",
  deleted: "삭제 (비공개)",
};
