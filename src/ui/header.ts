// どの画面にも同じ形で置く見出し：左に題、右上に「時代・資産・スキル」、その下に 総資産・ストレス・幸福度
import { livingCost, shortage, stressLiving } from '../engine/derive.ts';
import { num, signed } from '../engine/format.ts';
import { stressPerYear } from '../engine/ongoing.ts';
import { HAPPY, HEALTH_BREAK, STRESS_MAX } from '../engine/rules.ts';
import { stat } from '../engine/stats.ts';
import { app } from './app.ts';
import { GAUGE_H, gauge, openBreakdown } from './parts.ts';
import type { Screen } from './screen.ts';
import { C, PAD, T, W } from './theme.ts';

/** 右上に固定の 3 つのボタン。使った左端の x を返す */
export function nav(v: Screen, y = 8) {
  const w = 66, h = 46, gap = 6, x = (i: number) => W - PAD - w * (3 - i) - gap * (2 - i);
  const here = v.scene.key;
  const on = (key: string) => (here === key ? { fill: C.goldDeep, stroke: C.gold, color: T.gold } : {});
  v.button(x(0), y, w, h, '時代', () => v.scene.start('EraInfo'), { size: 15, r: 10, fill: C.eraBg, color: T.era, ...on('EraInfo') });
  v.button(x(1), y, w, h, '資産', () => v.scene.start('Assets'), { size: 15, r: 10, ...on('Assets') });
  v.button(x(2), y, w, h, 'スキル', () => v.scene.start('Skills'), { size: 15, r: 10, fill: C.skillBg, color: T.good, ...on('Skills') });
  return x(0);
}

export const breakAt = () => stat(app.game.c, 'health_break_threshold', HEALTH_BREAK);
/** ストレスの色。体を壊す値が近いほど赤い */
export function stressLook(n: number): [number, string] {
  const limit = breakAt();
  return n >= limit - 1 ? [C.red, T.bad] : n >= 4 ? [0xf7a04e, T.era] : [0x3dd6b0, T.good];
}
export function stressBar(v: Screen, x: number, y: number, w: number, h: number, n: number) {
  const g = v.add.graphics(), gap = 2, cell = (w - gap * (STRESS_MAX - 1)) / STRESS_MAX, limit = breakAt();
  for (let i = 0; i < STRESS_MAX; i++) g.fillStyle(i < n ? stressLook(n)[0] : i + 1 >= limit ? 0x4a2a31 : C.line2, 1).fillRect(x + i * (cell + gap), y, cell, h);
  v.put(g);
}

function stressCell(v: Screen, x: number, y: number, w: number) {
  const n = app.game.s.stress, [fill, color] = stressLook(n), hot = n >= breakAt() - 1;
  v.panel(x, y, w, 44, { r: 10, fill: hot ? C.badBg : C.panel, stroke: n >= 4 ? fill : undefined });
  v.text(x + 8, y + 2, 'ストレス ›', { size: 10, color: hot ? T.badSoft : T.mute });
  v.text(x + w - 8, y + 1, String(n), { size: 17, num: true, align: 'right', color });
  stressBar(v, x + 8, y + 28, w - 16, 6, n);
  v.tap(x, y, w, 44, () => openStress(v));
}
const happyLook = (n: number): [number, string] => (n >= HAPPY.high ? [0xff8fb1, T.happy] : n <= HAPPY.low ? [C.red, T.bad] : [0xd9799a, T.happy]);
function happyBar(v: Screen, x: number, y: number, w: number, h: number, n: number) {
  const g = v.add.graphics(), gap = 2, cell = (w - gap * (HAPPY.max - 1)) / HAPPY.max;
  for (let i = 0; i < HAPPY.max; i++) g.fillStyle(i < n ? happyLook(n)[0] : C.line2, 1).fillRect(x + i * (cell + gap), y, cell, h);
  v.put(g);
}
function happyCell(v: Screen, x: number, y: number, w: number) {
  const n = app.game.s.happy, low = n <= HAPPY.low;
  v.panel(x, y, w, 44, { r: 10, fill: low ? C.badBg : C.panel });
  v.text(x + 8, y + 2, '幸福度 ›', { size: 10, color: low ? T.badSoft : T.mute });
  v.text(x + w - 8, y + 1, String(n), { size: 17, num: true, align: 'right', color: happyLook(n)[1] });
  happyBar(v, x + 8, y + 28, w - 16, 6, n);
  v.tap(x, y, w, 44, () => openHappy(v));
}
/** 題と右上のボタンだけ（資産・スキル・時代の画面） */
export function titleBar(v: Screen, title: string) {
  v.fit(PAD, 14, title, nav(v) - PAD - 8, { size: 25, bold: true });
}
/** Map・event・取引所 などの見出し。上から、総資産のゲージ（押すと今年の cash の出入り）、ストレス・幸福度 */
export const HEAD = 62 + GAUGE_H + 6 + 50;
/** move：取引所で選んでいる額の分、今年動く cash。shift：そのとき動く流動資産 */
export function header(v: Screen, title: string, move = 0, shift = 0) {
  titleBar(v, title);
  const w = (W - PAD * 2 - 6) / 2, y = 62 + GAUGE_H + 6;
  gauge(v, 62, undefined, shortage(app.game.c, move, shift).broke > 0);
  v.tap(PAD, 62, W - PAD * 2, GAUGE_H, () => openBreakdown(v));
  stressCell(v, PAD, y, w);
  happyCell(v, PAD + w + 6, y, w);
}

/** 幸福度の説明：今どう効いているか、何で動くか */
export function openHappy(v: Screen) {
  const n = app.game.s.happy;
  v.sheet(`幸福度 ${n} / ${HAPPY.max}`, 330, (top) => {
    const w = W - PAD * 2;
    happyBar(v, PAD, top, w, 12, n);
    let y = v.row(top + 24, '最後のスコアに足す点（1 ごとに 3 点）', signed(n * HAPPY.score), T.happy, { x: PAD, w, size: 14 }) + 8;
    const rows: [string, string, boolean][] = [[`${HAPPY.high} 以上`, '毎年ストレス −1', n >= HAPPY.high], [`${HAPPY.low} 以下`, '毎年ストレス ＋1', n <= HAPPY.low]];
    for (const [range, text, on] of rows) y = v.row(y, range, text, on ? T.text : T.mute, { x: PAD, w, size: 14, leftColor: on ? T.text : T.mute });
    y += 12;
    v.text(PAD, y, '上がる：家族や友人との時間、旅、趣味にお金を使う\n下がる：断る、我慢する、仕事やお金を優先する', { size: 13, color: T.soft, wrap: w, line: 5 });
  });
}

/** ストレスの説明：今いくら損をしているか、毎年どう動くか、上がると何が起きるか */
export function openStress(v: Screen) {
  const { c, s } = app.game;
  const limit = breakAt(), year = stressPerYear(c), sum = year.reduce((a, x) => a + x.n, 0);
  v.sheet(`ストレス ${s.stress} / ${STRESS_MAX}`, 372 + Math.max(1, year.length) * 21, (top) => {
    const w = W - PAD * 2;
    let y = top;
    stressBar(v, PAD, y, w, 12, s.stress);
    y += 24;
    y = v.row(y, '今、ストレスで増えている生活費', `${num(stressLiving(c))} / 生活費 ${num(livingCost(c))}`, s.stress ? T.bad : T.mute, { x: PAD, w, size: 14 }) + 8;
    v.text(PAD, y, '上がると起きること', { size: 12, bold: true, color: T.gold });
    y += 22;
    const levels: [number, string][] = [[4, 'やけ酒、衝動買い、夫婦げんか、不眠、仕事のミスが起きはじめる'], [limit, '体を壊す。医療費 {450}、salary が 1 年 7 割になる'], [STRESS_MAX, '燃え尽きる。役職と salary が下がる']];
    for (const [n, text] of levels) {
      const on = s.stress >= n;
      v.text(PAD, y - 2, String(n), { size: 17, num: true, color: on ? T.bad : T.soft });
      y += Math.max(22, v.text(PAD + 30, y, text, { size: 13, wrap: w - 30, color: on ? T.badSoft : T.soft }).height) + 4;
    }
    y += 8;
    v.text(PAD, y, `毎年の動き　合計 ${signed(sum)}`, { size: 12, bold: true, color: T.gold });
    y += 22;
    if (!year.length) v.text(PAD, y, '毎年動くものは、まだない', { size: 13, color: T.mute });
    for (const x of year) y = v.row(y, x.name, signed(x.n), x.n < 0 ? T.good : T.bad, { x: PAD, w });
    y += year.length ? 6 : 28;
    v.text(PAD, y, '休みの道、ペット・趣味・ジム、旅行で下がる', { size: 12, color: T.mute });
  });
}
