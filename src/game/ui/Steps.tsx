/** 결과가 나온 뒤에 이어지는 일. 단계마다 화면에 버튼이 하나씩 있다. */
export function Steps({ now }: { now?: number }) {
  const list: [string, string][] = [
    ["결과 확인", "점수와 갈린 이유를 봐요."],
    ["바로 위 팀에 도전", "“바로 도전” 버튼을 누르면 화면을 옮기지 않고 다음 경기가 시작돼요."],
    ["억울하면 뒤집기", "졌으면 “바로 재도전”, 맞대결이면 “억울하면 직접 지휘해서 뒤집기”를 눌러요."],
    ["결과 카드 공유", "“결과 카드 공유” 버튼으로 점수와 감독 평점이 담긴 그림을 보내요."],
  ];
  return <ol className="steps" data-steps>{list.map(([h, t], i) => <li key={h} aria-current={now === i + 1 ? "step" : undefined}><b>{h}</b><span>{t}</span></li>)}</ol>;
}
