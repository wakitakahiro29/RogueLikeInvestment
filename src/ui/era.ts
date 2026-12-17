// 時代の説明。ボタンを押したときと、期が変わったときに 1 画面で出る
import { actOf, assetTotal, bankRate, debtTotal, eraDef, eraPhase, yearInAct } from '../engine/derive.ts';
import { num, pct, signed } from '../engine/format.ts';
import { activeShifts, factorOutlook } from '../engine/outlook.ts';
import { ACT_YEARS, FACTOR_LIMIT, FACTOR_NAMES, FACTORS, MONEY, START_AGE, START_CASH } from '../engine/rules.ts';
import { crashP } from '../engine/settlement.ts';
import { app, newSeed } from './app.ts';
import { setting } from '../engine/stats.ts';
import { BAR, titleBar } from './header.ts';
import { card } from './parts.ts';
import { Screen } from './screen.ts';
import { C, H, headSign, LOOK, PAD, T, W } from './theme.ts';

const signed5 = (n: number) => pct(Math.round(n) / 100);
const firstAge = () => START_AGE + (actOf(app.game.s.age) - 1) * ACT_YEARS;
const X = PAD + 16, IN = W - PAD * 2;

/** 段階ごとのファクターの動き、利子と金利、続いている出来事。使ったあとの y を返す */
function numbers(v: Screen, y: number): number {
  const { c, s } = app.game;
  const era = eraDef(c), now = eraPhase(c), shifts = activeShifts(c), first = firstAge(), one = era.phases.length === 1;
  const mid = PAD + 186, unit = 78 / FACTOR_LIMIT;
  era.phases.forEach((phase, i) => {
    const on = phase === now, until = first + (era.phases[i + 1]?.from ?? ACT_YEARS) - 1;
    const look = factorOutlook(phase, on ? shifts : []), p = Math.round(crashP(c, phase) * 100);
    y = card(v, y, on && !one ? { stroke: C.gold, lw: 3 } : {}, (top) => {
      v.text(X, top - 3, one ? '毎年の平均' : `${first + phase.from}〜${until}歳：${phase.name}`, { size: 18, bold: true });
      top += 34;
      const g = v.add.graphics();
      v.put(g);
      for (const f of FACTORS) {
        const x = look[f], m = Math.round(x.mean), color = m === 0 ? T.mute : m > 0 ? T.good : T.bad;
        v.text(X, top, FACTOR_NAMES[f], { size: 18 });
        g.fillStyle(C.line2, 1).fillRect(mid - 1, top - 2, 2, 32);
        g.fillStyle(m === 0 ? C.line2 : m > 0 ? C.cash : 0xe8656c, 1).fillRoundedRect(m < 0 ? mid + m * unit : mid, top + 5, Math.max(3, Math.abs(m) * unit), 18, 4);
        // エラーバーは、年ごとのぶれ（平均 ± 標準偏差）
        const a = mid + Math.max(-FACTOR_LIMIT, x.mean - x.sd) * unit, b = mid + Math.min(FACTOR_LIMIT, x.mean + x.sd) * unit;
        g.lineStyle(2, C.ink, 0.75).lineBetween(a, top + 14, b, top + 14).lineBetween(a, top + 9, a, top + 19).lineBetween(b, top + 9, b, top + 19);
        v.text(W - X, top - 2, signed5(x.mean), { size: 22, num: true, align: 'right', color });
        top += 34;
      }
      if (p) top += v.text(X, top + 2, `毎年 ${p}% で大暴落`, { size: 18, bold: true, color: T.bad }).height;
      return top - 4;
    }) + 10;
  });
  for (const x of shifts) {
    y = card(v, y, { fill: C.factorBg, stroke: C.gold }, (top) => {
      v.fit(X, top - 2, `${x.label}（あと ${x.until - s.age} 年）`, IN - 32, { size: 18, bold: true, color: T.factor });
      return top + 24 + v.text(X, top + 26, FACTORS.filter((f) => x.add[f]).map((f) => `${FACTOR_NAMES[f]} ${signed5(x.add[f]!)}`).join('　'), { size: 17, color: T.text, wrap: IN - 32 }).height;
    }) + 10;
  }
  y = v.row(y + 4, '預金の利子', pct(era.deposit).replace('＋', ''), T.text, { size: 18 });
  return v.row(y, '銀行ローンの金利', pct(bankRate(c)).replace('＋', ''), T.text, { size: 18 });
}

/** 「時代」のボタンで開く 1 画面 */
export class EraInfoScreen extends Screen {
  constructor() { super('EraInfo'); }
  draw() {
    const { c, s } = app.game, era = eraDef(c), first = firstAge();
    let y = BAR + 16;
    this.fit(PAD + 4, y, `${era.id}の時代`, IN - 110, { size: 28, bold: true, color: T.factor });
    this.text(W - PAD - 4, y + 10, `あと ${ACT_YEARS - yearInAct(c)} 年`, { size: 18, bold: true, align: 'right', color: T.soft });
    y += 50;
    y += this.text(PAD + 4, y, era.text, { size: 18, wrap: IN - 8 }).height + 6;
    y += this.text(PAD + 4, y, era.hint, { size: 18, bold: true, wrap: IN - 8, color: T.factor }).height + 16;
    const next = setting(c, 'preview_era') ? s.eras[actOf(s.age)] : null; // 先が見えるスキルがあるとき
    if (next) { this.text(PAD + 4, y, `次は ${next}（${first + ACT_YEARS} 歳から）`, { size: 18, bold: true, color: T.good }); y += 38; }
    y = numbers(this, y);
    this.frame(BAR, H - 150, y + 8);
    titleBar(this, '時代');
    this.button(PAD, H - 140, IN, 52, '初めからやり直す', () => this.openRestart(), { size: 17, color: T.soft });
    this.primary(PAD, H - 74, IN, 56, 'もどる', () => app.go(this));
  }
  /** 20 歳からやり直す。同じ夢のまま世界だけ作り直すか、夢から書き直すか */
  private openRestart() {
    const { wish } = app.game.s;
    this.sheet('初めからやり直す', (top) => {
      top += this.text(PAD + 4, top - 4, '今の人生は消えて、20 歳から始まる。時代と出来事は AI が作り直す。', { size: 17, wrap: IN - 8, color: T.soft }).height + 14;
      this.primary(PAD, top, IN, 56, '同じ夢で、世界を作り直す', () => app.begin(this, newSeed(), wish));
      this.button(PAD, top + 68, IN, 54, '夢から書き直す', () => app.start(this, newSeed()));
      return top + 132;
    });
  }
}

/** 期が変わったときの 1 画面。年齢の区切りと、次の時代 */
export class EraScreen extends Screen {
  constructor() { super('Era'); }
  draw() {
    const { c, s } = app.game, act = actOf(s.age), era = eraDef(c), word = app.db.acts[act - 1], look = LOOK.era;
    const intro = this.text(PAD + 4, 112, word.text, { size: 17, wrap: IN - 8, color: T.white });
    let y = 112 + intro.height + 16;
    const back = this.panel(0, -400, W, y + 400, { fill: C.head, r: 0 });
    this.body.sendToBack(back);
    this.text(PAD + 2, 14, String(s.age), { size: 76, num: true, color: T.headGold });
    this.text(PAD + 100, 62, '歳', { size: 28, bold: true, color: T.headGold });
    this.fit(W - PAD - 4, 58, word.title, 200, { size: 28, bold: true, align: 'right', color: T.white });
    // 前の期のまとめ
    if (act > 1) {
      const before = s.history.find((h) => h.age === s.age - ACT_YEARS - 1), v0 = before ? before.cash + before.assets - before.debt : START_CASH * MONEY;
      const now = s.cash + assetTotal(c) - debtTotal(c);
      this.panel(0, y, W, 64, { fill: C.headDeep, r: 0 });
      this.text(PAD + 4, y + 19, `${ACT_YEARS} 年で総資産`, { size: 17, bold: true, color: T.head });
      const n = this.text(W - PAD - 4, y + 10, signed(now - v0), { size: 20, num: true, align: 'right', color: headSign(now - v0) });
      this.text(n.x - n.width - 8, y + 6, num(now), { size: 32, num: true, align: 'right', color: T.white });
      y += 64;
    }
    // 最初の期は、AI が直した夢を見せる
    if (s.dream && act === 1) {
      const d = s.dream, names = d.pieces.map((id) => `「${app.game.db.asset.get(id)?.name ?? id}」`).join('');
      const goal = `${names ? `夢のかけら ${names}を集め、` : ''}30 代からの夢の出来事で ${num(d.price * s.price)} 万円を払うと、かなう`;
      const h0 = y;
      this.text(PAD + 4, y + 14, 'あなたの夢', { size: 17, bold: true, color: T.headGold });
      this.fit(PAD + 4, y + 38, d.name, IN - 8, { size: 30, bold: true, color: T.white });
      y += 84;
      y += this.text(PAD + 4, y, d.text, { size: 17, wrap: IN - 8, color: T.white }).height + 6;
      y += this.text(PAD + 4, y, goal, { size: 18, bold: true, wrap: IN - 8, color: T.headGold }).height + 16;
      const bg = this.panel(0, h0, W, y - h0, { fill: C.headDeep, r: 0 });
      this.body.moveTo(bg, 1);
    }
    const top = y;
    this.text(PAD + 4, y + 14, act > 1 ? '時代が変わる' : '最初の時代', { size: 17, bold: true, color: T.white });
    this.fit(PAD + 4, y + 36, `${era.id}の時代`, IN - 70, { size: 34, bold: true, color: T.white });
    this.icon(look.icon, W - PAD - 34, y + 52, 58, T.white, 1.8);
    const b2 = this.panel(0, top, W, 100, { fill: look.fill, r: 0 });
    this.body.moveTo(b2, 1);
    y += 116;
    y += this.text(PAD + 4, y, era.text, { size: 18, wrap: IN - 8 }).height + 6;
    y += this.text(PAD + 4, y, era.hint, { size: 18, bold: true, wrap: IN - 8, color: T.factor }).height + 16;
    y = numbers(this, y);
    this.frame(0, H - 88, y + 8);
    this.primary(PAD, H - 74, IN, 56, '始める', () => { app.eraShown(); app.go(this); });
    this.cameras.main.fadeIn(450, 15, 79, 74);
  }
}
