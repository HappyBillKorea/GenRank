// 브라우저 저장소. 저장이 막힌 브라우저(시크릿 모드 등)에서도 게임이 멈추지 않게 한다.
export const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
export const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
};
export const erase = (k: string) => {
  try {
    localStorage.removeItem(k);
  } catch {
    /* 저장이 막힌 브라우저 */
  }
};
