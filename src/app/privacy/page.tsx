import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "저장하는 정보",
  description: "구매 후회 방지 시뮬레이터가 저장하는 정보와 저장하지 않는 정보를 알려 드려요.",
};

export default function PrivacyPage() {
  return (
    <main className="wrap grid grid-cols-1 gap-5 py-8 sm:py-12 text-[16px] leading-relaxed">
      <h1 className="text-[30px] font-extrabold tracking-[-0.03em]">저장하는 정보</h1>
      <ul className="grid list-disc gap-2 pl-5">
        <li>회원 가입이 없어요. 이름·연락처를 받지 않아요.</li>
        <li>‘저장하고 투표 링크 만들기’를 누르면 그때의 조건(제품군, 목적 질문, 예산, 쓰는 사람, 링크에서 읽거나 직접 넣은 가격, 제품 이름, 후보 이름)과 위험도 점수를 서버에 저장해요. 링크를 가진 사람은 누구나 볼 수 있어요.</li>
        <li>붙여 넣은 제품 링크는 제품 정보를 읽을 때 우리 서버가 한 번 열어 보고, 링크와 페이지 내용은 저장하지 않아요. 읽은 제품 이름·브랜드·가격은 결과 화면 주소에 들어가요. PC 북마크 버튼은 누른 상품 페이지의 주소·제목·상품 정보·가격만 보내고, 로그인 정보는 읽지 않아요.</li>
        <li>투표하면 고른 답과 한 줄 의견을 저장해요. 같은 브라우저에서 한 번만 세려고 무작위 표식을 쿠키에 두고, 서버에는 그 표식을 되돌릴 수 없게 바꾼 값만 남겨요.</li>
        <li>저장한 검증 목록과 체크리스트 진행은 이 브라우저(로컬 저장소)에만 남아요.</li>
        <li>접속 주소는 저장하지 않아요. 짧은 시간 요청 횟수를 셀 때 서버 메모리에서만 되돌릴 수 없는 값으로 바꿔 쓰고, 서버가 다시 시작되면 사라져요.</li>
      </ul>
    </main>
  );
}
