// いくつかの画面で使う部品：年齢の見出し、今年の cash の内訳、資産の card
import type { Chip, ChipGroup, Holding } from '../engine/types.ts';
import { debtOf, defOf, isLocked, pendingItems, pendingTotal } from '../engine/derive.ts';
import { num, short, signed } from '../engine/format.ts';
import { FOREVER } from '../engine/rules.ts';
import { sellRatio } from '../engine/market.ts';
import { propText } from '../engine/describe.ts';
import { assetChips } from '../engine/outlook.ts';
import { app } from './app.ts';
import { inkWidth, type Screen } from './screen.ts';
import { C, H, PAD, signColor, T, toneBg, toneText, W } from './theme.ts';

export function badge(v: Screen, right: number, y: number, label: string, fill: number, color: string) {
  const t = v.text(right - 10, y + 2, label, { size: 12, bold: true, color, align: 'right' });
  v.panel(right - inkWidth(t) - 20, y, inkWidth(t) + 20, t.height + 4, { fill, r: 99 });
  t.parentContainer!.bringToTop(t);
  return right - inkWidth(t) - 20;
}
/** 左端をそろえて置く印 */
export function leftBadge(v: Screen, x: number, y: number, label: string, fill: number, color: string) {
  const t = v.text(x + 10, y + 2, label, { size: 12, bold: true, color });
  v.panel(x, y, inkWidth(t) + 20, t.height + 4, { fill, r: 99 });
  t.parentContainer!.bringToTop(t);
}
export const BAR_H = 44;
/** 今年の決算のキャッシュフロー。押すと内訳。足りないときだけ、足りない額を出す */
export function pendingBar(v: Screen, y: number, move = 0) {
  const { c, s } = app.game;
  const flow = Math.round(pendingTotal(c)), after = s.cash + move + pendingTotal(c), broke = after < 0;
  v.panel(PAD, y, W - PAD * 2, BAR_H, { fill: broke ? C.badBg : C.panel });
  const n = v.text(W - PAD - 12, y + 9, `${signed(flow)} ›`, { size: 18, num: true, align: 'right', color: signColor(flow) });
  v.fit(PAD + 12, y + (broke ? 5 : 12), '今年の決算のキャッシュフロー予定', W - PAD * 2 - 36 - inkWidth(n), { size: 13, color: T.soft });
  if (broke) v.text(PAD + 12, y + 24, `このままだと cash が ${num(Math.ceil(-after))} 足りず、破産する`, { size: 11, bold: true, color: T.bad });
  v.tap(PAD, y, W - PAD * 2, BAR_H, () => openBreakdown(v));
}
/** 同じ名前の行を 1 つにまとめる（ロットが分かれた資産の配当など） */
export function merged<X extends { label: string; amount: number }>(list: X[]) {
  const m = new Map<string, number>();
  for (const x of list) m.set(x.label, (m.get(x.label) ?? 0) + x.amount);
  return [...m].map(([label, amount]) => ({ label, amount }));
}
export function openBreakdown(v: Screen) {
  const { c, s } = app.game;
  const items = merged(pendingItems(c)), done = merged(s.ledger);
  const size = items.length + done.length > 22 ? 11 : 13;
  const rowH = size + 8;
  const height = Math.min(H - 20, 170 + (items.length + done.length) * rowH + (done.length ? 30 : 0));
  v.sheet('今年のキャッシュフロー', height, (top) => {
    let y = top;
    const line = (l: string, n: number) => { y = v.row(y, l, signed(n), signColor(n), { x: PAD, w: W - PAD * 2, size }); };
    if (done.length) { v.text(PAD, y, 'event と売り買い', { size: 12, color: T.gold }); y += 22; done.forEach((x) => line(x.label, x.amount)); y += 8; }
    v.text(PAD, y, '決算', { size: 12, color: T.gold }); y += 22;
    items.forEach((x) => line(x.label, x.amount));
    line('合計', pendingTotal(c));
  });
}

/** 画面に出すプロパティ。「学力 3　体力 2」 */
export function propLine(h: Holding): string {
  const def = defOf(app.game.c, h);
  return Object.entries(h.props)
    .filter(([k]) => app.db.propLabels[k] && !(k === 'industry' && def.industries) && !(k === 'age' && def.class === 'non_tradable'))
    .map(([k, x]) => `${app.db.propLabels[k]} ${propText(app.game.c, k, x)}`).join('　');
}
export function lockText(h: Holding): string {
  return h.lockUntil >= FOREVER ? '🔒 ずっと' : `🔒 あと ${h.lockUntil - app.game.s.age} 年`;
}

const GROUP: [ChipGroup, string, string][] = [['income', 'インカム', '毎年の cash'], ['capital', 'キャピタル', '値動き'], ['rule', 'そのほか', '']];
/** 資産の札を、インカム・キャピタル・そのほか に分けて並べる。使った高さを返す */
export function groupedChips(v: Screen, x: number, y: number, w: number, list: Chip[]): number {
  const top = y, side = 66;
  for (const [g, name, sub] of GROUP) {
    const part = list.filter((k) => k.group === g);
    if (!part.length) continue;
    v.text(x, y - 1, name, { size: 11, bold: true, color: T.soft });
    if (sub) v.text(x, y + 13, sub, { size: 9, color: T.mute });
    y += Math.max(sub ? 26 : 0, v.chips(x + side, y, w - side, part)) + 7;
  }
  return y - top;
}

export const CARD_H = 204;
export function assetCard(v: Screen, h: Holding, x: number, y: number, w: number) {
  const { c } = app.game;
  const d = defOf(c, h);
  const tradable = d.class === 'tradable', locked = tradable && isLocked(c, h), family = d.tags.includes('family');
  v.panel(x, y, w, CARD_H, {
    r: 14, fill: locked ? C.lockBg : family ? C.family : C.panel,
    stroke: locked ? C.lock : family ? C.familyLine : tradable ? C.line : C.line2, lw: locked ? 2 : 1, dashed: !tradable,
  });
  const ind = d.industries?.[String(h.props.industry)]?.name;
  const name = ind ? `${d.name}（${ind}）` : family && typeof h.props.age === 'number' ? `${d.name}（${h.props.age}歳）` : d.name;
  v.fit(x + 10, y + 7, name, w - 20, { size: 15, bold: true });
  let line = propLine(h);
  if (d.maturity_years) line = `満期まで ${Math.max(0, d.maturity_years - h.heldYears)} 年`;
  if (locked && h.lockReason) line = `${h.lockReason}で売れない`;
  const note = line ? v.text(x + 10, y + 31, line, { size: 13, color: locked ? T.lock : T.soft, wrap: w - 20, max: 2, line: 1 }) : null;
  // 下の段：value か借金の残りと、ロックの年数。どちらもなければ、性質に使う
  const debt = debtOf(c, h), foot = tradable || debt > 0;
  const top = y + 34 + (note ? note.height : 0), end = y + CARD_H - (foot ? 42 : 8);
  // 狭いので、キャピタルはファクターだけ。入りきらない分は、押すと全部見える
  const all = assetChips(c, d, h).filter((k) => k.group !== 'capital' || k.tone === 'factor');
  let gy = top;
  for (const k of all) {
    const t = v.text(x + 16, gy + 2, k.text.replace(/（(毎年.+)）$/, '\n$1'), { size: 14, line: 2, color: toneText(k.tone), wrap: w - 32 });
    if (gy + t.height + 4 > end) { t.destroy(); break; }
    v.panel(x + 8, gy, Math.min(w - 16, inkWidth(t) + 16), t.height + 4, { fill: toneBg(k.tone), r: 8 });
    t.parentContainer!.bringToTop(t);
    gy += t.height + 8;
  }
  if (gy === top) v.text(x + 10, top, d.text, { size: 13, color: family ? T.family : T.soft, wrap: w - 20, max: foot ? 5 : 7, line: 2 });

  if (debt > 0) v.text(x + 10, y + CARD_H - 31, '残り', { size: 12, color: T.mute });
  const lock = locked ? v.text(x + w - 10, y + CARD_H - 27, lockText(h), { size: 12, bold: true, color: T.lock, align: 'right' }) : null;
  if (foot) v.fit(x + (debt > 0 ? 40 : 10), y + CARD_H - 38, short(debt > 0 ? debt : h.value), w - 20 - (debt > 0 ? 30 : 0) - (lock ? inkWidth(lock) + 6 : 0), { size: 24, num: true, color: debt > 0 ? T.bad : locked ? T.mute : T.gold });
  v.tap(x, y, w, CARD_H, () => openAsset(v, h));
}

/** 資産の card を押したときの、くわしい説明。Market の間は、会員などをやめられる */
export function openAsset(v: Screen, h: Holding) {
  const { game } = app;
  const { c, s } = game;
  const d = defOf(c, h), tradable = d.class === 'tradable', w = W - PAD * 2;
  const close = v.sheet(d.name, tradable ? (d.surrender ? 540 : 470) : d.quit ? 390 : 330, (top) => {
    let y = top;
    y += v.text(PAD, y, d.text, { size: 14, wrap: w, color: T.soft }).height + 10;
    const line = [propLine(h), tradable && isLocked(c, h) ? `${lockText(h)}${h.lockReason ? `（${h.lockReason}）` : ''}` : ''].filter(Boolean).join('　');
    if (line) y += v.text(PAD, y, line, { size: 13, wrap: w, color: T.text }).height + 10;
    y += groupedChips(v, PAD, y, w, assetChips(c, d, h)) + 6;
    const profit = h.value + h.net;
    const row = (l: string, n: number, color = signColor(n)) => { y = v.row(y, l, signed(n), color, { x: PAD, w, size: 14 }); };
    if (tradable) {
      v.text(PAD, y, 'これまでの損得', { size: 12, bold: true, color: T.gold });
      y += 22;
      row('インカム（配当・利子・毎年の cash）', h.income);
      row('キャピタルゲイン（値上がり・値下がり）', profit - h.income);
      row('合計', profit);
    } else if (h.net) row('これまでの収支', h.net);
    const back = d.surrender && isLocked(c, h) ? h.value * sellRatio(c, h) : 0;
    if (!d.quit && !d.surrender) return;
    const insurance = d.tags.includes('insurance'), verb = insurance ? '解約' : 'やめる';
    if (s.phase === 'market') v.button(PAD, H - 66, w, 50, insurance ? `解約する${tradable ? `（${num(back || h.value)} が戻る）` : ''}` : `${d.name}をやめる`, () => {
      close();
      if (tradable) game.sell(h.uid, h.value); else game.quit(h.uid);
      app.save(); v.redraw();
    }, { stroke: C.red, color: T.badSoft });
    else v.text(W / 2, H - 46, `Market の間に、ここから${verb === '解約' ? '解約できる' : 'やめられる'}`, { size: 12, align: 'center', color: T.mute });
  });
}
