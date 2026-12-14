import { splitGains, type Gain } from '../engine/gains.ts';
import { num, pct, short, signed } from '../engine/format.ts';
import { CRASH_KEIKI, FACTOR_NAMES, FACTORS } from '../engine/rules.ts';
import type { Factor } from '../engine/types.ts';
import { app } from './app.ts';
import { merged } from './parts.ts';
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
    const old = game.s.report!, r = { ...old, unlocked: old.unlocked ?? [], liquidBefore: old.liquidBefore ?? old.assetBefore, liquidAfter: old.liquidAfter ?? old.assetAfter, lockedBefore: old.lockedBefore ?? 0, lockedAfter: old.lockedAfter ?? 0 };
    const inner = W - PAD * 2;
    let y = 126;

    if (r.crash) {
      this.panel(PAD, y, inner, 36, { fill: C.red });
      this.text(W / 2, y + 7, `大暴落：景気がさらに ${-CRASH_KEIKI}% 落ちた`, { size: 15, bold: true, align: 'center' });
      y += 44;
    }
    // cash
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
    const rest = [['流動資産', r.liquidAfter - r.liquidBefore - liquid.net - unlocked], ['非流動資産', r.lockedAfter - r.lockedBefore - locked.net + unlocked]] as const;
    const moved = rest.filter(([, n]) => Math.abs(n) >= 1);
    if (moved.length) card('積立・受け取りなど', moved.reduce((a, [, n]) => a + n, 0), (ry) => {
      for (const [name, n] of moved) ry = this.row(ry, name, signed(n), n > 0 ? T.goodSoft : T.badSoft, { size: 12 });
      return ry;
    });
    for (const n of r.news) {
      const t3 = y;
      this.text(PAD + 12, y + 8, n.title, { size: 14, bold: true, color: T.era });
      const t = this.text(PAD + 12, y + 32, `${n.text}\n理由：${n.why}`, { size: 12, wrap: inner - 24, color: T.soft });
      const h = 36 + t.height + this.chips(PAD + 12, y + 36 + t.height, inner - 24, n.chips) + 10;
      this.back(t3, h);
      y += h + 8;
    }
    this.panel(PAD, y, inner, 42, { fill: r.bankrupt ? C.badBg : C.goodBg });
    this.text(PAD + 12, y + 11, '判定', { size: 14 });
    this.text(W - PAD - 12, y + 11, r.bankrupt ? `cash ${num(r.cashAfter)} ＜ 0　破産` : `cash ${num(r.cashAfter)} ≥ 0　生き残り`, { size: 14, bold: true, align: 'right', color: r.bankrupt ? T.badSoft : T.goodSoft });
    y += 50;

    const foot = H - 170;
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
    const half = (inner - 16) / 3;
    const big = (x: number, label: string, v: number, d: number, color: string) => {
      this.panel(x, foot + 6, half, 88, { fill: C.well, r: 16 });
      this.text(x + half / 2, foot + 10, label, { size: 12, align: 'center', color: T.mute });
      this.fit(x + half / 2, foot + 26, short(v), half - 12, { size: 26, num: true, align: 'center', color });
      this.text(x + half / 2, foot + 68, signed(d), { size: 13, num: true, align: 'center', color: signColor(d) });
    };
    big(PAD, 'cash', r.cashAfter, r.cashAfter - r.cashBefore, r.bankrupt ? T.bad : T.text);
    big(PAD + half + 8, '流動資産', r.liquidAfter, r.liquidAfter - r.liquidBefore, T.gold);
    big(PAD + (half + 8) * 2, '非流動資産', r.lockedAfter, r.lockedAfter - r.lockedBefore, T.mute);
    this.primary(PAD, H - 64, inner, 52, r.bankrupt ? '人生を振り返る' : game.s.ending ? '80 歳になった' : `${r.age + 1}歳へ`, () => { game.nextYear(); app.go(this); });
  }
  /** 先に文字を置き、高さが決まってから板を敷く */
  private back(y: number, h: number) {
    this.panel(PAD, y, W - PAD * 2, h, { fill: C.panel });
    this.body.sendToBack(this.body.last!);
  }
}
