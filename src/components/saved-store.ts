// 저장한 검증 목록(이 브라우저에만). 서버에는 검증 내용만 있고, 누가 저장했는지는 남기지 않는다.
export type SavedCheck = { id: string; owner: string; title: string; at: string };
const KEY = "saved-checks";

export function readSaved(): SavedCheck[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string") : [];
  } catch {
    return [];
  }
}
export function rememberCheck(c: SavedCheck) {
  try {
    const list = [c, ...readSaved().filter((x) => x.id !== c.id)].slice(0, 30);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* 저장 실패는 무시 */
  }
}
export function forgetCheck(id: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(readSaved().filter((x) => x.id !== id)));
  } catch {
    /* 무시 */
  }
}
export function ownerOf(id: string): string | null {
  return readSaved().find((x) => x.id === id)?.owner ?? null;
}
