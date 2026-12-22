import type { Scene } from "@/lib/sim/scenes";

/** 후회 장면 카드: 장면 · 근거(데이터) · 피하는 법 */
export function Scenes({ scenes, brand }: { scenes: Scene[]; brand: string }) {
  return (
    <ol className="grid gap-3">
      {scenes.map((s, i) => (
        <li key={s.key} className="panel grid gap-3 p-5" data-scene={s.key}>
          <p className="eyebrow">후회 장면 {i + 1}</p>
          <h4 className="text-[18px] font-extrabold leading-snug tracking-[-0.01em]">{s.title}</h4>
          <p className="leading-relaxed">{s.body}</p>
          <dl className="grid gap-2 border-t border-line pt-3 text-[14px]">
            <div>
              <dt className="font-bold">데이터 근거</dt>
              <dd className="text-sub">{s.basis}</dd>
            </div>
            <div>
              <dt className="font-bold">피하는 법</dt>
              <dd className="text-sub">{s.avoid}</dd>
            </div>
          </dl>
        </li>
      ))}
      <li className="sr-only">{brand} 후회 장면 끝</li>
    </ol>
  );
}
