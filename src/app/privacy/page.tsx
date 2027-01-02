import type { Metadata } from "next";
import Link from "next/link";
import { CONSENT, LOGIN_LOCK_MINUTES, POLICY_DATE, PRIVACY_CONTACT, RETENTION_DAYS, SESSION_DAYS } from "@/config/account";
import { CHALLENGE_DAYS } from "@/game/challenge";
import { ENTRY_DAYS, NO_NAME } from "@/game/board";
import { GAME_NAME } from "@/game/config";

export const metadata: Metadata = { title: `개인정보처리방침 — ${GAME_NAME}`, alternates: { canonical: "/privacy" } };

export default function Privacy() {
  const [y, m, d] = POLICY_DATE.split("-").map(Number);
  return (
    <main className="policy">
      <Link href="/" className="linkbtn">{GAME_NAME}으로</Link>
      <h1 className="title-s">개인정보처리방침</h1>
      <p className="muted">시행일 {y}년 {m}월 {d}일</p>
      <h2>수집하는 정보와 목적</h2>
      <ul>
        <li>수집 항목: {CONSENT.items}</li>
        <li>목적: {CONSENT.purpose}</li>
        <li>비밀번호는 되돌릴 수 없는 암호값으로만 저장해요. 원문은 저장하지 않아요.</li>
        <li>게임 기록은 누적 전적, 경기 히스토리, 해금 팀, 내 팀 구성, 코인, 리그 등급과 순위예요.</li>
        <li>계정 없이 게스트로 플레이하면 기록은 그 기기의 브라우저에만 남아요. 오늘의 경기를 마쳤을 때만 순위에 쓸 기록을 서버로 보내요.</li>
        <li>오늘의 경기 순위 기록: 경기에서 한 지시(교체, 포메이션, 승부처 선택), 서버가 다시 계산한 점수와 평점, 기기를 구분하는 무작위 값의 해시, 직접 정했을 때만 닉네임</li>
        <li>경기 결과 주소: 친구에게 보낼 수 있게 두 팀의 선수 구성, 난수, 점수, 평점을 서버에 둬요. 누구의 경기인지는 받지도 저장하지도 않아요. {CHALLENGE_DAYS}일 뒤에 지워요.</li>
      </ul>
      <h2>보관 기간</h2>
      <p data-retention>회원 탈퇴 때까지 보관하고, 탈퇴하면 바로 지워요. {RETENTION_DAYS}일 동안 접속하지 않은 계정은 기록과 함께 자동으로 지워요. 오늘의 경기 순위 기록은 {ENTRY_DAYS}일 뒤에 지워요.</p>
      <h2>다른 사람에게 보이는 정보</h2>
      <p>전체 감독 순위에는 닉네임과 전적만 보여요. 오늘의 경기 순위에는 닉네임(정하지 않으면 {NO_NAME})과 점수, 평점만 보여요. 이메일은 누구에게도 보여 주지 않아요.</p>
      <h2>제3자 제공과 처리 위탁</h2>
      <p>개인정보를 다른 곳에 제공하거나 광고에 쓰지 않아요. 서버와 데이터베이스는 클라우드 서비스 Railway(미국 회사)에서 운영해요.</p>
      <h2>쿠키</h2>
      <p>쿠키는 두 가지예요. 로그인을 유지하는 쿠키는 {SESSION_DAYS}일이 지나거나 로그아웃하면 끝나요. 오늘의 경기를 순위에 올리면 같은 기기에서 하루 한 번만 올리게 하는 무작위 값 쿠키가 생기고, 광고나 추적에는 쓰지 않아요. 비밀번호를 연속으로 틀린 횟수는 {LOGIN_LOCK_MINUTES}분 동안 막는 데 쓰고 하루 안팎으로 지워요.</p>
      <h2>내 정보를 지우는 방법</h2>
      <p>기록 화면의 회원 탈퇴에서 계정과 서버 기록을 바로 지울 수 있어요. 이메일 인증이 없어 비밀번호를 잊으면 본인인지 확인할 수 없고, 이때는 보관 기간이 지나면 지워져요.</p>
      <h2>14세 미만</h2>
      <p>만 14세 미만은 계정을 만들 수 없어요. 게스트로는 플레이할 수 있어요.</p>
      {PRIVACY_CONTACT && <><h2>문의</h2><p>{PRIVACY_CONTACT}</p></>}
    </main>
  );
}
