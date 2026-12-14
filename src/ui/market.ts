import {
  bankLimit, bankRate, cardRate, debtOf, defOf, flagPaused, isLocked, levelPayment, liquidTotal, loansOf, loanBalance, pendingTotal, shortage, yearlyIncome,
} from '../engine/derive.ts';
import { num, pct, short } from '../engine/format.ts';
import { loanRoom, sellRatio, shopPrice, wind, type LoanKind } from '../engine/market.ts';
import { assetChips, sample } from '../engine/outlook.ts';
import { FACTOR_NAMES, LOAN_YEARS, MANAGED } from '../engine/rules.ts';
import { rollFactors } from '../engine/settlement.ts';
import { setting, stat } from '../engine/stats.ts';
import type { Holding } from '../engine/types.ts';
import { app } from './app.ts';
import { HEAD, header, risky } from './header.ts';
import { assetName, assetRow, brief, card, groupedChips, lockText, newsList, profitRows, windBadge } from './parts.ts';
import { inkWidth, Screen } from './screen.ts';
import { C, H, PAD, T, W } from './theme.ts';

type Tab = 'buy' | 'sell' | 'loan' | 'shop';
/** 額を動かす幅（cash）。長く押すと、10・100・1,000 と大きくなる */
const STEP = 10;
const TOP = HEAD + 66, FOOT = H - 112, IN = W - PAD * 2, X = PAD + 4, WIDE = IN - 8;

/** 取引所。一覧は名前と一言だけ。1 つ押すと、くわしい説明と「いくら？」の板が開く */
export class MarketScreen extends Screen {
  private tab: Tab = 'buy';
  private pick: string | null = null; // 開いている板：資産の id、持っている資産の uid、借金の種類
  private amount = 0;
  private year = 0;
  private warned = false;
  constructor() { super('Market'); }

  private open(tab: Tab, pick: string | null, amount = 0) {
    this.tab = tab;
    this.pick = pick;
    this.amount = amount;
    this.redraw();
  }
  private act(f: () => unknown, msg: string) {
    f();
    app.save();
    this.warned = false;
    this.toast(msg);
    this.open(this.tab, null);
  }
  private held(): Holding | undefined { return app.game.s.holdings.find((x) => String(x.uid) === this.pick); }
  /** 今の操作で動かせる最大の額 */
  private limit(): number {
    const { c, s } = app.game, d = app.game.db.asset.get(this.pick ?? '');
    if (!this.pick) return 0;
    if (this.tab === 'buy') return d?.class === 'tradable' ? Math.max(0, s.cash) : 0;
    if (this.tab === 'shop') return d?.class === 'tradable' && s.cash >= shopPrice(c, this.pick) ? s.cash : 0;
    if (this.tab === 'sell') { const h = this.held(); return h && sellRatio(c, h) > 0 ? h.value : 0; }
    return loanRoom(c, this.pick as LoanKind);
  }
  /** 選んだ額を動かしたとき、今年の cash と流動資産がいくら動くか */
  private moves(): [number, number] {
    const { c } = app.game, h = this.held(), d = app.game.db.asset.get(this.pick ?? '');
    if (!this.pick) return [0, 0];
    if (this.tab === 'loan') return [this.amount, 0];
    if (this.tab === 'sell') return h ? [this.amount * sellRatio(c, h), isLocked(c, h) ? 0 : -this.amount] : [0, 0];
    return [-this.amount, d?.class === 'tradable' && !d.lock_on_acquire ? this.amount : 0];
  }

  draw() {
    const { game } = app, { c, s } = game;
    const key = s.seed * 100 + s.age, goods: Tab = game.rich ? 'shop' : 'buy';
    if (this.year !== key) { this.year = key; this.tab = s.cash + pendingTotal(c) < 0 && s.holdings.some((h) => sellRatio(c, h) > 0) ? 'sell' : goods; this.pick = null; this.amount = 0; this.warned = false; }
    this.amount = Math.min(this.amount, this.limit());

    const end = this.tab === 'buy' ? this.buyList() : this.tab === 'sell' ? this.sellList() : this.tab === 'loan' ? this.loanList() : this.shopList(s.shop ?? []);
    this.frame(TOP, FOOT, end + 6);
    header(this, `${s.age}歳`, game.rich ? '富裕層' : '取引所', ...this.moves());

    // 買う・売る・借金の切り替えと、おまかせ
    const bar = game.rich ? IN : 224, w = (bar - 8) / 3, y = HEAD + 10;
    this.panel(PAD, y, bar, 48, { fill: C.well, r: 14 });
    ([[goods, '買う'], ['sell', '売る'], ['loan', '借金']] as [Tab, string][]).forEach(([t, name], i) =>
      this.button(PAD + 4 + i * w, y + 4, w, 40, name, () => this.open(t, null), t === this.tab ? { stroke: undefined, size: 18, r: 11 } : { fill: C.well, stroke: undefined, color: T.mute, size: 18, r: 11 }));
    if (!game.rich) this.button(PAD + bar + 8, y, IN - bar - 8, 44, 'おまかせ', () => this.openSuggest(), { fill: C.ink, edge: C.inkEdge, color: T.white, size: 18, r: 14, icon: 'swap' });

    const lack = shortage(c).broke, broke = lack > 0;
    this.text(X, FOOT + 7, '今の cash', { size: 16, color: T.soft });
    this.text(W - X, FOOT + 1, num(s.cash), { size: 24, num: true, align: 'right', color: s.cash < 0 ? T.bad : T.text });
    this.primary(PAD, H - 76, IN, 58, broke && this.warned ? 'それでも決算へ' : '決算へ', () => {
      if (broke && !this.warned) { this.warned = true; this.toast(`全部売っても ${num(lack)} 足りず、破産する`); this.redraw(); return; }
      game.settle();
      app.go(this);
    }, broke ? { fill: C.red, edge: C.redEdge, color: T.white } : {});
    if (this.pick) this.deal();
  }

  /** おまかせ：何を売って何を買うかを見せてから、まとめて動かす */
  private openSuggest() {
    const { game } = app, x = game.suggest(), none = !x.sell.length && !x.buy.length;
    const close = this.sheet('おまかせ', (top) => {
      let y = top + this.text(X, top, none ? '今は、入れ替えるものがない。\n次の取引所を待とう。' : '向かい風の資産を売り、追い風の資産を買う。1 年分の生活費は cash で残す。', { size: 17, wrap: WIDE, color: T.soft }).height + 14;
      const part = (title: string, color: string, list: [string, number][]) => {
        if (!list.length) return;
        this.text(X, y, title, { size: 17, bold: true, color });
        y += 30;
        for (const [name, n] of list) y = this.row(y, name, num(n), T.text, { x: X, w: WIDE, size: 19, leftColor: T.text }) + 2;
        y += 10;
      };
      part('売る', T.bad, x.sell.map((h) => [defOf(game.c, h).name, h.value]));
      part('買う', T.good, x.buy.map((b) => [app.game.db.asset.get(b.id)!.name, b.amount]));
      if (none) return y;
      this.primary(PAD, y, IN, 58, 'これで入れ替える', () => { close(); this.act(() => game.applySuggestion(), '入れ替えた'); });
      return y + 64;
    });
  }
  /** 今年の出来事（選んだ結果など）。押すと全部見える。下端の y を返す */
  private notes(y: number): number {
    const { notes } = app.game.s;
    if (!notes.length) return y;
    this.panel(PAD, y, IN, 42, { fill: C.factorBg });
    this.fit(PAD + 14, y + 9, `今年：${notes.map((n) => n.title).join('、')}`, IN - 50, { size: 16, bold: true, color: T.factor });
    this.text(W - PAD - 14, y + 7, '›', { size: 20, align: 'right', color: T.factor });
    this.tap(PAD, y, IN, 42, () => this.sheet('今年の出来事', (top) => newsList(this, top, notes, true)));
    return y + 52;
  }
  private empty(y: number, text: string) { this.text(W / 2, y + 70, text, { size: 18, color: T.mute, align: 'center' }); return y + 120; }

  private buyList(): number {
    const { game } = app, { c, s } = game;
    let y = this.notes(TOP + 4);
    const note = setting<'keiki'>(c, 'preview_factor');
    if (note) {
      const v = rollFactors(c).factors[note], color = v > 0 ? T.good : v < 0 ? T.bad : T.soft;
      this.panel(PAD, y, IN, 42, { fill: v > 0 ? C.goodBg : v < 0 ? C.badBg : C.plainBg });
      this.text(PAD + 14, y + 8, `新聞：今年の${FACTOR_NAMES[note]}`, { size: 17, bold: true, color });
      this.text(W - PAD - 14, y + 4, pct(v / 100), { size: 22, num: true, align: 'right', color });
      y += 52;
    }
    for (const id of s.candidates) {
      const d = app.game.db.asset.get(id)!, owned = s.holdings.filter((h) => h.id === id).reduce((a, h) => a + h.value, 0);
      y = card(this, y, { tap: () => this.open('buy', id) }, (top) => {
        const left = d.class === 'tradable' ? windBadge(this, W - PAD - 12, top - 2, sample(c, d)) : W - PAD - 12;
        this.fit(PAD + 16, top - 3, d.name, left - PAD - 26, { size: 20, bold: true });
        const own = owned > 0 ? inkWidth(this.text(W - PAD - 14, top + 27, `持っている ${short(owned)}`, { size: 15, bold: true, color: T.gold, align: 'right' })) : 0;
        this.text(PAD + 16, top + 27, brief(d), { size: 15, color: T.mute, wrap: IN - 34 - own, max: 1 });
        return top + 47;
      }) + 10;
    }
    return y;
  }
  private sellList(): number {
    const { c, s } = app.game, list = s.holdings.filter((h) => defOf(c, h).class === 'tradable' && h.value > 0).sort((a, b) => +isLocked(c, a) - +isLocked(c, b) || b.value - a.value);
    let y = TOP + 4;
    if (!list.length) return this.empty(y, '売れる資産はまだない');
    for (const h of list) y = assetRow(this, y, h, () => this.open('sell', String(h.uid))) + 2;
    return y;
  }
  private loanList(): number {
    const { game } = app, { c, s } = game;
    let y = TOP + 4;
    for (const [kind, name, rate] of [['bank', '銀行ローン', bankRate(c)], ['card', 'カードローン', cardRate(c)]] as [LoanKind, string, number][]) {
      const owe = loanBalance(c, MANAGED[kind]);
      y = card(this, y, { tap: () => this.open('loan', kind) }, (top) => {
        this.text(PAD + 16, top - 3, name, { size: 20, bold: true });
        this.text(W - PAD - 14, top, `金利 ${pct(rate).replace('＋', '')}`, { size: 17, bold: true, color: kind === 'card' ? T.bad : T.text, align: 'right' });
        this.text(PAD + 16, top + 30, `あと ${num(loanRoom(c, kind))} 借りられる`, { size: 16, color: T.soft });
        if (owe >= 1) this.text(W - PAD - 14, top + 30, `借金 ${num(owe)}`, { size: 16, bold: true, color: T.bad, align: 'right' });
        return top + 50;
      }) + 10;
    }
    if (stat(c, 'auto_invest_salary_ratio', 0) > 0) {
      const now = flagPaused(c) ? null : s.autoInvestTarget;
      this.text(X, y + 6, '毎年 salary から自動で買う資産', { size: 17, bold: true });
      y += 38;
      for (const id of [...game.autoInvestChoices(), null]) {
        this.button(PAD, y, IN, 50, id ? app.game.db.asset.get(id)!.name : '積立を止める', () => this.act(() => game.setAutoInvest(id), '積立先を変えた'), id === now ? { fill: C.goldSoft, stroke: C.gold, lw: 3 } : {});
        y += 58;
      }
    }
    return y;
  }
  /** 富裕層マーケット：大金で買うスキルと資産 */
  private shopList(list: string[]): number {
    const { c, s } = app.game;
    let y = this.notes(TOP + 4);
    if (!list.length) return this.empty(y, 'もう買えるものはない');
    for (const id of list) {
      const k = app.game.db.skill.get(id), d = app.game.db.asset.get(id), price = shopPrice(c, id), ok = s.cash >= price;
      y = card(this, y, { tap: () => this.open('shop', id, d?.class === 'tradable' && ok ? price : 0) }, (top) => {
        const n = this.text(W - PAD - 14, top - 4, `${num(price)}${d?.class === 'tradable' ? '〜' : ''}`, { size: 21, num: true, align: 'right', color: ok ? T.text : T.faint });
        this.fit(PAD + 16, top - 3, (k ?? d)!.name, IN - 44 - inkWidth(n), { size: 20, bold: true });
        const b = this.text(PAD + 16, top + 28, k ? 'スキル' : '資産', { size: 15, bold: true, color: k ? T.good : T.gold });
        this.text(PAD + 24 + inkWidth(b), top + 28, (k ?? d)!.text.split('。')[0], { size: 15, color: T.mute, wrap: IN - 44 - inkWidth(b), max: 1 });
        return top + 48;
      }) + 10;
    }
    return y;
  }

  /** 額を選ぶ − と ＋。長く押すと速くなる。下端の y を返す */
  private stepper(y: number, max: number, low = 0): number {
    const move = (dir: 1 | -1) => (n: number) => {
      const unit = Math.min(STEP * 10 ** Math.floor(n / 10), Math.max(STEP, 10 ** Math.floor(Math.log10(Math.max(1, max / 5)))));
      const k = this.amount / unit + dir * 1e-6;
      const next = (dir > 0 ? Math.floor(k) + 1 : Math.ceil(k) - 1) * unit;
      this.amount = Math.max(low, Math.min(max, next)); // 最後の端数だけは、全部まで届くようにする
      this.redraw();
    };
    this.panel(PAD, y, IN, 84, { fill: C.bg, r: 20 });
    this.holdButton(PAD + 10, y + 10, 82, 64, `−${STEP}`, move(-1), { size: 22, disabled: max <= 0 });
    this.holdButton(W - PAD - 92, y + 10, 82, 64, `＋${STEP}`, move(1), { size: 22, disabled: max <= 0 });
    this.fit(W / 2, y + 6, num(this.amount), 156, { size: 38, num: true, align: 'center' });
    this.fit(W / 2, y + 54, this.tab === 'sell' ? `全部で ${num(max)}` : this.tab === 'loan' ? `あと ${num(max)} まで` : `cash ${num(app.game.s.cash)}`, 156, { size: 15, align: 'center', color: T.mute });
    return y + 94;
  }
  /** 選んだ 1 つの板：説明、額、動かすボタン */
  private deal() {
    const { game } = app, { c, s } = game, id = this.pick!, max = this.limit(), amt = num(this.amount), none = this.amount < 0.5;
    const back = () => this.open(this.tab, null);
    const go = (y: number, label: string, f: () => void, msg: string, disabled = false) => {
      if (!disabled && risky(...this.moves())) { this.text(W / 2, y, 'このまま決算すると、今年は破産', { size: 17, bold: true, align: 'center', color: T.bad }); y += 32; }
      this.button(PAD, y, IN, 58, label, () => this.act(f, msg), { fill: C.gold, edge: C.goldEdge, size: 20, disabled });
      return y + 64;
    };
    if (this.tab === 'loan') {
      const kind = id as LoanKind, bank = kind === 'bank', mult = Math.round(stat(c, 'loan_limit_mult', 1) * 100) / 100;
      this.sheet(bank ? '銀行ローン' : 'カードローン', (y) => {
        const notes = bank
          ? [`枠 ${num(bankLimit(c))}（毎年の収入 ${mult === 1 ? '1 年分' : `${num(yearlyIncome(c))} の ${mult} 倍`}）`, none ? `来年から ${LOAN_YEARS.bank} 年、毎年同じ額を返す` : `来年から ${LOAN_YEARS.bank} 年、毎年 約 ${num(levelPayment(this.amount, bankRate(c), LOAN_YEARS.bank))} 返す`]
          : [none ? `毎年 利子だけ払い、${LOAN_YEARS.card} 年後に一括で返す` : `毎年 利子 ${num(this.amount * cardRate(c))}、${s.age + LOAN_YEARS.card} 歳で ${amt} を一括で返す`,
            ...loansOf(c, MANAGED.card).map((l) => `${s.age + Number(l.props.years_left) - (l.heldYears ? 1 : 0)} 歳で ${num(debtOf(c, l))} を一括で返す（借りている分）`)];
        y = this.row(y, '金利', pct(bank ? bankRate(c) : cardRate(c)).replace('＋', ''), bank ? T.text : T.bad, { x: X, w: WIDE, size: 19 });
        for (const t of notes) y += this.text(X, y, t, { size: 17, wrap: WIDE, color: T.soft }).height + 6;
        y = this.stepper(y + 8, max);
        return go(y, none ? 'いくら？' : `${amt} 借りる`, () => game.borrow(kind, this.amount), `${amt} 借りた`, none);
      }, back);
      return;
    }
    if (this.tab === 'sell') {
      const h = this.held();
      if (!h) { this.pick = null; return; }
      const ratio = sellRatio(c, h), locked = isLocked(c, h);
      this.sheet(assetName(h), (y) => {
        y = profitRows(this, y, h, X, WIDE) + 8;
        if (locked) y += this.text(X, y, `🔒 ${lockText(h)}${ratio > 0 ? `\nvalue の ${Math.round(ratio * 100)}% でなら売れる` : ''}`, { size: 17, bold: true, color: T.lock }).height + 12;
        y = groupedChips(this, X, y, WIDE, assetChips(c, defOf(c, h), h));
        if (ratio <= 0) return y;
        y = this.stepper(y + 4, max);
        return go(y, none ? 'いくら？' : `${amt} 売る`, () => game.sell(h.uid, this.amount), `${defOf(c, h).name}を ${amt} 売った`, none);
      }, back);
      return;
    }
    const k = app.game.db.skill.get(id), d = app.game.db.asset.get(id), shop = this.tab === 'shop', price = shop ? shopPrice(c, id) : 0, lack = price - s.cash, name = (k ?? d)!.name;
    this.sheet(name, (y) => {
      if (d?.class === 'tradable') windBadge(this, W - PAD - 58, 22, sample(c, d));
      y += this.text(X, y - 4, (k ?? d)!.text, { size: 17, wrap: WIDE, color: T.soft }).height + 8;
      if (d) y = groupedChips(this, X, y, WIDE, assetChips(c, d));
      if (shop && lack > 0) {
        const liquid = liquidTotal(c);
        this.text(W / 2, y, `cash があと ${num(Math.ceil(lack))} 足りない`, { size: 20, bold: true, align: 'center', color: T.bad });
        return y + 32 + this.text(W / 2, y + 32, liquid >= lack ? '「売る」で流動資産を cash にすれば買える' : `流動資産を全部売っても届かない`, { size: 16, align: 'center', color: T.soft }).height + 6;
      }
      if (d?.class !== 'tradable') return go(y + 4, shop ? `${num(price)} で買う` : '加入する', () => (shop ? game.buyShop(id, 0) : game.buy(id, 0)), shop ? `${name}を買った` : `${name}に入った`);
      y = this.stepper(y + 4, max, price);
      return go(y, none ? 'いくら？' : `${amt} 買う`, () => (shop ? game.buyShop(id, this.amount) : game.buy(id, this.amount)), `${name}を ${amt} 買った`, none || (shop && this.amount < price - 0.5));
    }, back, d?.class === 'tradable' && wind(c, sample(c, d)) ? 178 : 60);
  }
}
