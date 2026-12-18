"use client";

import { startTransition, type FormEvent } from "react";

/**
 * 폼 제출을 직접 서버 액션으로 넘긴다.
 * React 는 form action 이 끝나면 입력값을 초기화하는데, 서버가 오류(동의 누락, 형식 오류 등)를 돌려줬을 때
 * 사장님이 적은 내용이 지워지면 안 되기 때문이다. JS 가 꺼져 있으면 form 의 action 이 그대로 동작한다.
 */
export function keepValues(dispatch: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
}
