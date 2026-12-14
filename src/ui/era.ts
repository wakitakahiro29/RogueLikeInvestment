// 時代の説明。ボタンを押すと板で、期が変わると 1 画面で出る
import { actOf, assetTotal, bankRate, debtTotal, eraDef, eraPhase, yearInAct } from '../engine/derive.ts';
import { num, pct, signed } from '../engine/format.ts';
import { activeShifts, factorOutlook } from '../engine/outlook.ts';
import { ACT_YEARS, FACTOR_LIMIT, FACTOR_NAMES, FACTORS, MONEY, START_AGE, START_CASH } from '../engine/rules.ts';
import { crashP } from '../engine/settlement.ts';
import { app } from './app.ts';
import { setting } from '../engine/stats.ts';
import { titleBar } from './header.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, signColor, T, W } from './theme.ts';

const signed5 = (n: number) => pct(Math.round(n) / 100);
const firstAge = () => START_AGE + (actOf(app.game.s.age) - 1) * ACT_YEARS;

/** 段階ごとのファクターの動き、利子と金利、続いている出来事。使ったあとの y を返す */
function numbers(v: Screen, y: number): number {
  const { c, s } = app.game;
  const era = eraDef(c), now = eraPhase(c), shifts = activeShifts(c), first = firstAge(), w = W - PAD * 2;
  v.text(PAD, y, '数字で見ると', { size: 12, bold: true, color: T.gold });
  y += 24;
  const mid = PAD + 178, unit = 92 / FACTOR_LIMIT;
  era.phases.forEach((phase, i) => {
    const on = phase === now, until = first + (era.phases[i + 1]?.from ?? ACT_YEARS) - 1;
    const look = factorOutlook(phase, on ? shifts : []), p = Math.round(crashP(c, phase) * 100);
    v.panel(PAD, y, w, 144, { fill: C.well, stroke: on && era.phases.length > 1 ? C.gold : C.line, r: 12 });
    v.text(PAD + 12, y + 6, `${phase.name}（${first + phase.from}〜${until} 歳）`, { size: 12, bold: true, color: on ? T.gold : T.soft });
    if (p) v.text(W - PAD - 12, y + 6, `毎年 ${p}% で大暴落`, { size: 12, align: 'right', color: T.bad });
    const g = v.add.graphics();
    v.put(g);
    FACTORS.forEach((f, k) => {
      const ly = y + 32 + k * 27, x = look[f], m = Math.round(x.mean);
      const [fill, color] = m === 0 ? [C.line2, T.mute] : m > 0 ? [C.gold, T.gold] : [C.lock, T.lock];
      v.text(PAD + 12, ly, FACTOR_NAMES[f], { size: 13 });
      g.fillStyle(0x6e788a, 1).fillRect(mid - 0.5, ly + 1, 1, 22);
      g.fillStyle(fill, 1).fillRoundedRect(m < 0 ? mid + m * unit : mid, ly + 6, Math.max(3, Math.abs(m) * unit), 12, 3);
      // エラーバーは、年ごとのぶれ（平均 ± 標準偏差）
      const lo = Math.max(-FACTOR_LIMIT, x.mean - x.sd), hi = Math.min(FACTOR_LIMIT, x.mean + x.sd);
      const a = mid + lo * unit, b = mid + hi * unit;
      g.lineStyle(1.5, 0xe8ecf4, 0.9).lineBetween(a, ly + 12, b, ly + 12).lineBetween(a, ly + 7, a, ly + 17).lineBetween(b, ly + 7, b, ly + 17);
      v.text(W - PAD - 12, ly - 1, signed5(x.mean), { size: 16, num: true, align: 'right', color });
    });
    y += 152;
  });
  const half = (w - 8) / 2;
  ([['預金の利子', pct(era.deposit)], ['銀行ローンの金利', pct(bankRate(c))]] as const).forEach(([l, n], i) => {
    const x = PAD + i * (half + 8);
    v.panel(x, y, half, 40, { fill: C.well, r: 10 });
    v.text(x + 12, y + 10, l, { size: 12, color: T.mute });
    v.text(x + half - 12, y + 8, n.replace('＋', ''), { size: 15, num: true, align: 'right' });
  });
  y += 50;
  if (shifts.length) {
    v.text(PAD, y, '続いている出来事（上の数に入っている）', { size: 12, bold: true, color: T.gold });
    y += 22;
    for (const x of shifts) {
      v.fit(PAD, y, `${x.label}　${FACTORS.filter((f) => x.add[f]).map((f) => `${FACTOR_NAMES[f]} ${signed5(x.add[f]!)}`).join('　')}　あと ${x.until - s.age} 年`, w, { size: 13, color: T.badSoft });
      y += 20;
    }
  }
  return y;
}

/** 「時代」のボタンで開く 1 画面 */
export class EraInfoScreen extends Screen {
  constructor() { super('EraInfo'); }
  draw() {
    const { c, s } = app.game;
    const era = eraDef(c), first = firstAge(), w = W - PAD * 2;
    let y = 66;
    this.text(PAD, y, `第 ${actOf(s.age)} 期：${first}〜${first + ACT_YEARS - 1} 歳（あと ${ACT_YEARS - yearInAct(c)} 年）`, { size: 14, color: T.soft });
    y += 34;
    const next = setting(c, 'preview_era') ? s.eras[actOf(s.age)] : null; // 先が見えるスキルがあるとき
    if (next) { this.text(PAD, y - 6, `次の時代：${next}（${first + ACT_YEARS} 歳から）`, { size: 15, bold: true, color: T.good }); y += 26; }
    this.text(PAD, y, 'どんな時代か', { size: 13, bold: true, color: T.gold });
    y += 24;
    y += this.text(PAD, y, era.text, { size: 15, wrap: w, color: T.text }).height + 6;
    y += this.text(PAD, y, era.hint, { size: 15, wrap: w, color: T.era }).height + 16;
    y = numbers(this, y);
    this.frame(60, H - 76, y);
    titleBar(this, `${era.id}の時代`);
    this.button(PAD, H - 64, w, 50, 'もどる', () => app.go(this));
  }
}

/** 期が変わったときの 1 画面。年齢の区切りと、次の時代 */
export class EraScreen extends Screen {
  constructor() { super('Era'); }
  draw() {
    const { c, s } = app.game;
    const act = actOf(s.age), era = eraDef(c), word = app.db.acts[act - 1], w = W - PAD * 2;
    this.panel(0, 0, W, 196, { fill: C.goldDeep, r: 0 });
    this.text(PAD, 18, `第 ${act} 期 / 4`, { size: 13, bold: true, color: T.gold });
    this.text(PAD, 34, `${s.age}`, { size: 62, num: true, color: T.gold });
    this.text(PAD + (String(s.age).length * 38) + 8, 74, '歳', { size: 24, bold: true, color: T.gold });
    this.text(W - PAD, 66, word.title, { size: 24, bold: true, align: 'right' });
    let y = 118 + this.text(PAD, 116, word.text, { size: 13, wrap: w, color: T.soft }).height;
    y = Math.max(y + 14, 206);
    // 前の期のまとめ
    if (act > 1) {
      const before = s.history.find((h) => h.age === s.age - ACT_YEARS - 1), v0 = before ? before.cash + before.assets - before.debt : START_CASH * MONEY;
      const now = s.cash + assetTotal(c) - debtTotal(c), log = s.log.filter((l) => l.age >= s.age - ACT_YEARS).length;
      this.panel(PAD, y, w, 56);
      this.text(PAD + 14, y + 8, `${s.eras[act - 2]}の 15 年を生き抜いた`, { size: 13, bold: true });
      this.text(PAD + 14, y + 31, `出来事 ${log}　スキル ${s.skills.length}　ストレス ${s.stress}　幸福度 ${s.happy}`, { size: 12, color: T.mute });
      this.text(W - PAD - 14, y + 5, num(now), { size: 20, num: true, align: 'right', color: T.gold });
      this.text(W - PAD - 14, y + 32, `残ったお金 ${signed(now - v0)}`, { size: 12, align: 'right', color: signColor(now - v0) });
      y += 68;
    }
    this.text(PAD, y, act > 1 ? '時代が変わる' : '最初の時代', { size: 13, bold: true, color: T.era });
    y += 20;
    this.text(PAD, y, `${era.id}の時代`, { size: 32, bold: true, color: T.era });
    y += 50;
    y += this.text(PAD, y, era.text, { size: 14, wrap: w }).height + 4;
    y += this.text(PAD, y, era.hint, { size: 14, wrap: w, color: T.era }).height + 12;
    y = numbers(this, y);
    if (act > 1) { y += this.text(PAD, y + 4, '前の時代に合わせた資産は、次の取引所で見直そう。', { size: 12, color: T.mute, wrap: w }).height + 10; }
    this.frame(0, H - 76, y);
    this.primary(PAD, H - 66, w, 54, `${s.age} 歳の 1 年を始める`, () => { app.eraShown(); app.go(this); });
    this.cameras.main.fadeIn(450, 18, 22, 31);
  }
}
