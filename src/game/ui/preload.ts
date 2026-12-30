// 그림을 미리 받아 풀어 둔다. 푼 그림을 붙잡고 있어야 화면에 넣는 순간 바로 보인다.
const kept = new Map<string, { img: HTMLImageElement; done: Promise<boolean> }>();

/** 모두 보여 줄 준비가 되면 true, 하나라도 받지 못하면 false */
export function preload(srcs: string[]): Promise<boolean> {
  return Promise.all([...new Set(srcs)].map((src) => {
    const old = kept.get(src);
    if (old) return old.done;
    const img = new Image();
    img.src = src;
    const done = img.decode().then(() => true, () => { kept.delete(src); return false; });
    kept.set(src, { img, done });
    return done;
  })).then((r) => r.every(Boolean));
}
