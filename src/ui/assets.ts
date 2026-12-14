import { defOf, isLocked } from '../engine/derive.ts';
import { num, signed } from '../engine/format.ts';
import { exposureTotal, type Exposure } from '../engine/outlook.ts';
import { FACTOR_NAMES, FACTORS } from '../engine/rules.ts';
import type { Holding } from '../engine/types.ts';
import { app } from './app.ts';
import { titleBar } from './header.ts';
import { assetCard, CARD_H } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, signColor, T, W } from './theme.ts';

const TOP = 280, STEP = 10; // STEP：ファクターが何 % 動いたときを見せるか

export class AssetsScreen extends Screen {
  constructor() { super('Assets'); }
  draw() {
    const { c, s } = app.game;
    const w = (W - PAD * 2 - 8) / 2;
    // 流動資産 → 非流動資産 → 売れない資産 → 借金
    const order = (h: Holding) => { const k = defOf(c, h).class; return k === 'tradable' ? (isLocked(c, h) ? 1 : 0) : k === 'non_tradable' ? 2 : 3; };
    const list = [...s.holdings].sort((a, b) => order(a) - order(b) || b.value - a.value);
    let y = TOP + 6;
    list.forEach((h, i) => assetCard(this, h, PAD + (i % 2) * (w + 8), y + Math.floor(i / 2) * (CARD_H + 8), w));
    y += Math.ceil(list.length / 2) * (CARD_H + 8) + 8;
    this.text(PAD, y, 'カードの数字 ＝ 今の value（灰色はロック中）　点線 ＝ 売れない資産\n押すと、これまでの損得などのくわしい説明', { size: 11, color: T.mute });
    y += 44;
    this.frame(TOP, H - 76, y);
    titleBar(this, `資産（${list.length}）`);

    const ex = exposureTotal(c);
    ([['流動資産', ex.liquid.total, T.gold], ['非流動資産（ロック中）', ex.locked.total, T.mute]] as const).forEach(([label, n, color], i) => {
      const x = PAD + i * (w + 8);
      this.panel(x, 62, w, 62, { r: 14 });
      this.text(x + 12, 67, label, { size: 12, color: T.mute });
      this.fit(x + 12, 84, num(n), w - 24, { size: 26, num: true, color });
    });

    // ファクターの効き方：持っている分だけ。流動資産と非流動資産で段を分ける
    this.text(PAD, 130, `ファクターが ＋${STEP}% 動くと`, { size: 13, bold: true, color: T.era });
    this.panel(PAD, 152, W - PAD * 2, 122, { fill: C.eraBg, r: 12 });
    const left = PAD + 82, cw = (W - PAD - 6 - left) / FACTORS.length;
    FACTORS.forEach((f, i) => this.text(left + cw * (i + 0.5), 155, FACTOR_NAMES[f], { size: 12, align: 'center', color: T.era }));
    const line = (label: string, y0: number, e: Exposure) => {
      this.text(PAD + 10, y0 + 10, label, { size: 13, bold: true, color: T.soft });
      FACTORS.forEach((f, i) => {
        const x = left + cw * (i + 0.5), pct = e.total > 0 ? (e.money[f] / e.total) * STEP : 0;
        if (Math.abs(pct) < 0.5) { this.text(x, y0 + 8, '—', { size: 15, align: 'center', color: T.off }); return; }
        this.fit(x, y0, `${pct < 0 ? '−' : '＋'}${Math.abs(pct).toFixed(0)}%`, cw - 4, { size: 18, num: true, align: 'center', color: signColor(pct) });
        this.fit(x, y0 + 24, signed((e.money[f] * STEP) / 100), cw - 4, { size: 12, num: true, align: 'center', color: T.soft });
      });
    };
    line('流動資産', 176, ex.liquid);
    line('非流動資産', 226, ex.locked);
    this.button(PAD, H - 64, W - PAD * 2, 50, 'もどる', () => app.go(this));
  }
}
