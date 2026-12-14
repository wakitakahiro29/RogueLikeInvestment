// 自動で遊ぶ player。画面と同じ Game の操作だけを使う。
import type { Game } from '../engine/game.ts';
import type { AssetDef, Effect, Holding } from '../engine/types.ts';
import { cardLimit, defOf, eraDef, exposures, isLocked, yearInAct, liquidTotal, livingCost, pendingItems, salary } from '../engine/derive.ts';
import { check } from '../engine/cond.ts';
import { money, number } from '../engine/expr.ts';
import { worstCash } from '../engine/effects.ts';
import { expectedReturn, factorOutlook, sample } from '../engine/outlook.ts';
import { crashP } from '../engine/settlement.ts';
import { ACT_YEARS, CRASH_KEIKI } from '../engine/rules.ts';
import { isLiquid, loanRoom, shopPrice } from '../engine/market.ts';
import { byUid } from '../engine/events.ts';
import { pick, type Rng } from '../engine/rng.ts';

export interface Policy {
  name: string;
  node(g: Game, r: Rng): number;
  option(g: Game, r: Rng): number;
  skill(g: Game, r: Rng): string | null;
  market(g: Game, r: Rng): void;
}

export const randomPolicy: Policy = {
  name: '適当',
  node: (g, r) => pick(r, g.reachable()),
  option: (g, r) => pick(r, g.s.current!.options),
  skill: (g, r) => pick(r, g.s.candidates),
  market: (g, r) => {
    if (r() < 0.6) g.buy(pick(r, g.s.candidates), Math.max(0, g.s.cash) * (0.3 + 0.7 * r()));
    if (r() < 0.15 && g.s.holdings.length) { const h = pick(r, g.s.holdings); g.sell(h.uid, h.value * r()); }
    if (r() < 0.15) { const k = r() < 0.5 ? 'card' : 'bank'; g.borrow(k, loanRoom(g.c, k) * (k === 'card' ? 1 : r())); }
  },
};

/** 適当に遊ぶが、Market で「決算の後の cash」が赤字なら、売れる資産を売って埋める */
const carelessButSells: Policy = {
  ...randomPolicy,
  name: '適当・赤字なら売る',
  market: (g, r) => {
    randomPolicy.market(g, r);
    const lack = () => -(g.s.cash + pendingItems(g.c).reduce((a, x) => a + x.amount, 0));
    for (let k = 0; k < 30 && lack() > 0; k++) {
      const h = g.s.holdings.find((x) => isLiquid(g.c, x));
      if (!h || !g.sell(h.uid, lack() * 1.02)) break;
    }
  },
};

/** 効果のおおよその得（20 歳の物価）。考える player が選択肢を比べるのに使う */
function worth(g: Game, effects: Effect[], self: ReturnType<typeof byUid>, years: number, learn = 200): number {
  const c = g.c;
  const n = (x: any) => money(c, x, self) / c.s.price;
  const stressCost = 15 + 12 * c.s.stress; // 7 で体を壊すので、高いほど重く見る
  return effects.reduce((a, e) => {
    if ('cash' in e) return a + n(e.cash);
    if ('cash_pct' in e) return a + (c.s.cash / c.s.price) * (e.cash_pct / 100);
    if ('stress' in e) return a - e.stress * stressCost;
    if ('happy' in e) return a + e.happy * 60; // スコアで 3 点ずつ。少しのお金なら、幸福度を取る
    if ('living_cost' in e) return a - n(e.living_cost) * Math.min(years, e.years ?? 15);
    if ('living_cost_pct' in e) return a - ((livingCost(c) / c.s.price) * e.living_cost_pct / 100) * Math.min(years, 15);
    if ('flow' in e) return a + n(e.flow) * Math.min(years, e.years ?? 15);
    if ('salary_pct' in e) return a + (salary(c) / c.s.price) * (e.salary_pct / 100) * Math.min(Math.max(0, 65 - c.s.age), 12);
    if ('salary_mult' in e) return a - (salary(c) / c.s.price) * (1 - e.salary_mult) * Math.min(e.years ?? 1, 3);
    if ('repeat' in e) return a + worth(g, e.repeat.effects, self, years, learn) * Math.min(years, e.repeat.years, 12);
    if ('chance' in e) return a + e.chance.p * worth(g, e.chance.then, self, years, learn) + (1 - e.chance.p) * worth(g, e.chance.else ?? [], self, years, learn);
    if ('if' in e) return a + worth(g, check(c, e.if.cond, self) ? e.if.then : e.if.else ?? [], self, years, learn);
    if ('later' in e) return a + 0.8 * worth(g, e.later.effects, self, years, learn);
    if ('lose_asset' in e) {
      const t = e.lose_asset === 'self' ? self : c.s.holdings.find((h) => h.id === e.lose_asset.asset);
      if (!t) return a;
      const flow = (defOf(c, t).cashflow ?? []).filter((f) => check(c, f.when, t)).reduce((x, f) => x + n(f.amount), 0);
      return a - flow * Math.min(years, Math.max(0, 65 - c.s.age), 12) - t.value / c.s.price;
    }
    if ('gain_asset' in e) {
      const d = c.db.asset.get(e.gain_asset.asset)!;
      const props = { ...d.props, ...e.gain_asset.props } as any;
      const fake = { ...(self ?? {}), props, value: 0, bought: 0 } as any;
      const flow = (d.cashflow ?? []).filter((f) => !f.when || check(c, f.when, fake)).reduce((x, f) => x + (f.kind === 'salary' ? number(c, props.salary, self) / c.s.price : money(c, f.amount, fake) / c.s.price), 0);
      const living = (d.modifiers ?? []).filter((m) => m.stat === 'living_cost_add').reduce((x, m) => x - (check(c, m.when, fake) ? Number(m.value) : 0), 0);
      const calm = (d.modifiers ?? []).filter((m) => m.stat === 'stress_per_year').reduce((x, m) => x - Number(m.value) * stressCost, 0);
      return a + (flow + living + calm) * Math.min(years, 12) + (e.gain_asset.value ? n(e.gain_asset.value) * (d.lock_on_acquire === 'forever' ? 0.5 : 0.9) : 0);
    }
    if ('gain_skill' in e) return a + (c.s.skills.includes(e.gain_skill) ? 0 : learn);
    if ('prop' in e) return a + (e.prop.key === 'payment' ? -n(e.prop.add ?? 0) * 10 : (e.prop.add ?? 0) * 30);
    if ('replace_asset' in e) return a + 300;
    return a;
  }, 0);
}
const cost = (g: Game, effects: Effect[], self: ReturnType<typeof byUid>) => worstCash(g.c, effects, self);
/** 増えるストレス。これも外れたときで見る */
const strain = (g: Game, effects: Effect[], self: ReturnType<typeof byUid>): number =>
  effects.reduce((a, e) => a + ('stress' in e ? e.stress : 'if' in e ? strain(g, check(g.c, e.if.cond, self) ? e.if.then : e.if.else ?? [], self) :
    'chance' in e ? Math.max(strain(g, e.chance.then, self), strain(g, e.chance.else ?? [], self)) : 0), 0);

/** 使わずに遊ぶもの。「スキルと限定の資産がないと勝てない」を確かめるため */
interface Without { skill?: boolean; rare?: boolean; invest?: boolean }
const isRare = (g: Game, id: string) => g.db.asset.get(id)!.tags.includes('rare');
/** お金を増やすためのもの（持ち家や暮らしのものは入れない） */
const isInvest = (g: Game, id: string) => { const d = g.db.asset.get(id)!; return (d.class === 'tradable' && !d.value_fixed && !d.tags.includes('durable') && !d.tags.includes('pension')) || d.tags.includes('business'); };
const gives = (g: Game, effects: Effect[], w: Without): boolean => effects.some((e) =>
  'gain_skill' in e ? !!w.skill : 'gain_asset' in e ? (!!w.rare && isRare(g, e.gain_asset.asset)) || (!!w.invest && isInvest(g, e.gain_asset.asset)) :
      'buy' in e ? !!w.invest : 'replace_asset' in e ? !!w.invest && isInvest(g, e.replace_asset.asset) :
    'chance' in e ? gives(g, e.chance.then, w) || gives(g, e.chance.else ?? [], w) :
      'if' in e ? gives(g, e.if.then, w) || gives(g, e.if.else ?? [], w) : false);

interface Plan { name: string; like: string[]; skills: string[]; spare?: number; lever?: boolean; restAt?: number; mix?: boolean; learn?: number; seek?: boolean; rich?: number; trades?: boolean; without?: Without } // trades：取引所の道を選ぶ。rich：cash と流動資産がこの額（20 歳の物価）を超えたら、富裕層の道を選ぶ。mix：like の中で、いちばん持っていないものを買う（分散）。learn：event のスキルをいくらの得とみるか

export function thinking(p: Plan): Policy {
  return {
    name: p.name,
    node: (g, r) => {
      const list = g.reachable();
      const type = (i: number) => g.s.map.rows[g.row][i].type;
      const rich = list.find((i) => type(i) === 'rich');
      const rest = list.find((i) => type(i) === 'rest');
      if (g.s.stress >= (p.restAt ?? 4) && rest !== undefined) return rest;
      if (p.rich && rich !== undefined && (g.s.cash + liquidTotal(g.c)) / g.s.price > p.rich) return rich;
      // 取引所：cash がたまっているか、今年の払いが足りないときに寄る
      const shop = list.find((i) => type(i) === 'market');
      if (p.trades && shop !== undefined && (g.s.cash > livingCost(g.c) || g.s.cash + pendingItems(g.c).reduce((a, x) => a + x.amount, 0) < 0)) return shop;
      if (p.seek) { const era = list.find((i) => type(i) === 'era'); if (era !== undefined) return era; } // 限定の資産とスキルを取りに行く
      const safe = list.filter((i) => type(i) !== 'chance' && type(i) !== 'rich' && type(i) !== 'market');
      return pick(r, safe.length ? safe : list);
    },
    option: (g) => {
      const cur = g.s.current!;
      const ev = g.db.event.get(cur.eventId!)!;
      const self = byUid(g.c, cur.uid);
      const liquid = g.s.cash + g.s.holdings.reduce((a, h) => a + (isLocked(g.c, h) ? 0 : h.value), 0);
      let best = cur.options[0], bestScore = -Infinity;
      for (const i of cur.options) {
        const eff = ev.options![i].effects;
        let score = worth(g, eff, self, 80 - g.s.age, p.learn);
        if (p.without && gives(g, eff, p.without)) score -= 1e5;
        // 払うと苦しくなるなら選ばない
        if (cost(g, eff, self) < 0 && liquid + cost(g, eff, self) < 0.6 * livingCost(g.c)) score -= 1e6;
        // 体を壊すところまでは無理をしない
        if (strain(g, eff, self) > 0 && g.s.stress + strain(g, eff, self) >= 7) score -= 1e4;
        if (score > bestScore) { bestScore = score; best = i; }
      }
      return best;
    },
    skill: (g, r) => {
      if (p.without?.skill) return null;
      const list = g.s.candidates.filter((id) => !p.without?.invest || !gives(g, g.db.skill.get(id)!.on_acquire ?? [], p.without));
      return p.skills.find((id) => list.includes(id)) ?? (list.length ? pick(r, list.filter((id) => id !== 'fire').concat(list).slice(0, 1)) : null);
    },
    market: (g) => {
      const { c, s } = g;
      const spare = (p.spare ?? 0.2) * livingCost(c);
      // 預金の利子は、cash を使うと消えるので当てにしない
      const pending = () => pendingItems(c).reduce((a, x) => a + (x.kind === 'deposit' ? 0 : x.amount), 0);
      const short = () => spare - (s.cash + pending());
      for (let k = 0; k < 30 && short() > 0; k++) {
        for (const h of [...s.holdings].sort((a, b) => a.value - b.value)) {
          if (short() <= 0) break;
          if (isLiquid(c, h)) g.sell(h.uid, short() * 1.02);
        }
      }
      if (short() > 0) g.borrow('bank', short() * 1.15);
      if (short() > 0 && cardLimit(c) > 0) g.borrow('card', short() * 1.2);
      if (short() <= 0) {
        const free = () => Math.min(s.cash, -short());
        const held = (id: string) => s.holdings.reduce((a, h) => a + (h.id === id ? h.value : 0), 0);
        const can = p.like.filter((id) => s.candidates.includes(id));
        const want = p.mix ? can.sort((a, b) => held(a) - held(b))[0] : can[0];
        if (want) {
          if (free() > 5) g.buy(want, free());
          if (p.lever) { const room = loanRoom(c, 'bank') * 0.5; if (room > 5 && g.borrow('bank', room)) g.buy(want, free()); } // 利子の分は残す
        }
      }
    },
  };
}

// ---------- 時代を読む player ----------
/** これから n 年の、1 年あたりの見込み。今の期の段階と続いている出来事を読み、次の期は分からないので 0 とみる */
function outlookOf(g: Game, h: Holding, n: number): number {
  const { c, s } = g;
  const { phases } = eraDef(c);
  const none = { keiki: 0, kinri: 0, enyasu: 0, inflation: 0 };
  let sum = 0;
  for (let t = 0; t < n; t++) {
    const y = yearInAct(c) + t;
    const phase = y < ACT_YEARS ? phases.filter((p) => p.from <= y).at(-1)! : { from: 0, name: '', bias: none };
    const look = factorOutlook(phase, s.shifts.filter((x) => s.age + t < x.until));
    const hit = (CRASH_KEIKI / 100) * (exposures(c, h).keiki ?? 0);
    sum += expectedReturn(c, h, look) + crashP(c, phase) * hit;
  }
  return sum / n;
}
const phaseLeft = (g: Game) => {
  const y = yearInAct(g.c);
  return Math.max(1, (eraDef(g.c).phases.find((p) => p.from > y)?.from ?? ACT_YEARS) - y);
};
const lockYears = (g: Game, d: AssetDef) => {
  const l = d.lock_on_acquire;
  return !l ? 0 : l === 'forever' ? 99 : l.years ?? Math.max(0, (l.until_age ?? 0) - g.s.age);
};

/** reserve：決算の後に残す cash（生活費の何年分か）。old：salary がなくなってからの reserve。split：1 つの資産に入れてよい割合。locked：ロックされる資産に入れてよい割合 */
interface ReaderPlan { name: string; reserve: number; old?: number; restAt?: number; split: number; locked: number; skills: string[]; edge: number; learn?: number; seek?: boolean; rich?: number; shop?: number; without?: Without }
export function reader(p: ReaderPlan): Policy {
  const base = thinking({ name: p.name, like: [], trades: true, skills: p.skills, spare: 0.1, restAt: p.restAt, learn: p.learn, seek: p.seek, rich: p.without?.skill && p.without.rare ? undefined : p.rich, without: p.without });
  return {
    ...base,
    market: (g, r) => {
      const { c, s } = g;
      const hold = Math.min(8, phaseLeft(g));
      const floor = eraDef(c).deposit;
      // 1. これから下がる資産を売る
      for (const h of [...s.holdings]) {
        const d = defOf(c, h);
        if (d.class !== 'tradable' || (d.appear.source === 'event' && !d.tags.includes('rare')) || isLocked(c, h)) continue;
        if ((outlookOf(g, h, hold) - floor) * hold < -0.01) g.sell(h.uid, h.value);
      }
      // 2. 足りない cash を作り、借金を返す
      base.market(g, r);
      // 決算の後に残る cash
      const after = () => s.cash + pendingItems(c).reduce((a, x) => a + (x.kind === 'deposit' ? 0 : x.amount), 0);
      // 富裕層マーケットで買う。shop：持っているお金のこの割合までなら払う
      if (p.shop && s.age < 75) for (const id of [...(s.shop ?? [])].reverse()) {
        const d = g.db.asset.get(id), price = shopPrice(c, id);
        if (d ? p.without?.rare : p.without?.skill) continue;
        if (d?.class === 'tradable') continue; // 売れる資産は、下で見込みを比べて買う
        const can = s.holdings.filter((h) => isLiquid(c, h) && defOf(c, h).tags.every((t) => t !== 'home'));
        const liquid = can.reduce((a, h) => a + h.value, 0);
        if (price > p.shop * (liquid + s.cash)) continue;
        const need = price - Math.min(s.cash, after() - p.reserve * livingCost(c)); // 今年の払いの分は残す
        if (need > liquid) continue;
        if (need > 0) for (const h of can) g.sell(h.uid, (h.value * need) / liquid);
        g.buyShop(id);
      }
      // 3. 見込みのよい順に買う
      const total = () => Math.max(0, s.cash) + s.holdings.reduce((a, h) => a + (defOf(c, h).class === 'tradable' && !defOf(c, h).value_fixed ? h.value : 0), 0);
      const shop = p.without?.rare ? [] : (s.shop ?? []).filter((id) => g.db.asset.has(id));
      const list = [...s.candidates, ...shop].map((id) => g.db.asset.get(id)!).filter((d) => d.class === 'tradable').map((d) => {
        const lock = lockYears(g, d);
        const n = Math.max(lock, hold);
        return { d, lock, score: n > 20 ? -1 : outlookOf(g, sample(c, d), n) };
      }).filter((x) => x.score > floor + p.edge).sort((a, b) => b.score - a.score);
      for (const { d, lock } of list) {
        const all = total();
        const same = s.holdings.filter((h) => h.id === d.id).reduce((a, h) => a + h.value, 0);
        const stuck = s.holdings.filter((h) => defOf(c, h).class === 'tradable' && !defOf(c, h).value_fixed && !isLiquid(c, h)).reduce((a, h) => a + h.value, 0);
        const room = Math.min(p.split * all - same, lock ? p.locked * all - stuck : Infinity, s.cash, after() - (salary(c) > 0 ? p.reserve : p.old ?? p.reserve) * livingCost(c));
        if (shop.includes(d.id)) { if (room >= shopPrice(c, d.id)) g.buyShop(d.id, room); } else if (room > 5) g.buy(d.id, room);
      }
    },
  };
}

/** おまかせ：道と選択肢は考え、取引所では「おまかせ」を押すだけ */
const easy: Policy = { ...thinking({ name: 'おまかせ', like: [], skills: ['eye', 'frugal', 'compound'], trades: true }), market: (g) => g.applySuggestion() };
/** 初めての人：道は適当。選択肢は 2 回に 1 回は適当だが「破産のおそれ」は避ける。取引所では「おまかせ」を押す */
const beginner: Policy = {
  ...randomPolicy, name: '初めての人', market: easy.market,
  option: (g, r) => {
    if (r() < 0.5) return easy.option(g, r);
    const safe = g.s.current!.options.filter((i) => !g.danger(i));
    return pick(r, safe.length ? safe : g.s.current!.options);
  },
};

const EXPERT: ReaderPlan = { name: '時代を読む・上級', reserve: 0.3, old: 2, split: 0.7, locked: 0.5, edge: 0.005, seek: true, learn: 900, rich: 2000, shop: 0.1, skills: ['investor_eye', 'eye', 'frugal', 'minimalist', 'health_nut', 'positive', 'climber', 'compound', 'fi'] };

export const POLICIES: Policy[] = [
  randomPolicy,
  carelessButSells,
  thinking({ name: '預金だけ', like: [], skills: [], without: { invest: true } }),
  thinking({ name: '固定インカム', trades: true, mix: true, like: ['time_deposit', 'jgb10', 'private_reit', 'solar', 'high_yield', 'structured', 'jgb_floating'], skills: ['fi', 'div_aristocrat', 'frugal'] }),
  thinking({ name: '分散', trades: true, mix: true, like: ['index_fund', 'foreign_stock', 'jgb10', 'gold', 'reit', 'high_div', 'time_deposit'], skills: ['frugal', 'compound'] }),
  thinking({ name: 'インデックス', trades: true, like: ['index_fund', 'high_div', 'reit'], skills: ['compound'] }),
  thinking({ name: '成長株', trades: true, like: ['growth', 'index_fund'], skills: ['insider', 'compound'] }),
  thinking({ name: '配当ロード', trades: true, like: ['high_div', 'reit', 'index_fund'], skills: ['div_aristocrat', 'fi'] }),
  thinking({ name: '物価連動', trades: true, like: ['gold', 'tips', 'index_fund'], skills: ['inflation_fighter'] }),
  thinking({ name: 'レバレッジ', trades: true, like: ['growth', 'index_fund', 'high_div'], skills: ['debt_master', 'bank_friend'], lever: true }),
  reader({ name: '時代を読む', reserve: 0.2, split: 1, locked: 0.4, edge: 0.01, learn: 600, rich: 2000, shop: 0.1, skills: ['eye', 'frugal', 'compound'] }),
  reader(EXPERT),
  reader({ ...EXPERT, name: '上級・スキルなし', without: { skill: true } }),
  reader({ ...EXPERT, name: '上級・限定の資産なし', without: { rare: true } }),
  reader({ ...EXPERT, name: '上級・どちらもなし', without: { skill: true, rare: true } }),
  easy,
  beginner,
];
