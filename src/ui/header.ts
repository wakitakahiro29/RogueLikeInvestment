// どの画面にも同じ形で置く、濃い緑の見出し：左に年齢、右上に「時代・資産・スキル」、その下に 総資産・ストレス・幸福度
import { livingCost, shortage, stressLiving } from '../engine/derive.ts';
import { num, signed } from '../engine/format.ts';
import { stressPerYear } from '../engine/ongoing.ts';
import { HAPPY, HEALTH_BREAK, STRESS_MAX } from '../engine/rules.ts';
import { stat } from '../engine/stats.ts';
import { app } from './app.ts';
import { gauge, openMoney } from './parts.ts';
import { inkWidth, type Screen } from './screen.ts';
import { C, PAD, T, W } from './theme.ts';

/** 右上に固定の 3 つのボタン。使った左端の x を返す */
export function nav(v: Screen, y = 10) {
  const w = 58, h = 44, gap = 6, x = (i: number) => W - PAD - w * (3 - i) - gap * (2 - i);
  ([['時代', 'EraInfo'], ['資産', 'Assets'], ['スキル', 'Skills']] as const).forEach(([label, key], i) =>
    v.button(x(i), y, w, h, label, () => v.scene.start(key), { size: 16, r: 12, stroke: undefined, ...(v.scene.key === key ? { fill: C.gold } : { fill: C.panel, alpha: 0.16, color: T.white }) }));
  return x(0);
}
/** 濃い緑の帯と、題・右上のボタン。sub は題の横の小さな字 */
export function band(v: Screen, h: number, title: string, sub = '', fill: number = C.head) {
  v.panel(0, 0, W, h, { fill, r: 0 });
  const right = nav(v) - 10, t = v.fit(PAD, 9, title, right - PAD, { size: 30, bold: true, color: T.white });
  if (sub) v.fit(PAD + inkWidth(t) + 10, 23, sub, right - PAD - inkWidth(t) - 10, { size: 16, bold: true, color: T.head });
}
/** 題と右上のボタンだけ（資産・スキル・時代の画面） */
export const BAR = 66;
export const titleBar = (v: Screen, title: string) => band(v, BAR, title);

export const breakAt = () => stat(app.game.c, 'health_break_threshold', HEALTH_BREAK);
const stressFill = (n: number) => (n >= breakAt() - 1 ? 0xff5d5d : n >= 4 ? C.orange : C.cash);
const happyFill = (n: number) => (n <= HAPPY.low ? 0xff5d5d : C.happy);
function cells(v: Screen, x: number, y: number, w: number, h: number, n: number, max: number, fill: number, empty: number, alpha = 1) {
  const g = v.add.graphics(), gap = 2, cell = (w - gap * (max - 1)) / max;
  for (let i = 0; i < max; i++) g.fillStyle(i < n ? fill : empty, i < n ? 1 : alpha).fillRect(x + i * (cell + gap), y, cell, h);
  v.put(g);
}
function meter(v: Screen, x: number, y: number, w: number, label: string, n: number, max: number, fill: number, f: () => void) {
  v.panel(x, y, w, 36, { r: 10, fill: 0x000000, alpha: 0.22 });
  const t = v.text(x + 10, y + 6, label, { size: 15, bold: true, color: T.white });
  v.text(x + w - 10, y + 2, String(n), { size: 21, num: true, align: 'right', color: T.white });
  const left = x + 18 + inkWidth(t);
  cells(v, left, y + 12, x + w - 42 - left, 12, n, max, fill, C.panel, 0.2);
  v.tap(x, y, w, 36, f);
}

/** Map・event・取引所 などの見出し。上から、総資産のゲージ（押すとお金の中身）、ストレス・幸福度 */
export const HEAD = 182;
/** move：取引所で選んでいる額の分、今年動く cash。shift：そのとき動く流動資産 */
export function header(v: Screen, title: string, sub = '', move = 0, shift = 0) {
  const { s } = app.game, broke = risky(move, shift);
  band(v, HEAD, title, sub, broke ? 0x8f1b24 : C.head);
  gauge(v, 60, undefined, broke);
  v.tap(PAD, 58, W - PAD * 2, 68, () => openMoney(v));
  const w = (W - PAD * 2 - 8) / 2;
  meter(v, PAD, 134, w, 'ストレス', s.stress, STRESS_MAX, stressFill(s.stress), () => openStress(v));
  meter(v, PAD + w + 8, 134, w, '幸福度', s.happy, HAPPY.max, happyFill(s.happy), () => openHappy(v));
}
/** 今年の決算で破産しかねないか。はじめての年は、まだ仕事についていないので数えない */
export const risky = (move = 0, shift = 0) => app.game.s.history.length > 0 && shortage(app.game.c, move, shift).broke > 0;

/** 幸福度の説明：今どう効いているか、何で動くか */
export function openHappy(v: Screen) {
  const n = app.game.s.happy, w = W - PAD * 2 - 8, x = PAD + 4;
  v.sheet(`幸福度 ${n}`, (top) => {
    cells(v, x, top, w, 16, n, HAPPY.max, C.happy, C.well);
    let y = v.row(top + 32, 'スコアに足す点', signed(n * HAPPY.score), T.happy, { x, w, size: 18 }) + 2;
    y = v.row(y, `${HAPPY.high} 以上なら`, '毎年ストレス −1', n >= HAPPY.high ? T.good : T.mute, { x, w, size: 18 }) + 2;
    y = v.row(y, `${HAPPY.low} 以下なら`, '毎年ストレス ＋1', n <= HAPPY.low ? T.bad : T.mute, { x, w, size: 18 }) + 14;
    return y + v.text(x, y, '上がる：人や思い出にお金を使う\n下がる：断る、我慢する、仕事を優先する', { size: 16, color: T.soft, wrap: w, line: 8 }).height;
  });
}

/** ストレスの説明：今いくら損をしているか、上がると何が起きるか、毎年どう動くか */
export function openStress(v: Screen) {
  const { c, s } = app.game, w = W - PAD * 2 - 8, x = PAD + 4;
  const limit = breakAt(), year = stressPerYear(c), sum = year.reduce((a, k) => a + k.n, 0);
  v.sheet(`ストレス ${s.stress}`, (top) => {
    cells(v, x, top, w, 16, s.stress, STRESS_MAX, stressFill(s.stress), C.well);
    let y = v.row(top + 32, '増えている生活費', `${num(stressLiving(c))}（全部で ${num(livingCost(c))}）`, s.stress ? T.bad : T.mute, { x, w, size: 17 }) + 10;
    for (const [n, text] of [[4, '浪費や仕事のミスが起きはじめる'], [limit, '体を壊す。医療費 {450}、salary 7 割'], [STRESS_MAX, '燃え尽きる。salary が下がる']] as [number, string][]) {
      const on = s.stress >= n;
      v.panel(x, y, 40, 34, { fill: on ? C.badBg : C.plainBg, r: 10 });
      v.text(x + 20, y + 3, String(n), { size: 20, num: true, align: 'center', color: on ? T.bad : T.soft });
      v.fit(x + 52, y + 5, text, w - 52, { size: 16, color: on ? T.bad : T.text });
      y += 42;
    }
    y = v.row(y + 12, '毎年の動き', signed(sum), sum > 0 ? T.bad : sum < 0 ? T.good : T.mute, { x, w, size: 18, leftColor: T.text });
    for (const k of year) y = v.row(y, k.name, signed(k.n), k.n < 0 ? T.good : T.bad, { x: x + 12, w: w - 12 });
    return y + 6 + v.text(x, y + 6, '休みの道・趣味・旅行で下がる', { size: 16, color: T.mute }).height;
  });
}
