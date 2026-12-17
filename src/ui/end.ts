import { num, signed } from '../engine/format.ts';
import { app, newSeed } from './app.ts';
import { band } from './header.ts';
import { card } from './parts.ts';
import { END_AGE, START_AGE } from '../engine/rules.ts';
import { goalTarget } from '../engine/dream.ts';
import { dashedLine, inkWidth, Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

export class EndScreen extends Screen {
  constructor() { super('End'); }
  draw() {
    const { s, c } = app.game, goal = goalTarget(c), span = END_AGE - START_AGE;
    const e = s.ending!, r = s.report!;
    app.collect(e.titles);
    const inner = W - PAD * 2, x0 = PAD + 16, w = inner - 32;
    let cy = 322;
    if (e.bankrupt) {
      const out = r.items.filter((i) => i.amount < 0).sort((a, b) => a.amount - b.amount).slice(0, 3);
      cy = card(this, cy, { fill: C.badBg, stroke: C.red }, (y) => {
        this.text(x0, y - 2, `あと ${num(-r.cashAfter)} 足りなかった`, { size: 20, bold: true, color: T.bad });
        y += 36;
        for (const i of out) y = this.row(y, i.label, signed(i.amount), T.bad, { size: 17 });
        return (r.lockedAfter >= 1 ? this.row(y, '売れなかった、ロック中の資産', num(r.lockedAfter), T.text) : y) - 8;
      }) + 10;
    }
    // 一生の総資産
    cy = card(this, cy, {}, (y0) => {
      this.text(x0, y0 - 2, '一生の総資産', { size: 17, bold: true });
      const pts = s.history.map((h) => ({ age: h.age, v: Math.max(0, h.cash + h.assets - h.debt) })), max = Math.max(goal, ...pts.map((p) => p.v));
      const base = y0 + 150, x = (age: number) => x0 + ((age - START_AGE) / span) * w, y = (v: number) => base - (v / max) * 112;
      const g = this.add.graphics();
      this.put(g);
      g.fillStyle(C.gold, 0.28).fillPoints([{ x: x(pts[0].age), y: base }, ...pts.map((p) => ({ x: x(p.age), y: y(p.v) })), { x: x(pts.at(-1)!.age), y: base }] as never, true);
      g.lineStyle(2, C.line2, 1).lineBetween(x(START_AGE), base, x(END_AGE), base);
      dashedLine(g, x(START_AGE), y(goal), x(END_AGE), y(goal));
      this.fit(x(START_AGE), y(goal) + 2, s.dream ? s.dream.name : '1 億円', w, { size: 15, bold: true, color: T.gold });
      g.lineStyle(4, C.goldEdge, 1).beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(x(p.age), y(p.v)) : g.moveTo(x(p.age), y(p.v))));
      g.strokePath();
      g.fillStyle(e.bankrupt ? C.red : C.head, 1).fillCircle(x(pts.at(-1)!.age), y(pts.at(-1)!.v), 7);
      for (const a of [START_AGE, 30, 40, 50, END_AGE]) this.text(x(a), base + 4, `${a}`, { size: 15, num: true, align: a === START_AGE ? 'left' : a === END_AGE ? 'right' : 'center', color: T.mute });
      return base + 18;
    }) + 10;
    cy = card(this, cy, {}, (y) => {
      y = this.row(y, '総資産', num(r.goalAfter), T.text, { size: 19 });
      y = this.row(y, 'こなした event', `${s.log.length}`, T.text, { size: 19 });
      return y + this.text(x0, y, `称号：${e.titles.flatMap((id) => app.db.lives.find((t) => t.id === id)?.name ?? []).join('、')}`, { size: 17, color: T.soft, wrap: w }).height;
    }) + 10;
    this.text(W / 2, cy, `世界の番号 ${s.seed}${s.retries ? `　やり直し ${s.retries} 回` : ''}`, { size: 15, align: 'center', color: T.mute });

    this.frame(308, H - 154, cy + 30);
    band(this, 308, `${e.age}歳`, '', e.bankrupt ? 0x8f1b24 : C.head);
    this.fit(W / 2, 64, e.reached ? (s.dream ? `${s.dream.name}がかなった！` : '1 億円に届いた！') : e.bankrupt ? '破産した' : `${END_AGE} 歳になった`, inner, { size: 22, bold: true, align: 'center', color: e.bankrupt ? T.headBad : T.headGold });
    this.fit(W / 2, 98, e.endingName, inner, { size: 22, bold: true, align: 'center', color: T.white });
    this.fit(W / 2, 128, e.lifeName, inner, { size: 38, bold: true, align: 'center', color: T.white });
    const pt = this.text(W / 2, 182, num(e.score), { size: 68, num: true, align: 'center', color: T.headGold });
    this.text(pt.x + inkWidth(pt) / 2 + 6, 222, '点', { size: 22, bold: true, color: T.headGold });
    this.fit(W / 2, 270, e.reached ? `クリア 100 ＋ 残した ${END_AGE - e.age} 年` : `${s.dream ? '夢' : '1 億円'}の ${Math.min(99, e.score)}% まで近づいた`, inner, { size: 16, align: 'center', color: T.head });

    const back = e.reached ? null : app.back();
    if (back) {
      this.primary(PAD, H - 142, inner, 58, `${back.age}歳の取引所からやり直す`, () => app.retry(this));
      const third = (inner - 16) / 3;
      ([['新しい人生', () => app.start(this, newSeed())], ['同じ世界で', () => app.start(this, s.seed)], ['タイトルへ', () => this.scene.start('Title')]] as [string, () => void][])
        .forEach(([label, f], i) => this.button(PAD + i * (third + 8), H - 70, third, 52, label, f, { size: 16 }));
      return;
    }
    this.primary(PAD, H - 142, inner, 58, '新しい人生', () => app.start(this, newSeed()));
    const half = (inner - 10) / 2;
    this.button(PAD, H - 70, half, 52, '同じ世界でもう一度', () => app.start(this, s.seed), { size: 16 });
    this.button(PAD + half + 10, H - 70, half, 52, 'タイトルへ', () => this.scene.start('Title'), { size: 16 });
  }
}
