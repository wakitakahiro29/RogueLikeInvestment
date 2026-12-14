import { debtOf, defOf, isLocked } from '../engine/derive.ts';
import { num, signed } from '../engine/format.ts';
import { exposureTotal, type Exposure } from '../engine/outlook.ts';
import { FACTOR_NAMES, FACTORS } from '../engine/rules.ts';
import type { Holding } from '../engine/types.ts';
import { app } from './app.ts';
import { BAR, titleBar } from './header.ts';
import { assetRow, openAsset } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, PAD, signColor, T, W } from './theme.ts';

const STEP = 10; // ファクターが何 % 動いたときを見せるか

/** 持っている資産を、流動・非流動・そのほか・借金 に分けて 1 行ずつ */
export class AssetsScreen extends Screen {
  constructor() { super('Assets'); }
  draw() {
    const { c, s } = app.game, ex = exposureTotal(c);
    const group = (h: Holding) => { const k = defOf(c, h).class; return k === 'tradable' ? (isLocked(c, h) ? 1 : 0) : k === 'non_tradable' ? 2 : 3; };
    let y = BAR + 14;
    ([['流動資産', ex.liquid.total], ['非流動資産', ex.locked.total], ['売れないもの', null], ['借金', null]] as const).forEach(([name, total], i) => {
      const list = s.holdings.filter((h) => group(h) === i).sort((a, b) => b.value + debtOf(c, b) - a.value - debtOf(c, a));
      if (!list.length) return;
      this.text(PAD + 4, y, name, { size: 18, bold: true, color: T.soft });
      const sum = total ?? (i === 3 ? -list.reduce((a, h) => a + debtOf(c, h), 0) : null);
      if (sum !== null) this.text(W - PAD - 4, y - 4, num(sum), { size: 24, num: true, align: 'right', color: sum < 0 ? T.bad : T.text });
      y += 34;
      for (const h of list) y = assetRow(this, y, h, () => openAsset(this, h));
      y += 12;
    });
    this.frame(BAR, H - 88, y);
    titleBar(this, '資産');
    const half = (W - PAD * 2 - 10) / 2;
    this.button(PAD, H - 74, half, 56, '相場が動くと？', () => this.openFactors(ex), { size: 17 });
    this.primary(PAD + half + 10, H - 74, half, 56, 'もどる', () => app.go(this));
  }
  /** ファクターの効き方：持っている分だけ。流動資産と非流動資産で段を分ける */
  private openFactors(ex: { liquid: Exposure; locked: Exposure }) {
    this.sheet(`＋${STEP}% 動くと`, (y) => {
      const x = PAD + 4, right = W - PAD - 4;
      this.text(right - 108, y, '流動資産', { size: 16, bold: true, align: 'right', color: T.soft });
      this.text(right, y, '非流動資産', { size: 16, bold: true, align: 'right', color: T.soft });
      y += 32;
      for (const f of FACTORS) {
        this.panel(PAD, y, W - PAD * 2, 60, { fill: C.bg });
        this.text(x + 12, y + 17, FACTOR_NAMES[f], { size: 18, bold: true });
        ([[ex.liquid, right - 108], [ex.locked, right - 10]] as const).forEach(([e, rx]) => {
          const p = e.total > 0 ? (e.money[f] / e.total) * STEP : 0;
          if (Math.abs(p) < 0.5) { this.text(rx, y + 15, '—', { size: 18, align: 'right', color: T.faint }); return; }
          this.text(rx, y + 5, `${p < 0 ? '−' : '＋'}${Math.abs(p).toFixed(0)}%`, { size: 22, num: true, align: 'right', color: signColor(p) });
          this.text(rx, y + 33, signed((e.money[f] * STEP) / 100), { size: 15, num: true, align: 'right', color: T.mute });
        });
        y += 68;
      }
      return y;
    });
  }
}
