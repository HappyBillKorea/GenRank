// 계정에서 조정하는 값과 입력 규칙. 화면과 서버가 함께 쓴다.

/** 개인정보 보관 기간(일): 이 기간 동안 접속하지 않은 계정과 서버 기록은 자동으로 지운다. 운영자가 정하는 값이다. */
export const RETENTION_DAYS = 365;
/** 개인정보처리방침에 적는 문의처. 운영자가 정하는 값이다. 비워 두면 그 항목을 보여 주지 않는다. */
export const PRIVACY_CONTACT = "";
/** 개인정보처리방침을 시행한 날 */
export const POLICY_DATE = "2026-12-30";
/** 전체 감독 순위에 오르는 최소 경기 수 */
export const RANK_MIN_GAMES = 5;
/** 전체 감독 순위에 보여 주는 감독 수(내 순위는 밖이어도 따로 보여 준다) */
export const RANK_SHOWN = 50;
/** 같은 이메일로 이만큼 연속 실패하면 잠시 막는다 */
export const LOGIN_MAX_FAILS = 5;
export const LOGIN_LOCK_MINUTES = 5;
/** 로그인이 유지되는 날 수 */
export const SESSION_DAYS = 30;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 12;

/** 수집·이용 동의에 적는 내용. 가입 화면과 처리방침이 함께 쓴다. */
export const CONSENT = {
  items: "이메일, 닉네임, 게임 기록",
  purpose: "계정 생성, 기록 동기화, 순위 표시",
  period: `회원 탈퇴 때까지. ${RETENTION_DAYS}일 동안 접속하지 않으면 자동으로 삭제`,
  refuse: "동의하지 않아도 게스트로 모든 경기를 할 수 있어요. 계정만 만들 수 없어요.",
};

export type SignupField = "nickname" | "email" | "password" | "confirm" | "agree";
export type SignupForm = { nickname: string; email: string; password: string; confirm: string; agree: boolean };
export type FieldErrors = Partial<Record<SignupField, string>>;

export const tidyNickname = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
/** 중복을 가릴 때 쓰는 값: 대소문자와 띄어쓰기를 무시한다 */
export const nicknameKey = (s: string) => s.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
export const tidyEmail = (s: string) => s.trim().toLowerCase();
const size = (s: string) => Array.from(s).length;

/** 닉네임이 규칙에 맞지 않으면 그 이유 */
export function nicknameError(nick: string): string | null {
  if (size(nick) < NICKNAME_MIN || size(nick) > NICKNAME_MAX) return `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}자로 적어 주세요.`;
  return /^[\p{L}\p{N} _.-]+$/u.test(nick) ? null : "닉네임에는 글자, 숫자, 띄어쓰기와 _ . - 만 쓸 수 있어요.";
}

export function checkSignup(f: SignupForm): FieldErrors {
  const e: FieldErrors = {}, nick = nicknameError(tidyNickname(f.nickname)), email = tidyEmail(f.email);
  if (nick) e.nickname = nick;
  if (email.length > 254 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(email)) e.email = "이메일 주소를 확인해 주세요.";
  if (size(f.password) < PASSWORD_MIN) e.password = `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`;
  else if (size(f.password) > PASSWORD_MAX) e.password = `비밀번호는 ${PASSWORD_MAX}자까지 쓸 수 있어요.`;
  if (f.confirm !== f.password) e.confirm = "비밀번호가 서로 달라요.";
  if (!f.agree) e.agree = "개인정보 수집·이용에 동의해야 가입할 수 있어요.";
  return e;
}
