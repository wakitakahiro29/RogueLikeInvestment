import {
  bankLimit, bankRate, cardLimit, cardRate, debtOf, defOf, exposures, flagPaused, isLocked, levelPayment, liquidTotal, loansOf, loanBalance, pendingTotal, shortage, yearlyIncome, yieldRate,
} from '../engine/derive.ts';
import { num, pct, short } from '../engine/format.ts';
import { loanRoom, sellRatio, shopPrice, wind, type LoanKind } from '../engine/market.ts';
import { assetChips, exposureText, sample } from '../engine/outlook.ts';
import { FACTOR_NAMES, LOAN_YEARS, MANAGED } from '../engine/rules.ts';
import { diceOf } from '../engine/settlement.ts';
import { setting, stat } from '../engine/stats.ts';
import { app } from './app.ts';
import { HEAD, header } from './header.ts';
import { groupedChips, lockText, newsList, windBadge } from './parts.ts';
import { inkWidth, Screen } from './screen.ts';
import { C, H, PAD, signColor, T, W } from './theme.ts';

type Tab = 'buy' | 'sell' | 'loan' | 'shop';
/** 額を動かす幅（cash）。長く押すと、10・100・1,000 と大きくなる */
const STEP = 10;
const TOP = HEAD + 46, FOOT = H - 148;

export class MarketScreen extends Screen {
  private tab: Tab = 'buy';
  private pick: string | null = null; // 資産の id、または持っている資産の uid
  private amount = 0;
  private year = 0;
  private warned = false;
  constructor() { super('Market'); }

  private select(tab: Tab, pick: string | null, amount = 0) {
    this.tab = tab;
    this.pick = pick;
    this.amount = amount;
    this.redraw();
  }
  private act(f: () => unknown) {
    f();
    app.save();
    this.warned = false;
    this.select(this.tab, this.pick);
  }
  /** 選んだ額を売ったとき、今年入る cash */
  private sellMove(): number {
    const { c, s } = app.game;
    const h = s.holdings.find((x) => String(x.uid) === this.pick);
    return h ? this.amount * sellRatio(c, h) : 0;
  }
  /** 今の操作で動かせる最大の額 */
  private limit(): number {
    const { c, s } = app.game;
    if (!this.pick) return 0;
    if (this.tab === 'buy') return app.db.asset.get(this.pick)?.class === 'tradable' ? Math.max(0, s.cash) : 0;
    if (this.tab === 'shop') return app.db.asset.get(this.pick)?.class === 'tradable' && s.cash >= shopPrice(c, this.pick) ? s.cash : 0;
    if (this.tab === 'sell') { const h = s.holdings.find((x) => String(x.uid) === this.pick); return h && sellRatio(c, h) > 0 ? h.value : 0; }
    return loanRoom(c, this.pick as LoanKind);
  }

  draw() {
    const { game } = app;
    const { c, s } = game;
    const key = s.seed * 100 + s.age, goods: Tab = game.rich ? 'shop' : 'buy';
    if (this.year !== key) { this.year = key; this.tab = s.cash + pendingTotal(c) < 0 && s.holdings.some((h) => sellRatio(c, h) > 0) ? 'sell' : goods; this.pick = null; this.amount = 0; this.warned = false; }
    if (this.tab === 'buy' && (!this.pick || !s.candidates.includes(this.pick))) this.pick = s.candidates[0] ?? null;
    const sellable = s.holdings.filter((h) => defOf(c, h).class === 'tradable' && h.value > 0).sort((a, b) => b.value - a.value);
    if (this.tab === 'sell' && !sellable.some((h) => String(h.uid) === this.pick)) this.pick = sellable.length ? String(sellable[0].uid) : null;
    if (this.tab === 'loan' && this.pick !== 'card') this.pick = 'bank';
    const shop = s.shop ?? [];
    if (this.tab === 'shop' && !shop.includes(this.pick ?? '')) { this.pick = shop[0] ?? null; this.amount = 0; }
    const max = this.limit();
    this.amount = Math.min(this.amount, max);

    const end = this.tab === 'buy' ? this.buyList() : this.tab === 'sell' ? this.sellList(sellable) : this.tab === 'loan' ? this.loanList() : this.shopList(shop);
    this.frame(TOP, FOOT, end);

    header(this, game.rich ? `${s.age}歳 富裕層` : `${s.age}歳 取引所`, this.tab === 'sell' ? this.sellMove() : this.tab === 'loan' ? this.amount : -this.amount, this.liquidMove());
    const w = game.rich ? (W - PAD * 2 - 12) / 3 : 74, tabs: [Tab, string][] = [[goods, '買う'], ['sell', '売る'], ['loan', '借金']];
    tabs.forEach(([t, name], i) => this.button(PAD + i * (w + 6), HEAD + 2, w, 38, name, () => this.select(t, null), t === this.tab ? { fill: C.goldDeep, stroke: C.gold, color: T.gold, size: 14 } : { size: 14 }));
    const x = PAD + 3 * (w + 6);
    if (!game.rich) this.primary(x, HEAD + 2, W - PAD - x, 38, 'おまかせ', () => this.openSuggest(), { size: 14, r: 12 });
    this.footer(max);
  }
  /** 選んだ額を動かしたとき、流動資産がいくら動くか */
  private liquidMove(): number {
    const { c, s } = app.game;
    if (this.tab === 'loan') return 0;
    if (this.tab === 'sell') { const h = s.holdings.find((x) => String(x.uid) === this.pick); return h && !isLocked(c, h) ? -this.amount : 0; }
    const d = app.db.asset.get(this.pick ?? '');
    return d?.class === 'tradable' && !d.lock_on_acquire ? this.amount : 0;
  }
  /** おまかせ：何を売って何を買うかを見せてから、まとめて動かす */
  private openSuggest() {
    const { game } = app, x = game.suggest(), none = !x.sell.length && !x.buy.length;
    const close = this.sheet('おまかせ', none ? 240 : 250 + (x.sell.length + x.buy.length) * 24 + (x.sell.length ? 34 : 0) + (x.buy.length ? 34 : 0), (top) => {
      const w = W - PAD * 2;
      let y = top;
      y += this.text(PAD, y, none ? '今は、入れ替えるものがない。ここにない追い風の資産は、次の取引所を待とう。' : '向かい風の資産を売り、追い風の資産を同じ額ずつ買う。1 年分の生活費は cash で残す。', { size: 13, wrap: w, color: T.soft }).height + 12;
      const part = (title: string, color: string, list: [string, number][]) => {
        if (!list.length) return;
        this.text(PAD, y, title, { size: 13, bold: true, color });
        y += 24;
        for (const [name, n] of list) y = this.row(y, name, num(n), T.text, { x: PAD, w, size: 15, leftColor: T.text }) + 1;
        y += 10;
      };
      part('売る', T.bad, x.sell.map((h) => [defOf(game.c, h).name, h.value]));
      part('買う', T.good, x.buy.map((b) => [app.db.asset.get(b.id)!.name, b.amount]));
      if (!none) this.primary(PAD, H - 72, w, 54, 'この内容で入れ替える', () => { close(); this.act(() => game.applySuggestion()); });
    });
  }
  /** 今年の出来事（選んだ結果など）。押すと全部見える。高さを返す */
  private notes(y: number): number {
    const { notes } = app.game.s;
    if (!notes.length) return 0;
    this.panel(PAD, y, W - PAD * 2, 34, { fill: C.eraBg });
    this.fit(PAD + 12, y + 7, `今年の出来事：${notes.map((n) => n.title).join('、')}`, W - PAD * 2 - 44, { size: 13, color: T.era });
    this.text(W - PAD - 12, y + 6, '›', { size: 15, align: 'right', color: T.era });
    this.tap(PAD, y, W - PAD * 2, 34, () => this.sheet('今年の出来事', Math.min(H - 40, 120 + notes.length * 150), (top) => newsList(this, top, notes)));
    return 42;
  }

  private tile(y: number, h: number, on: boolean, f: () => void, fill: number = C.panel) {
    this.panel(PAD, y, W - PAD * 2, h, { fill, stroke: on ? C.gold : C.line, lw: 2, r: 16 });
    this.tap(PAD, y, W - PAD * 2, h, f);
  }
  private buyList(): number {
    const { game } = app;
    const { c, s } = game;
    let y = TOP + 4;
    y += this.notes(y);
    const note = setting<'keiki'>(c, 'preview_factor');
    if (note) {
      this.panel(PAD, y, W - PAD * 2, 30, { fill: C.skillBg });
      this.text(PAD + 12, y + 5, `新聞：今年の${FACTOR_NAMES[note]}の 2d6 の目は ${diceOf(c)}（大きいほど良い）`, { size: 12, color: T.good });
      y += 38;
    }
    for (const id of s.candidates) {
      const d = app.db.asset.get(id)!;
      const owned = s.holdings.filter((h) => h.id === id).reduce((a, h) => a + h.value, 0);
      const head = this.text(PAD + 14, y + 9, d.name, { size: 16, bold: true });
      const t1 = this.text(PAD + 14, y + 36, d.text, { size: 12, color: T.soft, wrap: W - PAD * 2 - 28 });
      const from = this.body.length;
      const h = 42 + t1.height + groupedChips(this, PAD + 14, y + 46 + t1.height, W - PAD * 2 - 28, assetChips(c, d)) + 10;
      const marks = this.body.list.slice(from);
      this.tile(y, h, this.pick === id, () => this.select('buy', id, id === this.pick ? this.amount : 0));
      for (const t of [head, t1, ...marks]) this.body.bringToTop(t as typeof head);
      const left = d.class === 'tradable' ? windBadge(this, W - PAD - 10, y + 10, sample(c, d)) : W - PAD - 10;
      if (owned > 0) this.text(left - 6, y + 12, `持っている ${short(owned)}`, { size: 12, color: T.gold, align: 'right' });
      y += h + 8;
    }
    this.text(PAD, y + 2, '景気×2 ＝ 景気が ＋1% 動くと value が ＋2%', { size: 11, color: T.mute });
    return y + 26;
  }
  private sellList(list: typeof app.game.s.holdings): number {
    const { c } = app.game;
    let y = TOP + 4;
    if (!list.length) { this.text(W / 2, y + 60, '売れる資産はまだない', { size: 14, color: T.mute, align: 'center' }); return y; }
    for (const h of list) {
      const d = defOf(c, h), locked = isLocked(c, h), ratio = sellRatio(c, h);
      this.tile(y, 60, this.pick === String(h.uid), () => this.select('sell', String(h.uid)), locked ? C.lockBg : C.panel);
      const nameW = inkWidth(this.fit(PAD + 14, y + 8, d.name, 150, { size: 15, bold: true })), gust = wind(c, h);
      if (gust) this.text(PAD + 22 + nameW, y + 10, gust > 0 ? '▲ 追い風' : '▼ 向かい風', { size: 12, bold: true, color: gust > 0 ? T.good : T.bad });
      const note = locked ? `${lockText(h)}${ratio > 0 ? `　value の ${Math.round(ratio * 100)}% で売れる` : ''}` : [...(yieldRate(c, h) > 0 ? [`インカム ${pct(yieldRate(c, h))}`] : []), ...exposureText(exposures(c, h))].join('　') || '値段は動かない';
      this.fit(PAD + 14, y + 34, note, 220, { size: 11, color: locked ? T.lock : T.mute });
      this.text(W - PAD - 14, y + 6, short(h.value), { size: 20, num: true, color: locked ? T.mute : T.gold, align: 'right' });
      const profit = h.value + h.net;
      this.text(W - PAD - 14, y + 35, `損得 ${profit >= 0 ? '＋' : ''}${short(profit)}`, { size: 11, color: signColor(profit), align: 'right' });
      y += 68;
    }
    return y;
  }
  private loanList(): number {
    const { game } = app;
    const { c, s } = game;
    let y = TOP + 4;
    const mult = Math.round(stat(c, 'loan_limit_mult', 1) * 100) / 100;
    const lend = (k: LoanKind) => this.pick === k ? this.amount : 0;
    const kinds: [LoanKind, string, string[], number][] = [
      ['bank', '銀行ローン', [`枠 ${num(bankLimit(c))}（${mult === 1 ? '毎年の収入 1 年分' : `毎年の収入 ${num(yearlyIncome(c))} の ${mult} 倍`}）`, lend('bank') ? `来年から ${LOAN_YEARS.bank} 年、毎年 約 ${num(levelPayment(lend('bank'), bankRate(c), LOAN_YEARS.bank))} 返す` : `来年から ${LOAN_YEARS.bank} 年かけて、毎年同じくらいの額を返す`], bankRate(c)],
      ['card', 'カードローン', [`枠 ${num(cardLimit(c))}（だれでも借りられる）`, lend('card') ? `毎年 利子 ${num(lend('card') * cardRate(c))}、${s.age + LOAN_YEARS.card} 歳で ${num(lend('card'))} を一括で返す` : `${LOAN_YEARS.card} 年後に一括で返す。それまで毎年、利子だけ払う`], cardRate(c)],
    ];
    for (const [kind, name, note, rate] of kinds) {
      if (kind === 'card') for (const l of loansOf(c, MANAGED.card)) note.push(`${s.age + Number(l.props.years_left) - (l.heldYears ? 1 : 0)} 歳で ${num(debtOf(c, l))} を一括で返す（借りている分）`);
      const h = 76 + note.length * 20;
      this.tile(y, h, this.pick === kind, () => this.select('loan', kind));
      this.text(PAD + 14, y + 10, name, { size: 16, bold: true });
      this.text(W - PAD - 14, y + 12, `金利 ${pct(rate).replace('＋', '')}`, { size: 13, color: T.soft, align: 'right' });
      note.forEach((t, i) => this.fit(PAD + 14, y + 38 + i * 20, t, W - PAD * 2 - 28, { size: 12, color: T.mute }));
      this.text(PAD + 14, y + h - 32, `今の借金 ${num(loanBalance(c, MANAGED[kind]))}　あと ${num(loanRoom(c, kind))} 借りられる`, { size: 13 });
      y += h + 8;
    }
    if (stat(c, 'auto_invest_salary_ratio', 0) > 0) {
      const choices = game.autoInvestChoices(), now = flagPaused(c) ? null : s.autoInvestTarget;
      this.text(PAD, y + 4, '積立先（毎年 salary から自動で買う）', { size: 13, bold: true });
      y += 30;
      for (const id of [...choices, null]) {
        const on = id === now;
        this.button(PAD, y, W - PAD * 2, 40, id ? app.db.asset.get(id)!.name : '積立を止める', () => this.act(() => game.setAutoInvest(id)), on ? { fill: C.goldDeep, stroke: C.gold, color: T.gold, size: 13 } : { size: 13 });
        y += 46;
      }
    }
    return y;
  }

  /** 富裕層マーケット：大金で買うスキルと資産 */
  private shopList(list: string[]): number {
    const { c, s } = app.game;
    let y = TOP + 4;
    y += this.notes(y);
    y += this.text(PAD, y, '富裕層だけの品ぞろえ。ふつうの資産は、今年は買えない', { size: 12, color: T.mute }).height + 6;
    if (!list.length) { this.text(W / 2, y + 60, 'もう買えるものはない', { size: 14, color: T.mute, align: 'center' }); return y; }
    for (const id of list) {
      const k = app.db.skill.get(id), d = app.db.asset.get(id), price = shopPrice(c, id), ok = s.cash >= price;
      const n = this.text(W - PAD - 14, y + 8, `${num(price)}${d?.class === 'tradable' ? ' から' : ''}`, { size: 18, num: true, align: 'right', color: ok ? T.gold : T.mute });
      const head = this.fit(PAD + 14, y + 9, (k ?? d)!.name, W - PAD * 2 - 40 - inkWidth(n), { size: 16, bold: true, color: k ? T.good : T.text });
      const t1 = this.text(PAD + 14, y + 36, `${k ? 'スキル：' : '資産：'}${(k ?? d)!.text}`, { size: 13, color: T.soft, wrap: W - PAD * 2 - 28 });
      const from = this.body.length;
      const h = 46 + t1.height + (d ? groupedChips(this, PAD + 14, y + 44 + t1.height, W - PAD * 2 - 28, assetChips(c, d)) + 4 : 0);
      const marks = this.body.list.slice(from);
      this.tile(y, h, this.pick === id, () => this.select('shop', id, id === this.pick ? this.amount : d?.class === 'tradable' && ok ? price : 0), k ? C.skillBg : C.panel);
      for (const t of [n, head, t1, ...marks]) this.body.bringToTop(t as typeof head);
      y += h + 8;
    }
    return y;
  }

  private footer(max: number) {
    const { game } = app;
    const { c, s } = game;
    const free = this.tab === 'buy' && !!this.pick && app.db.asset.get(this.pick)!.class !== 'tradable';
    const y = FOOT + 4;
    this.panel(PAD, y, W - PAD * 2, 72, { fill: C.well, r: 16 });
    const lot = this.tab === 'shop' && max > 0; // 額を選べる特別な資産
    if (this.tab === 'shop' && !lot) {
      const lack = this.pick ? shopPrice(c, this.pick) - s.cash : 0, liquid = liquidTotal(c);
      this.text(W / 2, y + 11, !this.pick ? '' : lack <= 0 ? `cash ${num(s.cash)} から払う` : `cash があと ${num(Math.ceil(lack))} 足りない`, { size: 15, bold: true, align: 'center', color: lack <= 0 ? T.good : T.soft });
      if (lack > 0) this.text(W / 2, y + 40, liquid >= lack ? '「売る」で流動資産を cash にすれば買える' : `流動資産 ${num(liquid)} を全部売っても届かない`, { size: 12, align: 'center', color: T.mute });
    } else if (free) this.text(W / 2, y + 11, '買う値段はかからない。\n毎年の払いが増える。', { size: 14, color: T.soft, align: 'center' });
    else {
      const low = this.tab === 'shop' && this.pick ? shopPrice(c, this.pick) : 0;
      const move = (dir: 1 | -1) => (n: number) => {
        const unit = Math.min(STEP * 10 ** Math.floor(n / 10), Math.max(STEP, 10 ** Math.floor(Math.log10(Math.max(1, max / 5)))));
        const k = this.amount / unit + dir * 1e-6;
        const next = (dir > 0 ? Math.floor(k) + 1 : Math.ceil(k) - 1) * unit;
        this.amount = Math.max(low, Math.min(max, next)); // 最後の端数だけは、全部まで届くようにする
        this.redraw();
      };
      this.holdButton(PAD + 10, y + 10, 76, 52, `−${STEP}`, move(-1), { size: 18, disabled: max <= 0 });
      this.holdButton(W - PAD - 86, y + 10, 76, 52, `＋${STEP}`, move(1), { size: 18, disabled: max <= 0 });
      this.fit(W / 2, y + 8, num(this.amount), 170, { size: 30, num: true, color: T.gold, align: 'center' });
      this.text(W / 2, y + 48, `今の cash ${num(s.cash)}`, { size: 12, color: T.soft, align: 'center' });
    }
    const by = H - 64, half = (W - PAD * 2 - 10) / 2;
    const lack = shortage(c).broke, broke = lack > 0;
    this.primary(PAD, by, half, 52, broke && this.warned ? 'それでも決算へ' : '決算へ', () => {
      if (broke && !this.warned) { this.warned = true; this.redraw(); this.toast(`全部売っても ${num(lack)} 足りず、破産する`); return; }
      game.settle();
      app.go(this);
    }, broke ? { fill: C.red, color: T.text } : {});
    // 「決算へ」と見分けられるように、売り買いは枠だけの金色
    const act = (label: string, f: () => void, o: { disabled?: boolean } = {}) => this.button(PAD + half + 10, by, half, 52, label, f, { fill: C.goldDeep, stroke: C.gold, lw: 2, color: T.gold, size: 16, ...o });
    const amt = num(this.amount), none = this.amount < 0.5;
    if (this.tab === 'shop') {
      const id = this.pick;
      const price = id ? shopPrice(c, id) : 0, low = lot && this.amount < price - 0.5;
      act( low ? `${num(price)} から` : lot ? `${amt} 買う` : '買う', () => this.act(() => game.buyShop(id!, this.amount)), { disabled: !id || s.cash < price || low });
    } else if (this.tab === 'buy') {
      const id = this.pick;
      if (free) act( '加入する', () => this.act(() => game.buy(id!, 0)));
      else act( none ? 'いくら？' : `${amt} 買う`, () => this.act(() => game.buy(id!, this.amount)), { disabled: none || !id });
    } else if (this.tab === 'sell') {
      const h = s.holdings.find((v) => String(v.uid) === this.pick);
      act( none ? 'いくら？' : `${amt} 売る`, () => this.act(() => game.sell(h!.uid, this.amount)), { disabled: none || !h });
    } else {
      act( none ? 'いくら？' : `${amt} 借りる`, () => this.act(() => game.borrow(this.pick as LoanKind, this.amount)), { disabled: none });
    }
  }
  private toast(msg: string) {
    const keep = this.layer;
    const box = this.add.container(0, 0);
    this.layer = box;
    this.panel(PAD, FOOT - 52, W - PAD * 2, 44, { fill: C.red });
    this.fit(W / 2, FOOT - 41, msg, W - PAD * 2 - 20, { size: 14, bold: true, align: 'center' });
    this.layer = keep;
    this.tweens.add({ targets: box, alpha: 0, delay: 2600, duration: 400, onComplete: () => box.destroy() });
  }
}
