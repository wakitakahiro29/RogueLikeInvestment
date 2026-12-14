import { byUid } from '../engine/events.ts';
import { defOf, holdingName } from '../engine/derive.ts';
import { eventOf } from '../engine/made.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { badge, leftBadge, propLine } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, PILE, T, W } from './theme.ts';

export class EventScreen extends Screen {
  private shownAt = -1000;
  constructor() { super('Event'); }
  draw() {
    const { game } = app;
    const cur = game.s.current!;
    const ev = cur.eventId ? eventOf(game.c, cur.eventId)! : null;
    const look = PILE[ev?.pile ?? 'notice'];
    const self = byUid(game.c, cur.uid);
    const inner = W - PAD * 2;

    // 絵の代わりに、山の印を大きく置く
    let y = HEAD + 6;
    const textH = this.text(PAD + 18, 0, cur.text, { size: 15, wrap: inner - 36, color: T.soft, line: 7 });
    const cardH = 84 + 46 + textH.height + 14;
    this.panel(PAD, y, inner, cardH, { fill: C.panel, r: 20 });
    this.panel(PAD, y, inner, 84, { fill: look.bg, r: 20 });
    this.panel(PAD, y + 54, inner, 30, { fill: look.bg, r: 0 });
    const art = this.add.graphics();
    this.body.add(art);
    art.lineStyle(2, toInt(look.color), 0.25);
    for (const r of [30, 36]) art.strokeCircle(W / 2, y + 42, r);
    const mark = self ? defOf(game.c, self).name[0] : ev?.pile === 'milestone' ? cur.title[0] : look.mark;
    this.text(W / 2, y + 18, mark, { size: 34, bold: true, align: 'center', color: look.color });
    badge(this, W - PAD - 10, y + 10, look.name, C.deep, look.color);
    if (cur.eventId && game.s.made?.[cur.eventId]) leftBadge(this, PAD + 10, y + 10, 'Claude が作成', C.deep, T.good);
    this.text(PAD + 18, y + 92, cur.title, { size: 22, bold: true });
    textH.setY(y + 128);
    this.body.bringToTop(textH);
    y += cardH + 10;

    // なぜ起きたか
    if (cur.why) {
      const t = this.text(PAD + 14, y + 22, cur.why, { size: 13, wrap: inner - 28, color: T.era });
      this.text(PAD + 14, y + 5, '起きた理由', { size: 10, color: T.mute });
      this.panel(PAD, y, inner, t.height + 28, { fill: C.eraBg, r: 12 });
      this.body.sendToBack(this.body.last!);
      y += t.height + 38;
    }
    if (self) {
      this.panel(PAD, y, inner, 52, { fill: C.family, r: 14 });
      this.panel(PAD + 10, y + 8, 36, 36, { fill: C.familyLine, r: 10 });
      this.text(PAD + 28, y + 14, defOf(game.c, self).name[0], { size: 16, bold: true, align: 'center', color: T.family });
      this.text(PAD + 56, y + 6, holdingName(game.c, self), { size: 14, bold: true });
      this.fit(PAD + 56, y + 28, propLine(self) || `この資産から来た出来事`, inner - 68, { size: 11, color: T.family });
      y += 64;
    }

    // 選択肢も「次へ」も、いつも画面のいちばん下に置く
    const footer = H - 14;
    if (cur.stage === 'choose') {
      const before = new Set(this.body.list);
      for (const i of cur.options) {
        const o = ev!.options![i];
        const start = y;
        this.text(PAD + 16, y + 12, o.label, { size: 17, bold: true });
        const h = 46 + this.chips(PAD + 16, y + 44, inner - 32, game.chips(i)) + 10;
        this.panel(PAD, start, inner, h, { fill: C.panel, stroke: C.gold, lw: 2, r: 16 });
        this.body.sendToBack(this.body.last!);
        this.tap(PAD, start, inner, h, () => { game.choose(i); app.save(); this.shownAt = this.time.now; this.scrollTo(0); this.redraw(); });
        y += h + 10;
      }
      const room = footer - (y - 10);
      if (room > 0) { for (const o of this.body.list) if (!before.has(o)) (o as typeof art).y += room; y += room; }
      this.frame(HEAD, footer, y);
    } else {
      if (cur.texts.length || cur.chips.length) {
        const t = this.text(PAD + 16, y + 14, cur.texts.join('\n'), { size: 15, wrap: inner - 32, line: 7 });
        const top = y + 14 + (cur.texts.length ? t.height + 10 : 0);
        const h = top + this.chips(PAD + 16, top, inner - 32, cur.chips) + 14 - y;
        this.panel(PAD, y, inner, h, { fill: C.panel, r: 16, stroke: C.line });
        this.body.sendToBack(this.body.last!);
        y += h + 12;
      }
      this.frame(HEAD, footer - 64, y);
      // 選んだ指がそのまま「次へ」を押して、結果を読み飛ばさないようにする
      this.primary(PAD, footer - 56, inner, 56, '次へ', () => { if (this.time.now - this.shownAt < 350) return; game.next(); app.go(this); });
    }
    header(this, `${game.s.age}歳`);
  }
}
const toInt = (hex: string) => parseInt(hex.slice(1), 16);
