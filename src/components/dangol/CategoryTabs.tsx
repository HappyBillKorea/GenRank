"use client";

import { useState, type ReactNode } from "react";
import { CHIP_ROW, chipClass } from "@/components/dangol/chips";

export type CategoryTab = {
  key: string;
  /** 칩에 적는 말: "전체", "치킨" */
  label: string;
  /** 보여 줄 것이 있는지. 없으면 회색 점선 칩으로 둔다(누를 수는 있다) */
  has: boolean;
  /** 서버가 그려 둔 내용 */
  panel: ReactNode;
};

/**
 * 음식 종류 탭: 칩을 누르면 그 종류의 목록으로 바뀐다(숨은 보석 · 단골 랭킹).
 * 목록은 서버가 종류마다 미리 그려서 넘긴다. 여기서는 어느 것을 보여 줄지만 고른다.
 * name: 화면에서 이 탭 묶음을 가리키는 이름(읽어 주는 기기용 이름과 표시에 쓴다)
 */
export function CategoryTabs({ tabs, initial, name, label }: { tabs: CategoryTab[]; initial?: string | null; name: string; label: string }) {
  const first = tabs.find((t) => t.key === initial) ?? tabs[0];
  const [picked, setPicked] = useState(first?.key ?? "");
  // 조회 뒤에 화면이 새로 그려지며 처음 보여 줄 탭이 바뀌어도, 방문자가 고른 탭은 그대로 둔다
  const cur = tabs.find((t) => t.key === picked) ?? first;
  if (!cur) return null;

  return (
    <div data-tabs={name} data-tab-current={cur.key}>
      <div role="tablist" aria-label={label} className={CHIP_ROW}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`${name}-tab-${t.key}`}
            aria-selected={t.key === cur.key}
            aria-controls={`${name}-panel`}
            className={chipClass(t.key === cur.key, t.has)}
            onClick={() => setPicked(t.key)}
            data-tab={t.key}
            data-tab-has={t.has ? "1" : "0"}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${name}-panel`} aria-labelledby={`${name}-tab-${cur.key}`} className="mt-3" data-tab-panel={cur.key}>
        {cur.panel}
      </div>
    </div>
  );
}
