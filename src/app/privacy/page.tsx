import type { Metadata } from "next";
import { SITE } from "@/config/site";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "개인정보 처리 안내" };

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl space-y-6 px-5 py-10 text-base leading-relaxed text-ink">
        <h1 className="text-[26px] font-extrabold text-ink">개인정보 처리 안내</h1>
        <section>
          <h2 className="font-bold text-ink">수집하는 항목</h2>
          <p>신청자 이름, 전화번호 또는 이메일, 상호와 직접 입력하신 가게 정보(주소, 영업시간, 메뉴·서비스, 사진 등)</p>
        </section>
        <section>
          <h2 className="font-bold text-ink">수집 목적</h2>
          <p>내 가게 확인 결과 안내, 홈페이지 시안 제작, 제작 상담</p>
        </section>
        <section>
          <h2 className="font-bold text-ink">보유 기간</h2>
          <p>상담 종료 후 1년 또는 삭제를 요청하실 때까지 보관하며, 이후 지체 없이 파기합니다.</p>
        </section>
        <section>
          <h2 className="font-bold text-ink">삭제 요청</h2>
          <p>
            시안 페이지와 남기신 정보의 삭제를 원하시면 언제든 요청하실 수 있습니다. 요청을 받으면 시안을 비공개 처리하고 정보를 삭제합니다.
            {SITE.contact ? ` 문의: ${SITE.contact}` : ""}
          </p>
        </section>
        <section>
          <h2 className="font-bold text-ink">부정 이용 방지</h2>
          <p>무료 확인의 과도한 반복 이용을 막기 위해 접속 주소(IP)를 복원할 수 없는 형태로 변환해 하루 이용 횟수만 확인합니다.</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
