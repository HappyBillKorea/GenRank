import { Clock, MapPin, Phone } from "lucide-react";
import type { ServiceItem } from "@/lib/draft-schema";
import { CoverArt } from "./CoverArt";

export type BusinessData = {
  name: string;
  tagline: string | null;
  intro: string | null;
  address: string | null;
  hours: string | null;
  phone: string | null;
  services: unknown;
  photos: unknown;
};

export const telHref = (phone: string) => "tel:" + phone.replace(/[^\d+]/g, "");
export const hasDialablePhone = (phone: string | null | undefined): phone is string => !!phone && phone.replace(/\D/g, "").length >= 7;
const mapHref = (address: string) => `https://map.naver.com/p/search/${encodeURIComponent(address)}`;

/**
 * 가게 홈페이지 본문: 히어로 / 소개 / 메뉴·서비스 / 영업시간·위치.
 * 입력·추출된 값만 쓰고, 없는 정보는 섹션째 생략한다. categoryHint 는 사진이 없을 때 커버 아이콘을 고르는 데만 쓴다.
 */
export function BusinessSections({ b, categoryHint }: { b: BusinessData; categoryHint?: string | null }) {
  const photos = Array.isArray(b.photos) ? (b.photos as string[]) : [];
  const services = (Array.isArray(b.services) ? (b.services as ServiceItem[]) : []).filter((s) => s?.name);
  const hasPhone = hasDialablePhone(b.phone);

  return (
    <>
      <header className="relative mx-auto w-full max-w-2xl">
        <div className="relative h-[300px] overflow-hidden sm:mt-4 sm:h-[380px] sm:rounded-[28px]">
          {photos[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photos[0]} alt={`${b.name} 대표 사진`} className="h-full w-full object-cover" />
          ) : (
            <CoverArt hint={`${categoryHint ?? ""} ${b.name}`} className="h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" aria-hidden />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-7">
            <h1 className="text-[32px] font-extrabold leading-tight tracking-tight sm:text-[40px]">{b.name}</h1>
            {b.tagline && <p className="mt-1.5 text-[17px] font-medium leading-snug text-white/90">{b.tagline}</p>}
          </div>
        </div>
        {(hasPhone || b.address) && (
          <div className="flex gap-2 px-5 pt-4 sm:px-0">
            {hasPhone && (
              <a href={telHref(b.phone!)} className="btn btn-ghost min-h-12 flex-1 text-base">
                <Phone size={18} className="text-brand" aria-hidden />
                전화하기
              </a>
            )}
            {b.address && (
              <a href={mapHref(b.address)} target="_blank" rel="noopener noreferrer" className="btn btn-ghost min-h-12 flex-1 text-base">
                <MapPin size={18} className="text-brand" aria-hidden />
                지도 보기
              </a>
            )}
          </div>
        )}
      </header>

      <div className="mx-auto w-full max-w-2xl space-y-10 px-5 py-9">
        {b.intro && (
          <section aria-labelledby="sec-intro">
            <h2 id="sec-intro" className="text-[22px] font-extrabold text-ink">
              소개
            </h2>
            <p className="mt-3 whitespace-pre-line text-[17px] leading-[1.75] text-ink/85">{b.intro}</p>
          </section>
        )}

        {photos.length > 1 && (
          <section aria-label="가게 사진" className="-mx-5 flex snap-x gap-2.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
            {photos.slice(1).map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p} src={p} alt={`${b.name} 사진 ${i + 2}`} loading="lazy" className="aspect-[4/3] w-[78%] shrink-0 snap-center rounded-[20px] object-cover sm:w-full" />
            ))}
          </section>
        )}

        {services.length > 0 && (
          <section aria-labelledby="sec-services">
            <h2 id="sec-services" className="text-[22px] font-extrabold text-ink">
              메뉴 · 서비스
            </h2>
            <ul className="card mt-3 divide-y divide-line !py-1.5">
              {services.map((s, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[17px] font-bold text-ink">{s.name}</p>
                    {s.description && <p className="mt-0.5 text-[15px] text-sub">{s.description}</p>}
                  </div>
                  {s.price && <p className="shrink-0 text-[17px] font-extrabold text-brand">{s.price}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {(b.hours || b.address || hasPhone) && (
          <section aria-labelledby="sec-info">
            <h2 id="sec-info" className="text-[22px] font-extrabold text-ink">
              영업시간 · 위치
            </h2>
            <dl className="card mt-3 space-y-4">
              {b.hours && (
                <div className="flex gap-3">
                  <Clock size={20} className="mt-1 shrink-0 text-brand" aria-hidden />
                  <div>
                    <dt className="text-sm font-bold text-sub">영업시간</dt>
                    <dd className="whitespace-pre-line text-[17px] text-ink">{b.hours}</dd>
                  </div>
                </div>
              )}
              {b.address && (
                <div className="flex gap-3">
                  <MapPin size={20} className="mt-1 shrink-0 text-brand" aria-hidden />
                  <div>
                    <dt className="text-sm font-bold text-sub">주소</dt>
                    <dd className="text-[17px] text-ink">{b.address}</dd>
                  </div>
                </div>
              )}
              {hasPhone && (
                <div className="flex gap-3">
                  <Phone size={20} className="mt-1 shrink-0 text-brand" aria-hidden />
                  <div>
                    <dt className="text-sm font-bold text-sub">전화</dt>
                    <dd>
                      <a href={telHref(b.phone!)} className="link text-[17px]">
                        {b.phone}
                      </a>
                    </dd>
                  </div>
                </div>
              )}
            </dl>
          </section>
        )}
      </div>
    </>
  );
}
