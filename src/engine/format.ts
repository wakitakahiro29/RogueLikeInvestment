const MINUS = '−';
/** 1234.5 → 1,235 */
export const num = (n: number) => {
  const r = Math.round(n);
  return (r < 0 ? MINUS : '') + Math.abs(r).toLocaleString('en-US');
};
/** ＋120 / −50 / 0 */
export const signed = (n: number) => {
  const r = Math.round(n);
  return r > 0 ? `＋${r.toLocaleString('en-US')}` : num(r);
};
/** 0.075 → ＋7.5% */
export const pct = (x: number) => {
  const r = Math.round(x * 1000) / 10;
  return (r > 0 ? '＋' : r < 0 ? MINUS : '') + Math.abs(r) + '%';
};
/** 桁が大きいときの短い表記 */
export const short = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e8) return (n < 0 ? MINUS : '') + (a / 1e8).toFixed(1) + '億';
  if (a >= 1e6) return (n < 0 ? MINUS : '') + (a / 1e4).toFixed(0) + '万';
  return num(n);
};

/** 文の中の {300} は 20 歳の物価の金額。今の物価に直して見せる（schema 1 章） */
export const fillMoney = (text: string, price: number) => text.replace(/\{(\d+)\}/g, (_, n) => num(Number(n) * price));
