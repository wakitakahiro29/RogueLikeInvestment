import { splitGains, type Gain } from '../engine/gains.ts';
import { num, pct, short, signed } from '../engine/format.ts';
import { CRASH_KEIKI, FACTOR_NAMES, FACTORS } from '../engine/rules.ts';
import type { Factor, Report } from '../engine/types.ts';
import { app } from './app.ts';
import { GAUGE_H, gauge, merged, newsList } from './parts.ts';
import { nav } from './header.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, signColor, T, W } from './theme.ts';

const look = (f: Factor, v: number): [number, string] =>
  v === 0 ? [C.button, T.soft] : f === 'inflation' ? [C.eraBg, T.era] : v > 0 ? [C.goodBg, T.goodSoft] : [C.badBg, T.badSoft];

export class SettlementScreen extends Screen {
  constructor() { super('Settlement'); }
  draw() {
    const { game } = app;
    // 前の版で保存した決算には、流動資産額の記録がない
    const old = game.s.report!, r = { ...old, sold: old.sold ?? [], unlocked: old.unlocked ?? [], liquidBefore: old.liquidBefore ?? old.assetBefore, liquidAfter: old.liquidAfter ?? old.assetAfter, lockedBefore: old.lockedBefore ?? 0, lockedAfter: old.lockedAfter ?? 0 };
    const inner = W - PAD * 2;
    let y = 126;

    if (r.crash) {
      this.panel(PAD, y, inner, 36, { fill: C.red });
      this.text(W / 2, y + 7, `大暴落：景気がさらに ${-CRASH_KEIKI}% 落ちた`, { size: 15, bold: true, align: 'center' });
      y += 44;
    }
    // 今年の出来事、自動で売ったもの、まとめ
    y = newsList(this, y, r.news);
    const summary = (title: string, color: string, fill: (y: number) => number) => {
      const t0 = y;
      this.text(PAD + 12, y + 9, title, { size: 14, bold: true, color });
      const end = fill(y + 36);
      this.back(t0, end + 4 - t0);
      y = end + 12;
    };
    if (r.sold.length) summary('cash が足りず、流動資産を自動で売った', T.era, (ry) => {
      for (const x of r.sold) ry = this.row(ry, x.name, `cash ＋${num(x.amount)}`, T.era);
      return ry;
    });
    if (r.bankrupt) { this.panel(PAD, y, inner, 42, { fill: C.badBg }); this.text(W / 2, y + 10, `あと ${num(-r.cashAfter)} 足りず、破産した`, { size: 15, bold: true, align: 'center', color: T.badSoft }); y += 50; }
    const detail = app.detail(), sumOf = (l: { amount: number }[]) => l.reduce((a, x) => a + x.amount, 0);
    const gain = r.rows.reduce((a, x) => a + x.diff, 0);
    if (!detail) summary('今年の結果', T.text, (ry) => {
      const line = (l: string, n: number) => { ry = this.row(ry, l, signed(n), signColor(n), { size: 15 }); };
      line('入ってきた cash', sumOf(r.items.filter((x) => x.amount > 0)));
      line('出ていった cash', sumOf(r.items.filter((x) => x.amount < 0)));
      if (r.rows.length) line('資産の値動き', gain);
      const by = [...r.rows].sort((a, b) => b.diff - a.diff), best = by[0], worst = by.at(-1);
      if (by.length > 1 && best.diff > 0) line(`　いちばん増えた：${best.name}`, best.diff);
      if (by.length > 1 && worst!.diff < 0) line(`　いちばん減った：${worst!.name}`, worst!.diff);
      return ry;
    });
    this.button(PAD, y, inner, 40, detail ? 'まとめだけ見る' : 'くわしく見る', () => { app.setDetail(!detail); this.redraw(); }, { size: 13, color: T.soft });
    y += 48;
    if (detail) y = this.detail(y, r);

    const foot = H - 170 - GAUGE_H - 4;
    this.frame(118, foot, y);
    this.fit(PAD, 14, `${r.age}歳の決算`, nav(this) - PAD - 8, { size: 25, bold: true });
    const w = (inner - 18) / 4;
    FACTORS.forEach((f, i) => {
      const [bg, color] = look(f, r.factors[f]);
      const x = PAD + i * (w + 6);
      this.panel(x, 62, w, 50, { fill: bg, r: 10 });
      this.text(x + w / 2, 65, FACTOR_NAMES[f], { size: 11, align: 'center', color });
      this.text(x + w / 2, 83, pct(r.factors[f] / 100), { size: 16, num: true, align: 'center', color });
    });
    gauge(this, foot + 4, old.goalBefore);
    const cells = foot + GAUGE_H + 4;
    const half = (inner - 16) / 3;
    const big = (x: number, label: string, v: number, d: number, color: string) => {
      this.panel(x, cells + 6, half, 88, { fill: C.well, r: 16 });
      this.text(x + half / 2, cells + 10, label, { size: 12, align: 'center', color: T.mute });
      this.fit(x + half / 2, cells + 26, short(v), half - 12, { size: 26, num: true, align: 'center', color });
      this.text(x + half / 2, cells + 68, signed(d), { size: 13, num: true, align: 'center', color: signColor(d) });
    };
    big(PAD, 'cash', r.cashAfter, r.cashAfter - r.cashBefore, r.bankrupt ? T.bad : T.text);
    big(PAD + half + 8, '流動資産', r.liquidAfter, r.liquidAfter - r.liquidBefore, T.gold);
    big(PAD + (half + 8) * 2, '非流動資産', r.lockedAfter, r.lockedAfter - r.lockedBefore, T.mute);
    this.primary(PAD, H - 64, inner, 52, r.bankrupt ? '人生を振り返る' : game.s.ending?.reached ? '1 億円に届いた！' : game.s.ending ? '80 歳になった' : `${r.age + 1}歳へ`, () => { game.nextYear(); app.go(this); });
  }
  /** くわしい内訳。下端の y を返す */
  private detail(y: number, r: Report): number {
    const inner = W - PAD * 2;
    const top = y;
    let cy = y + 38;
    for (const it of merged(r.items)) cy = this.row(cy, it.label, signed(it.amount), it.amount > 0 ? T.goodSoft : T.badSoft, { size: 12 });
    this.text(PAD + 12, top + 9, 'キャッシュフロー', { size: 14, bold: true });
    this.text(W - PAD - 12, top + 8, `${num(r.cashBefore)} → ${num(r.cashAfter)}`, { size: 15, num: true, align: 'right' });
    this.back(top, cy + 6 - top);
    y = cy + 14;
    // キャピタルゲイン：流動資産と非流動資産に分ける。その中は、ファクターごとの合計と個別の合計で、どの資産から来たか
    const liquid = splitGains(r.rows.filter((x) => !x.locked)), locked = splitGains(r.rows.filter((x) => x.locked));
    const card = (title: string, net: number, fill: (y: number) => number, color: string = T.text) => {
      const t2 = y, end = fill(y + 38);
      this.text(PAD + 12, t2 + 9, title, { size: 14, bold: true, color });
      this.text(W - PAD - 12, t2 + 8, signed(net), { size: 15, num: true, align: 'right', color: signColor(net) });
      this.back(t2, end + 4 - t2);
      y = end + 12;
    };
    for (const [name, g] of [['流動資産', liquid], ['非流動資産', locked]] as const) {
      if (!g.own.from.length && !Object.keys(g.factors).length) continue;
      card(`キャピタルゲイン：${name}`, g.net, (ry) => {
        const block = (title: string, note: string, x: Gain) => {
          this.text(PAD + 12, ry, title, { size: 14, bold: true, color: T.era });
          this.text(PAD + 100, ry + 2, note, { size: 12, color: T.mute });
          this.text(W - PAD - 12, ry - 1, signed(x.net), { size: 16, num: true, align: 'right', color: signColor(x.net) });
          ry += 25;
          for (const k of x.from) ry = this.row(ry, k.name, signed(k.amount), k.amount > 0 ? T.goodSoft : T.badSoft, { size: 12, x: PAD + 24, w: inner - 36 });
          ry += 6;
        };
        for (const f of FACTORS) if (g.factors[f]) block(FACTOR_NAMES[f], pct(r.factors[f] / 100), g.factors[f]!);
        if (g.own.from.length) block('個別', '資産そのものの動き', g.own);
        return ry;
      });
    }
    const unlocked = r.unlocked.reduce((a, x) => a + x.value, 0);
    if (r.unlocked.length) card('ロックが解けて、流動資産へ', unlocked, (ry) => {
      for (const x of r.unlocked) ry = this.row(ry, `${x.name}（これまでの値動き ${signed(x.gain)}）`, signed(x.value), T.goodSoft, { size: 12 });
      return ry;
    }, T.lock);
    // 積立で買った分や、資産から cash で受け取った分など
    const rest = [['流動資産', r.liquidAfter - r.liquidBefore - liquid.net - unlocked + r.sold.reduce((a, x) => a + x.amount, 0)], ['非流動資産', r.lockedAfter - r.lockedBefore - locked.net + unlocked]] as const;
    const moved = rest.filter(([, n]) => Math.abs(n) >= 1);
    if (moved.length) card('積立・受け取りなど', moved.reduce((a, [, n]) => a + n, 0), (ry) => {
      for (const [name, n] of moved) ry = this.row(ry, name, signed(n), n > 0 ? T.goodSoft : T.badSoft, { size: 12 });
      return ry;
    });
    return y;
  }
  /** 先に文字を置き、高さが決まってから板を敷く */
  private back(y: number, h: number) {
    this.panel(PAD, y, W - PAD * 2, h, { fill: C.panel });
    this.body.sendToBack(this.body.last!);
  }
}
