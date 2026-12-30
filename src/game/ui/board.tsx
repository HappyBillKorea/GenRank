// 오늘의 경기 전국 순위표. 서버가 그리는 화면과 게임 안이 함께 쓴다.
import type { Board, BoardRow } from "../board";

const Line = ({ r }: { r: BoardRow }) => (
  <li data-me={r.me || undefined} data-first={r.rank === 1 || undefined}><b className="place">{r.rank}</b><span className="grow">{r.name}{r.me && <em>나</em>}</span><span className="nums">{r.us} : {r.them}</span><strong>{r.rating.toFixed(1)}</strong></li>
);
export function BoardList({ board, top }: { board: Board; top?: number }) {
  const rows = top ? board.rows.slice(0, top) : board.rows, out = board.mine && !rows.some((r) => r.me) ? board.mine : null;
  if (!board.total) return <p className="today-empty" data-board="0">오늘 순위에 오른 감독이 아직 없어요. 끝까지 마치면 첫 기록이 돼요.</p>;
  return (
    <div className="today-board" data-board={board.total}>
      <p className="today-head"><span>감독 {board.total.toLocaleString("ko-KR")}명 참가</span><span>점수</span><span>평점</span></p>
      <ol>{rows.map((r, i) => <Line key={i} r={r} />)}{out && <Line r={out} />}</ol>
    </div>
  );
}
