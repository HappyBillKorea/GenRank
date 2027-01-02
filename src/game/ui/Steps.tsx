/** 결과가 나온 뒤에 이어지는 일. 단계마다 결과와 같은 화면에 버튼이 하나씩 있다. */
export function Steps({ now }: { now?: number }) {
  const list: [string, string][] = [
    ["결과와 진 이유 확인", "점수 아래에 어느 GenRank 변수에서 밀렸는지 한 줄로 나와요."],
    ["직접 지휘해 뒤집기", "진 팀의 감독이 되어 1분 경기를 시작해요. 리그에서는 바로 위 팀에 도전하거나 재도전해요."],
    ["상대 바꿔 다시 붙이기", "같은 팀으로 다른 브랜드와 붙어요."],
    ["리그 시작하기", "그 팀을 맡아 8팀 리그를 시작하거나 하던 리그를 이어 해요."],
    ["결과 링크와 카드 보내기", "친구가 링크를 열면 같은 조건으로 도전해요."],
  ];
  return <ol className="steps" data-steps>{list.map(([h, t], i) => <li key={h} aria-current={now === i + 1 ? "step" : undefined}><b>{h}</b><span>{t}</span></li>)}</ol>;
}
