import { splitGains, type Gain } from '../engine/gains.ts';
import { num, pct, signed } from '../engine/format.ts';
import { CRASH_KEIKI, END_AGE, FACTOR_NAMES, FACTORS } from '../engine/rules.ts';
import type { Factor, Report } from '../engine/types.ts';
import { app } from './app.ts';
import { card, gauge, merged, moneyRows, newsList } from './parts.ts';
import { band } from './header.ts';
import { Screen } from './screen.ts';
import { C, H, headSign, PAD, signColor, T, W } from './theme.ts';

const tone = (f: Factor, v: number): [number, string] =>
  v === 0 ? [C.plainBg, T.mute] : f === 'inflation' ? [C.factorBg, T.factor] : v > 0 ? [C.goodBg, T.good] : [C.badBg, T.bad];
const HERO = 246; // 上の濃い面の下端

export class SettlementScreen extends Screen {
  constructor() { super('Settlement'); }
  draw() {
    const { game } = app;
    // 前の版で保存した決算には、流動資産額の記録がない
    const old = game.s.report!, r = { ...old, sold: old.sold ?? [], unlocked: old.unlocked ?? [], liquidBefore: old.liquidBefore ?? old.assetBefore, liquidAfter: old.liquidAfter ?? old.assetAfter, lockedBefore: old.lockedBefore ?? 0, lockedAfter: old.lockedAfter ?? 0 };
    const inner = W - PAD * 2, detail = app.detail(), foot = H - 92;
    let y = HERO + 14;
    const banner = (text: string) => {
      this.panel(PAD, y, inner, 48, { fill: C.red });
      this.fit(W / 2, y + 11, text, inner - 24, { size: 18, bold: true, align: 'center', color: T.white });
      y += 58;
    };
    if (r.bankrupt) banner(`あと ${num(-r.cashAfter)} 足りず、破産した`);
    if (r.crash) banner(`大暴落：景気がさらに ${-CRASH_KEIKI}% 落ちた`);
    // 今年の相場
    const w = (inner - 18) / 4;
    FACTORS.forEach((f, i) => {
      const [bg, color] = tone(f, r.factors[f]), x = PAD + i * (w + 6);
      this.panel(x, y, w, 58, { fill: bg, r: 14 });
      this.text(x + w / 2, y + 5, FACTOR_NAMES[f], { size: 15, bold: true, align: 'center', color });
      this.text(x + w / 2, y + 26, pct(r.factors[f] / 100), { size: 20, num: true, align: 'center', color });
    });
    y += 70;
    if (r.sold.length) y = card(this, y, { fill: C.factorBg, stroke: C.gold }, (ry) => {
      ry += this.text(PAD + 16, ry - 2, 'cash が足りず、自動で売った', { size: 17, bold: true, color: T.factor }).height + 6;
      for (const x of r.sold) ry = this.row(ry, x.name, `＋${num(x.amount)}`, T.text);
      return ry - 6;
    }) + 10;
    y = newsList(this, y, r.news, detail);
    this.button(PAD, y, inner, 48, detail ? 'とじる' : 'くわしく見る', () => { app.setDetail(!detail); this.redraw(); }, { size: 17, color: T.soft });
    y += 60;
    if (detail) y = this.detail(y, r);

    this.frame(HERO, foot, y);
    band(this, HERO, `${r.age}歳`, '決算', r.bankrupt ? 0x8f1b24 : C.head);
    gauge(this, 64, old.goalBefore, false, 42);
    const diff = r.goalAfter - r.goalBefore;
    this.text(W - PAD, 68, signed(diff), { size: 28, num: true, align: 'right', color: headSign(diff) });
    const half = (inner - 10) / 2;
    ([['cash', r.cashAfter, r.cashAfter - r.cashBefore], ['資産', r.assetAfter, r.assetAfter - r.assetBefore]] as const).forEach(([label, v, d], i) => {
      const x = PAD + i * (half + 10);
      this.panel(x, 146, half, 86, { fill: 0x000000, alpha: 0.22, r: 16 });
      this.text(x + 14, 153, label, { size: 16, bold: true, color: T.head });
      this.text(x + half - 14, 151, signed(d), { size: 19, num: true, align: 'right', color: headSign(d) });
      this.fit(x + 14, 178, num(v), half - 28, { size: 34, num: true, color: v < 0 ? T.headBad : T.white });
    });
    this.primary(PAD, H - 76, inner, 58, r.bankrupt ? '人生を振り返る' : game.s.ending?.reached ? (game.s.dream ? '夢がかなった！' : '1 億円に届いた！') : game.s.ending ? `${END_AGE} 歳になった` : `${r.age + 1}歳へ`, () => { game.nextYear(); app.go(this); });
  }
  /** くわしい内訳。下端の y を返す */
  private detail(y: number, r: Report): number {
    const inner = W - PAD * 2, x = PAD + 16;
    const block = (title: string, net: number, fill: (y: number) => number) => {
      y = card(this, y, {}, (ry) => {
        this.text(W - x, ry - 3, signed(net), { size: 20, num: true, align: 'right', color: signColor(net) });
        this.fit(x, ry - 2, title, inner - 130, { size: 18, bold: true });
        return fill(ry + 34) - 6;
      }) + 10;
    };
    const line = (ry: number, name: string, n: number, deep = false) => this.row(ry, name, signed(n), signColor(n), deep ? { size: 15, x: x + 14, w: inner - 46 } : { size: 16 });
    block('cash の出入り', r.cashAfter - r.cashBefore, (ry) => { for (const it of merged(r.items)) ry = line(ry, it.label, it.amount); return ry; });
    // キャピタルゲイン：流動資産と非流動資産に分ける。その中は、ファクターごとの合計と個別の合計で、どの資産から来たか
    const liquid = splitGains(r.rows.filter((k) => !k.locked)), locked = splitGains(r.rows.filter((k) => k.locked));
    for (const [name, g] of [['流動資産', liquid], ['非流動資産', locked]] as const) {
      if (!g.own.from.length && !Object.keys(g.factors).length) continue;
      block(`${name}の値動き`, g.net, (ry) => {
        const part = (title: string, k: Gain) => {
          ry = this.row(ry, title, signed(k.net), signColor(k.net), { size: 17, leftColor: T.factor });
          for (const z of k.from) ry = line(ry, z.name, z.amount, true);
          ry += 4;
        };
        for (const f of FACTORS) if (g.factors[f]) part(`${FACTOR_NAMES[f]} ${pct(r.factors[f] / 100)}`, g.factors[f]!);
        if (g.own.from.length) part('個別の動き', g.own);
        return ry;
      });
    }
    const unlocked = r.unlocked.reduce((a, k) => a + k.value, 0);
    if (r.unlocked.length) block('ロックが解けた', unlocked, (ry) => { for (const k of r.unlocked) ry = line(ry, `${k.name}（値動き ${signed(k.gain)}）`, k.value); return ry; });
    // 積立で買った分や、資産から cash で受け取った分など
    const rest = [['流動資産', r.liquidAfter - r.liquidBefore - liquid.net - unlocked + r.sold.reduce((a, k) => a + k.amount, 0)], ['非流動資産', r.lockedAfter - r.lockedBefore - locked.net + unlocked]] as const;
    const moved = rest.filter(([, n]) => Math.abs(n) >= 1);
    if (moved.length) block('積立・受け取りなど', moved.reduce((a, [, n]) => a + n, 0), (ry) => { for (const [name, n] of moved) ry = line(ry, name, n); return ry; });
    return card(this, y, {}, (ry) => moneyRows(this, ry, x, inner - 32) - 8) + 10;
  }
}
