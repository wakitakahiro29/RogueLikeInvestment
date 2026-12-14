import { num, short, signed } from '../engine/format.ts';
import { app, newSeed } from './app.ts';
import { nav } from './header.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

export class EndScreen extends Screen {
  constructor() { super('End'); }
  draw() {
    const { s } = app.game;
    const e = s.ending!, r = s.report!;
    app.collect(e.titles);
    const inner = W - PAD * 2;
    nav(this);

    this.fit(PAD, 20, e.survived ? '80 歳まで生き残った' : `${e.age}歳で破産した`, 140, { size: 15, bold: true, color: e.survived ? T.good : T.bad });
    this.fit(W / 2, 60, e.endingName, inner, { size: 24, bold: true, align: 'center' });
    this.fit(W / 2, 94, e.lifeName, inner, { size: 32, bold: true, align: 'center', color: T.gold });

    this.panel(PAD, 146, inner, 104, { fill: C.panel, r: 16 });
    this.text(W / 2, 152, 'スコア', { size: 12, align: 'center', color: T.mute });
    this.text(W / 2, 166, num(e.score), { size: 44, num: true, align: 'center' });
    const years = e.yoyu >= 10000 ? short(e.yoyu) : num(e.yoyu);
    this.fit(W / 2, 222, e.survived ? `人生 ${e.age} 年 ＋ 余裕 ${years} 年（＋${num(e.bonus)}）＝ ${num(e.score)}` : `人生 ${e.age} 年 ＋ 余裕 0 年 ＝ ${num(e.score)}`, inner - 20, { size: 13, align: 'center', color: T.soft });

    // 一生の総資産と cash
    this.panel(PAD, 262, inner, 168, { fill: C.panel, r: 16 });
    this.text(PAD + 14, 270, '一生の 総資産 ＋ cash − 借金', { size: 12, color: T.mute });
    const pts = s.history.map((h) => ({ age: h.age, v: Math.max(0, h.assets + h.cash - h.debt) }));
    const max = Math.max(1, ...pts.map((p) => p.v));
    const x = (age: number) => PAD + 18 + ((age - 20) / 60) * (inner - 36), y = (v: number) => 404 - (v / max) * 100;
    const g = this.add.graphics();
    this.layer.add(g);
    g.lineStyle(1, C.line, 1).lineBetween(x(20), 404, x(80), 404);
    g.lineStyle(2.5, C.gold, 1).beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(x(p.age), y(p.v)) : g.moveTo(x(p.age), y(p.v))));
    g.strokePath();
    const last = pts[pts.length - 1];
    g.fillStyle(e.survived ? C.gold : C.red, 1).fillCircle(x(last.age), y(last.v), 5);
    for (const a of [20, 40, 60, 80]) this.text(x(a), 406, `${a}`, { size: 11, num: true, align: 'center', color: T.faint });
    this.text(W - PAD - 14, 270, `いちばん多い年 ${short(max)}`, { size: 12, align: 'right', color: T.mute });

    let cy = 442;
    if (e.survived) {
      this.panel(PAD, cy, inner, 92, { fill: C.panel, r: 16 });
      this.row(cy + 12, '残ったお金（cash ＋ 総資産 − 借金）', num(e.net), T.gold);
      this.row(cy + 38, '最後の年の生活費', num(e.livingCost), T.text);
      this.row(cy + 64, 'こなした event', `${s.log.length}`, T.text);
      cy += 102;
    } else {
      const out = r.items.filter((i) => i.amount < 0).sort((a, b) => a.amount - b.amount).slice(0, 3);
      this.panel(PAD, cy, inner, 92 + out.length * 22, { fill: C.badBg, r: 16 });
      this.text(PAD + 14, cy + 10, `${r.age}歳の決算で ${num(-r.cashAfter)} 足りなかった`, { size: 15, bold: true, color: T.badSoft });
      let ry = this.row(cy + 40, '決算の前の cash', num(r.cashBefore), T.text);
      for (const i of out) ry = this.row(ry, i.label, signed(i.amount), T.badSoft);
      this.row(ry, '売れなかった、ロック中の資産', num(r.lockedAfter), T.text);
      cy += 102 + out.length * 22;
    }
    const names = e.titles.map((id) => app.db.lives.find((t) => t.id === id)!.name);
    this.text(PAD, cy + 2, `取った称号：${names.join('、')}`, { size: 13, color: T.soft, wrap: inner, max: 3 });

    this.text(W / 2, H - 152, `世界の番号 ${s.seed}${s.retries ? `　やり直し ${s.retries} 回` : ''}`, { size: 12, align: 'center', color: T.faint });
    const back = e.survived ? null : app.back();
    if (back) {
      this.primary(PAD, H - 130, inner, 54, `${back.age}歳の取引所からやり直す`, () => app.retry(this));
      const third = (inner - 16) / 3;
      ([['新しい人生', () => app.start(this, newSeed())], ['同じ世界で最初から', () => app.start(this, s.seed)], ['タイトルへ', () => this.scene.start('Title')]] as [string, () => void][])
        .forEach(([label, f], i) => this.button(PAD + i * (third + 8), H - 66, third, 50, label, f, { size: 12 }));
      return;
    }
    this.primary(PAD, H - 130, inner, 54, '新しい人生', () => app.start(this, newSeed()));
    const half = (inner - 10) / 2;
    this.button(PAD, H - 66, half, 50, '同じ世界でもう一度', () => app.start(this, s.seed), { size: 13 });
    this.button(PAD + half + 10, H - 66, half, 50, 'タイトルへ', () => this.scene.start('Title'), { size: 13 });
  }
}
