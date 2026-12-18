import { createElement } from "react";
import {
  BookOpen, Brush, Camera, Car, Coffee, Croissant, Dumbbell, Flower2, GraduationCap, Hammer, Home, PawPrint, Pill, Scissors, Shirt, Smile,
  Sparkles, Stethoscope, Store, UtensilsCrossed, type LucideIcon,
} from "lucide-react";

// 사진이 없을 때 쓰는 업종별 기본 커버. 업종 이름에 들어 있는 낱말로 아이콘을 고른다.
const ICONS: [RegExp, LucideIcon][] = [
  [/미용|헤어|이발|바버/, Scissors],
  [/네일|속눈썹|왁싱|피부|에스테틱|뷰티/, Sparkles],
  [/카페|커피|디저트|찻집/, Coffee],
  [/베이커리|빵|제과/, Croissant],
  [/음식|식당|맛집|요리|한식|중식|일식|양식|분식|고기|치킨|피자|술집|주점/, UtensilsCrossed],
  [/학원|교습|과외|교육/, GraduationCap],
  [/치과/, Smile],
  [/병원|의원|한의원|클리닉/, Stethoscope],
  [/약국/, Pill],
  [/헬스|피트니스|필라테스|요가|체육|운동/, Dumbbell],
  [/꽃|플라워|화원/, Flower2],
  [/반려|동물|애견|펫/, PawPrint],
  [/자동차|정비|세차|카센터/, Car],
  [/인테리어|시공|수리|철물|설비/, Hammer],
  [/세탁|의류|옷|수선/, Shirt],
  [/사진|스튜디오/, Camera],
  [/서점|도서|독서/, BookOpen],
  [/부동산|공인중개/, Home],
  [/공방|미술|화실/, Brush],
];

export function coverIcon(hint: string | null | undefined): LucideIcon {
  if (!hint) return Store;
  return ICONS.find(([re]) => re.test(hint))?.[1] ?? Store;
}

/** 사진 없는 가게의 히어로 배경: 브랜드 색 위에 은은한 점 무늬와 업종 아이콘. 빈 회색 상자를 쓰지 않는다. */
export function CoverArt({ hint, className = "" }: { hint?: string | null; className?: string }) {
  // 표에서 고른 아이콘 컴포넌트를 그대로 그린다 (렌더 중에 새 컴포넌트를 만들지 않는다).
  const icon = coverIcon(hint);
  return (
    <div
      aria-hidden
      className={`relative overflow-hidden bg-brand ${className}`}
      style={{
        backgroundImage:
          "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.13) 1.5px, transparent 0), radial-gradient(120% 90% at 85% 0%, rgba(255,255,255,0.16), transparent 60%)",
        backgroundSize: "22px 22px, 100% 100%",
      }}
    >
      {createElement(icon, { className: "absolute -right-6 -top-4 h-56 w-56 text-white/10", strokeWidth: 1 })}
      <span className="absolute left-5 top-6 flex h-16 w-16 items-center justify-center rounded-[20px] bg-white/15 text-white ring-1 ring-white/25">
        {createElement(icon, { size: 32, strokeWidth: 1.8 })}
      </span>
    </div>
  );
}
