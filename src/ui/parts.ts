// いくつかの画面で使う部品：総資産のゲージ、お金の中身、資産の行と説明、出来事、遊び方
import type { AssetDef, Chip, ChipGroup, Holding, News } from '../engine/types.ts';
import { assetTotal, debtOf, debtTotal, defOf, goalTotal, isLocked, liquidTotal, pendingItems, pendingTotal } from '../engine/derive.ts';
import { num, short, signed } from '../engine/format.ts';
import { FOREVER } from '../engine/rules.ts';
import { goalTarget, holdLeft, reached } from '../engine/dream.ts';
import { sellRatio, wind } from '../engine/market.ts';
import { propText } from '../engine/describe.ts';
import { assetChips } from '../engine/outlook.ts';
import { app } from './app.ts';
import { inkWidth, type Screen } from './screen.ts';
import { C, LOOK, PAD, signColor, T, W } from './theme.ts';

/** 右端を right にそろえた小さな札。左端の x を返す */
export function badge(v: Screen, right: number, y: number, label: string, fill: number, color: string) {
  const t = v.text(right - 9, y + 2, label, { size: 15, bold: true, color, align: 'right' });
  v.panel(right - inkWidth(t) - 18, y, inkWidth(t) + 18, t.height + 4, { fill, r: 9 });
  t.parentContainer!.bringToTop(t);
  return right - inkWidth(t) - 18;
}
/** 濃い面に置く、ゴール（1 億円、または夢の額）までのゲージ。cash ＝ 緑、流動資産 ＝ 黄、非流動資産 ＝ 青。from：前の額から伸ばす。broke：今年、破産するおそれがある */
export function gauge(v: Screen, y: number, from?: number, broke = false, size = 34) {
  const { c } = app.game, w = W - PAD * 2, net = goalTotal(c), cash = Math.max(0, c.s.cash), liquid = liquidTotal(c), all = cash + assetTotal(c);
  const top = y + size + 10, h = 18;
  const name = v.text(PAD, y + size * 0.5 - 4, '総資産', { size: 16, bold: true, color: T.head });
  const n = v.text(PAD + inkWidth(name) + 10, y - 4, num(from ?? net), { size, num: true, color: net < 0 ? T.headBad : T.white });
  const unit = v.text(0, y + size * 0.5 - 4, '万円', { size: 16, bold: true, color: T.head });
  const place = () => { unit.setX(n.x + inkWidth(n) + 5); unit.setVisible(!broke || unit.x < 168); };
  place();
  if (broke) badge(v, W - PAD, y + 5, '今年、破産のおそれ', C.gold, T.text);
  else if (from === undefined) v.fit(W - PAD, y + size * 0.5 - 4, goalWord(), 176, { size: 16, bold: true, align: 'right', color: T.headGold });
  const g = v.add.graphics();
  v.put(g);
  const fill = (value: number) => {
    const full = w * Math.min(1, Math.max(0, value / goalTarget(c)));
    g.clear().fillStyle(0x000000, 0.28).fillRoundedRect(PAD, top, w, h, 9);
    let part = all;
    for (const [size, color] of [[assetTotal(c) - liquid, C.lock], [liquid, C.gold], [cash, C.cash]]) { // 長いほうから重ねる
      const pw = all > 0 ? (full * part) / all : 0;
      if (pw >= 1) g.fillStyle(color, 1).fillRoundedRect(PAD, top, pw, h, Math.min(9, pw / 2));
      part -= size;
    }
  };
  fill(from ?? net);
  if (from !== undefined && Math.abs(from - net) >= 1) v.tweens.addCounter({ from, to: net, duration: 900, ease: 'Cubic.easeOut', onUpdate: (t) => {
    if (!g.active) return;
    const now = t.getValue() ?? net;
    fill(now); n.setText(num(now)); place();
  } });
}

/** ゲージの右に出す、めざすもの */
function goalWord(): string {
  const { c } = app.game, d = c.s.dream;
  if (!d) return reached(c) ? '1 億円に届いた！' : 'めざせ 1 億円';
  const left = holdLeft(c);
  if (left !== null) return left ? `${d.name}　あと ${left} 年` : `${d.name}　かなった！`;
  return reached(c) ? `${d.name}　かなった！` : `めざせ ${d.name}`;
}

/** 同じ名前の行を 1 つにまとめる（ロットが分かれた資産の配当など） */
export function merged<X extends { label: string; amount: number }>(list: X[]) {
  const m = new Map<string, number>();
  for (const x of list) m.set(x.label, (m.get(x.label) ?? 0) + x.amount);
  return [...m].map(([label, amount]) => ({ label, amount }));
}
/** 総資産の中身を、ゲージと同じ色の印つきで並べる。下端の y を返す */
export function moneyRows(v: Screen, y: number, x: number, w: number): number {
  const { c } = app.game, liquid = liquidTotal(c), debt = debtTotal(c);
  const g = v.add.graphics();
  v.put(g);
  for (const [label, value, color] of [['cash', c.s.cash, C.cash], ['流動資産（いつでも売れる）', liquid, C.gold], ['非流動資産（ロック中）', assetTotal(c) - liquid, C.lock], ...(debt >= 1 ? [['借金', -debt, C.red] as const] : [])] as const) {
    g.fillStyle(color, 1).fillRoundedRect(x, y + 5, 16, 16, 5);
    y = v.row(y, label, num(value), value < 0 ? T.bad : T.text, { x: x + 26, w: w - 26, size: 18, leftColor: T.text }) + 1;
  }
  return y;
}
/** 総資産を押したとき：中身と、今年の cash の出入り */
export function openMoney(v: Screen) {
  const { c, s } = app.game, x = PAD + 4, w = W - PAD * 2 - 8;
  v.sheet('お金の中身', (top) => {
    let y = moneyRows(v, top, x, w) + 14;
    const items = merged([...s.ledger, ...pendingItems(c)]).sort((a, b) => b.amount - a.amount), sum = pendingTotal(c) + s.ledger.reduce((a, k) => a + k.amount, 0);
    y = v.row(y, '今年の cash の出入り', signed(sum), signColor(sum), { x, w, size: 19, leftColor: T.text }) + 2;
    for (const k of items) y = v.row(y, k.label, signed(k.amount), signColor(k.amount), { x, w });
    return y;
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
  return h.lockUntil >= FOREVER ? 'ずっと売れない' : `あと ${h.lockUntil - app.game.s.age} 年 売れない`;
}

const GROUP: [ChipGroup, string][] = [['income', '毎年の cash'], ['capital', '値動き'], ['rule', 'そのほか']];
/** 資産の札を、インカム・キャピタル・そのほか に分けて並べる。下端の y を返す */
export function groupedChips(v: Screen, x: number, y: number, w: number, list: Chip[]): number {
  for (const [g, name] of GROUP) {
    const part = list.filter((k) => k.group === g);
    if (!part.length) continue;
    v.text(x, y, name, { size: 15, color: T.mute });
    y += 26;
    y += v.chips(x, y, w, part, 16) + 12;
  }
  return y;
}

/** 中身を描いてから、後ろに板を敷く。fill は下端の y を返す。余白を足した下端の y を返す */
export function card(v: Screen, y: number, o: { fill?: number; stroke?: number; lw?: number; dashed?: boolean; tap?: () => void; pad?: number }, fill: (y: number) => number): number {
  const mark = v.add.zone(0, 0, 1, 1);
  v.put(mark);
  const box = mark.parentContainer!, at = box.getIndex(mark);
  const pad = o.pad ?? 14, end = fill(y + pad) + pad, back = v.panel(PAD, y, W - PAD * 2, end - y, { fill: C.panel, stroke: C.line, r: 18, ...o });
  box.moveTo(back, at);
  mark.destroy();
  if (o.tap) v.tap(PAD, y, W - PAD * 2, end - y, o.tap);
  return end;
}

/** 資産の名前。業界や年齢も付ける */
export function assetName(h: Holding): string {
  const d = defOf(app.game.c, h), ind = d.industries?.[String(h.props.industry)]?.name;
  return ind ? `${d.name}（${ind}）` : d.tags.includes('family') && typeof h.props.age === 'number' ? `${d.name}（${h.props.age}歳）` : d.name;
}
/** 説明のはじめの 1 文だけ */
export const brief = (d: AssetDef) => d.text.split('。')[0];

/** 資産 1 つを 1 行で。左に名前と一言、右に value。押すとくわしい説明。下端の y を返す */
export function assetRow(v: Screen, y: number, h: Holding, f: () => void): number {
  const { c } = app.game, d = defOf(c, h), tradable = d.class === 'tradable', locked = tradable && isLocked(c, h), debt = debtOf(c, h);
  // 売れないものは、毎年いくら入るか・出るかを出す
  const yearly = assetChips(c, d, h).filter((k) => k.group === 'income').map((k) => k.text).find((t) => t.startsWith('毎年'))?.replace('毎年 cash ', '') ?? '';
  const right = debt > 0 ? short(-debt) : tradable ? short(h.value) : yearly;
  const gust = tradable && !locked ? wind(c, h) : 0;
  const note = locked ? `🔒 ${h.lockReason ? `${h.lockReason}で` : ''}${lockText(h)}` : gust ? (gust > 0 ? '▲ 追い風' : '▼ 向かい風') : d.maturity_years ? `満期まで ${Math.max(0, d.maturity_years - h.heldYears)} 年` : propLine(h) || brief(d);
  return card(v, y, { tap: f, dashed: !tradable && !debt, stroke: locked ? C.lock : !tradable && !debt ? C.line2 : C.line, fill: locked ? C.lockBg : C.panel, pad: 11 }, (top) => {
    const n = v.text(W - PAD - 14, top + (tradable || debt ? 4 : 9), right, { size: tradable || debt ? 26 : 19, num: true, align: 'right', color: debt > 0 ? T.bad : tradable ? T.text : yearly.startsWith('−') ? T.bad : T.good });
    const room = W - PAD * 2 - 42 - inkWidth(n);
    v.fit(PAD + 14, top - 2, assetName(h), room, { size: 18, bold: true });
    v.text(PAD + 14, top + 23, note, { size: 15, bold: !!gust || locked, color: locked ? T.lock : gust > 0 ? T.good : gust < 0 ? T.bad : T.mute, wrap: room, max: 1 });
    return top + 46;
  }) + 8;
}

/** これまでの損得。下端の y を返す */
export function profitRows(v: Screen, y: number, h: Holding, x: number, w: number): number {
  const profit = h.value + h.net;
  for (const [l, n] of [['これまでの損得', profit], ['　配当・利子', h.income], ['　値上がり・値下がり', profit - h.income]] as [string, number][])
    y = v.row(y, l, signed(n), signColor(n), { x, w, size: l[0] === '　' ? 16 : 18, leftColor: l[0] === '　' ? T.soft : T.text });
  return y;
}
/** 資産の行を押したときの、くわしい説明。取引所の年は、会員などをやめられる */
export function openAsset(v: Screen, h: Holding) {
  const { game } = app, { c, s } = game;
  const d = defOf(c, h), tradable = d.class === 'tradable', x = PAD + 4, w = W - PAD * 2 - 8;
  const close = v.sheet(d.name, (top) => {
    let y = top;
    y += v.text(x, y, d.text, { size: 17, wrap: w, color: T.soft }).height + 10;
    const line = [propLine(h), tradable && isLocked(c, h) ? `🔒 ${lockText(h)}${h.lockReason ? `（${h.lockReason}）` : ''}` : ''].filter(Boolean).join('　');
    if (line) y += v.text(x, y, line, { size: 17, bold: true, wrap: w }).height + 12;
    y = groupedChips(v, x, y, w, assetChips(c, d, h)) + 4;
    if (tradable) y = profitRows(v, y, h, x, w);
    else if (h.net) y = v.row(y, 'これまでの収支', signed(h.net), signColor(h.net), { x, w, size: 18, leftColor: T.text });
    if (!d.quit && !d.surrender) return y;
    const back = d.surrender && isLocked(c, h) ? h.value * sellRatio(c, h) : 0;
    const insurance = d.tags.includes('insurance'), verb = insurance ? '解約' : 'やめる';
    if (s.phase !== 'market') return y + 8 + v.text(x, y + 8, `取引所の年に、ここから${verb === '解約' ? '解約できる' : 'やめられる'}`, { size: 16, color: T.mute }).height;
    v.button(PAD, y + 10, W - PAD * 2, 56, insurance ? `解約する${tradable ? `（${num(back || h.value)} が戻る）` : ''}` : 'やめる', () => {
      close();
      if (tradable) game.sell(h.uid, h.value); else game.quit(h.uid);
      app.save(); v.redraw();
    }, { stroke: C.red, color: T.bad });
    return y + 70;
  });
}

/** 今の時代に合うか合わないかの札。右端を right にそろえる。左端の x を返す */
export function windBadge(v: Screen, right: number, y: number, h: Holding): number {
  const n = wind(app.game.c, h);
  return n ? badge(v, right, y, n > 0 ? '▲ 追い風' : '▼ 向かい風', n > 0 ? C.goodBg : C.badBg, n > 0 ? T.good : T.bad) : right;
}

/** 選択肢のない出来事と、選んだ結果を 1 つずつ並べる。why：起きた理由と、札をぜんぶ出す。下端の y を返す */
export function newsList(v: Screen, y: number, list: News[], why = false): number {
  const x = PAD + 16, w = W - PAD * 2 - 32;
  for (const n of list) y = card(v, y, {}, (top) => {
    top += v.text(x, top - 2, n.title, { size: 19, bold: true, wrap: w }).height + 2;
    if (n.choice) { v.icon('check', x + 8, top + 12, 18, T.good, 3); top += v.text(x + 22, top, n.choice, { size: 16, bold: true, color: T.good, wrap: w - 22 }).height + 2; }
    top += v.text(x, top, n.text, { size: 16, wrap: w, color: T.soft }).height + 6;
    if (why && n.why) top += v.text(x, top, `理由：${n.why}`, { size: 15, wrap: w, color: T.factor }).height + 6;
    const chips = why ? n.chips : n.chips.filter((k) => k.tone !== 'plain'); // まとめでは、得と損だけ
    return top + (chips.length ? v.chips(x, top + 2, w, chips) + 2 : -4);
  }) + 10;
  return y;
}

const HELP: [string, number, string][] = [
  ['flag', LOOK.milestone.fill, '60 歳までに、自分で書いた夢をかなえる。早いほど高得点。'],
  ['chart', LOOK.work.fill, '道を 1 つ選ぶと 1 年進む。cash がたまったら「取引所」で投資しよう。'],
  ['swap', C.ink, '迷ったら「おまかせ」。今の時代に合う資産に入れ替える。'],
  ['clock', LOOK.era.fill, '10 年ごとに時代が変わる。「追い風」の資産が目じるし。'],
  ['alert', LOOK.trial.fill, 'cash が足りない年は、流動資産を自動で売る。それでも足りなければ破産。'],
]; // 1 ＝ 1 万円
export function openHelp(v: Screen) {
  app.sawHelp();
  const close = v.sheet('遊び方', (y) => {
    for (const [icon, fill, text] of HELP) {
      v.panel(PAD + 4, y + 3, 46, 46, { fill, r: 14 });
      v.icon(icon, PAD + 27, y + 26, 28, T.white);
      y += Math.max(64, v.text(PAD + 64, y, text, { size: 17, wrap: W - PAD * 2 - 68, line: 5 }).height + 14);
    }
    v.primary(PAD, y + 4, W - PAD * 2, 56, 'わかった', () => close());
    return y + 62;
  });
}
