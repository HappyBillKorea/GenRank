"use client";

/** 이 결과만의 주소. 열면 누구나 같은 선수, 같은 상대, 같은 난수로 도전한다. */
export function LinkLine({ path }: { path: string | null }) {
  if (!path) return null;
  return <p className="linkline" data-link={path}><b>이 결과의 주소</b> <a href={path}>{`${window.location.host}${path}`}</a><span>이 링크를 보내면 친구가 같은 조건으로 도전해요. 90일 동안 열려요.</span></p>;
}
