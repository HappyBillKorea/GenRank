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
        <section id="dangol">
          <h2 className="font-bold text-ink">단골집 지도는 개인정보를 수집하지 않습니다</h2>
          <p>저장하는 것은 가게 이름, 음식 종류, 동 단위 지역, 조회 횟수뿐입니다. 누가 조회했는지는 저장하지 않습니다. 회원 가입도, 이름·연락처 입력도 없습니다.</p>
        </section>
        <section>
          <h2 className="font-bold text-ink">같은 가게를 여러 번 세지 않기 위한 표시</h2>
          <p>
            같은 가게를 하루 안에 다시 조회해도 횟수가 오르지 않게 하려고, 이 기기에만 임의의 값을 하나 심어 둡니다(쿠키). 서버에는 그 값을 가게와 함께 복원할 수 없는 형태로 바꾼
            표시만 24시간 동안 두었다가 지웁니다. 이 표시로는 기기도, 사람도 알아볼 수 없습니다. 접속 주소별 이용 횟수는 저장하지 않고 서버가 켜져 있는 동안에만 셉니다.
          </p>
        </section>
        <section>
          <h2 className="font-bold text-ink">마지막으로 고른 동네</h2>
          <p>다음에 동네를 다시 고르지 않도록, 마지막으로 고른 동네(시·도, 시·군·구, 동)를 이 기기에만 기억해 둡니다. 서버로 보내거나 저장하지 않으며, 브라우저의 사이트 자료를 지우면 함께 사라집니다.</p>
        </section>
        <section>
          <h2 className="font-bold text-ink">올릴 수 없는 이름</h2>
          <p>가게 이름은 다른 사람에게도 보입니다. 그래서 연락처·주소·링크가 들어간 이름, 욕설이나 광고 문구가 들어간 이름은 받지 않으며, 올라온 뒤에도 운영자가 숨길 수 있습니다. 단골집 지도는 음식점만 다루므로, 음식점이 아닌 가게(미용실·학원·병원 등)도 받지 않습니다.</p>
        </section>
        <section>
          <h2 className="font-bold text-ink">예전 ‘가게 사장님용 확인’을 이용하신 분께</h2>
          <p>
            가게 사장님용 확인과 홈페이지 시안 신청은 종료했습니다. 그때 남기신 이름·연락처와 가게 정보는 처음 안내한 대로 상담 종료 후 1년 또는 삭제를 요청하실 때까지만 보관하고,
            그 뒤에는 지체 없이 파기합니다. 삭제는 언제든 요청하실 수 있습니다.
            {SITE.contact ? ` 문의: ${SITE.contact}` : ""}
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
