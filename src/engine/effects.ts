// 効果（schema 5 章）。key ごとに 1 つの関数。
import type { Chip, Ctx, Effect, Holding } from './types.ts';
import { ACT_YEARS, FOREVER, HAPPY, START_AGE, STRESS_MAX } from './rules.ts';
import { actOf, debtOf, defOf } from './derive.ts';
import { check, matches } from './cond.ts';
import { evaluate, money, nextRng, number } from './expr.ts';
import { forAsset, stat } from './stats.ts';
import { buyAsset, bump, createHolding, moneyOr, removeHolding, sellPart } from './holdings.ts';
import { describe } from './describe.ts';
import { autoInvestChoices } from './market.ts';

export interface Run {
  self: Holding | null;
  label: string; // event の名前（cash の内訳に出す）
  note?: string; // 長く続く効果の名前（選んだ選択肢まで入れる）
  pile?: string;
  texts: string[];
  chips: Chip[];
}

export function targets(c: Ctx, t: any, self: Holding | null): Holding[] {
  if (t === 'self' || t === undefined) return self && c.s.holdings.some((h) => h.uid === self.uid) ? [self] : [];
  // 種類やタグでまとめて選ぶ。value が動かないもの（持ち家など）は入れない
  if (t.class || t.tag) {
    return c.s.holdings.filter((h) => { const d = defOf(c, h); return !d.value_fixed && (!t.class || d.class === t.class) && (!t.tag || d.tags.includes(t.tag)); });
  }
  return c.s.holdings.filter((h) => h.id === t.asset && matches(h, t.where));
}
/** スキルをもらう。もう持っていれば何も起きない */
export function acquireSkill(c: Ctx, id: string) {
  if (c.s.skills.includes(id)) return;
  c.s.skills.push(id);
  const k = c.db.skill.get(id)!;
  if (k.on_acquire) run(c, k.on_acquire, silent(null, k.name));
  c.s.autoInvestTarget ??= autoInvestChoices(c)[0] ?? null;
}
export const until = (c: Ctx, years?: number) => (years ? c.s.age + years : FOREVER);

/** event で cash を動かす。内訳にも残す */
function moveCash(c: Ctx, r: Run, amount: number) {
  c.s.cash += amount;
  c.s.ledger.push({ label: r.label, amount });
  if (r.self) { r.self.net += amount; r.self.income += amount; }
}

export function stressChange(c: Ctx, n: number, src?: string): number {
  if (n > 0) return n * stat(c, 'stress_gain_mult', 1, (f) => !f.src || f.src === src);
  return n * stat(c, 'event_effect_mult', 1, (f) => src === 'travel' && f.effect === 'travel_stress');
}
export function addStress(c: Ctx, n: number, src?: string, pile?: string) {
  const before = c.s.stress;
  c.s.stress = Math.min(STRESS_MAX, Math.max(0, before + stressChange(c, n, src)));
  if (pile && c.s.stress < before) bump(c, `stress_down.${pile}`);
}

const SRC_EFFECT: Record<string, string> = { care: 'care_cost', repair: 'repair_cost' };
export function cashAmount(c: Ctx, e: Effect, self: Holding | null): number {
  const v = money(c, e.cash, self);
  const name = SRC_EFFECT[e.src];
  return name && v < 0 ? v * stat(c, 'event_effect_mult', 1, (f) => f.effect === name) : v;
}
export const downMult = (c: Ctx, v: number) => (v < 0 ? v * stat(c, 'event_effect_mult', 1, (f) => f.effect === 'living_cost_down') : v);

/** salary の変化（%）。src が promotion / job_change ならスキルや時代の効果が乗る */
export function salaryPct(c: Ctx, e: Effect, h: Holding): number {
  let p = number(c, e.salary_pct, h);
  if (e.src === 'promotion') {
    p *= stat(c, 'promotion_salary_mult', 1) * (defOf(c, h).industries?.[String(h.props.industry)]?.promotion_mult ?? 1);
  }
  if (e.src === 'job_change') p += stat(c, 'job_change_salary_pct', 0);
  return p;
}
export const salaryTargets = (c: Ctx, e: Effect, self: Holding | null) =>
  e.target ? targets(c, e.target, self) : c.s.holdings.filter((h) => defOf(c, h).industries);

/** プロパティの新しい値。範囲（prop_range）とスキルの効果を反映する */
export function newProp(c: Ctx, h: Holding, v: any, self: Holding | null): any {
  const old = h.props[v.key];
  const match = (f: Record<string, any>) => forAsset(h.id)(f) && (!f.key || f.key === v.key);
  let next: any;
  if (v.set !== undefined) next = evaluate(c, v.set, self ?? h);
  else {
    let add = number(c, v.add, self ?? h);
    if (add > 0) add = add * stat(c, 'prop_gain_mult', 1, match) + stat(c, 'prop_gain_add', 0, match);
    next = Number(old ?? 0) + add;
  }
  if (typeof next === 'number') {
    const [lo, hi] = defOf(c, h).prop_range?.[v.key] ?? [0, Infinity];
    next = Math.min(hi, Math.max(lo, next));
  }
  return next;
}

export function sellAmount(h: Holding, v: any): number {
  return (v.of === 'bought' ? h.bought : h.value) * (v.mult ?? 1);
}

export const EFFECTS: Record<string, (c: Ctx, e: Effect, r: Run) => void> = {
  cash: (c, e, r) => moveCash(c, r, cashAmount(c, e, r.self)),
  cash_pct: (c, e, r) => moveCash(c, r, Math.max(0, c.s.cash) * (number(c, e.cash_pct, r.self) / 100)),
  stress: (c, e, r) => addStress(c, e.stress, e.src, r.pile),
  happy: (c, e) => { c.s.happy = Math.min(HAPPY.max, Math.max(0, c.s.happy + e.happy)); },
  stress_set: (c, e) => { c.s.stress = e.stress_set; },
  living_cost: (c, e, r) => {
    c.s.livingAdds.push({ amount: downMult(c, number(c, e.living_cost, r.self)), label: r.note ?? r.label, until: until(c, e.years) });
  },
  living_cost_pct: (c, e, r) => {
    c.s.livingMults.push({ mult: 1 + downMult(c, e.living_cost_pct) / 100, label: r.note ?? r.label, until: until(c, e.years) });
  },
  flow: (c, e, r) => {
    c.s.flows.push({ label: r.label, amount: number(c, e.flow, r.self), indexed: typeof e.flow === 'number', until: until(c, e.years) });
  },
  salary_pct: (c, e, r) => {
    for (const h of salaryTargets(c, e, r.self)) h.props.salary = Number(h.props.salary) * (1 + salaryPct(c, e, h) / 100);
  },
  salary_mult: (c, e, r) => { c.s.salaryMults.push({ mult: e.salary_mult, label: r.note ?? r.label, until: until(c, e.years) }); },
  gain_asset: (c, e, r) => {
    const g = e.gain_asset;
    const value = moneyOr(c, g.value, r.self, 0);
    createHolding(c, g.asset, { value, paid: moneyOr(c, g.paid, r.self, 0), props: g.props, self: r.self });
  },
  lose_asset: (c, e, r) => { for (const h of targets(c, e.lose_asset, r.self)) removeHolding(c, h); },
  replace_asset: (c, e, r) => {
    const v = e.replace_asset;
    for (const h of targets(c, v.target, r.self)) {
      removeHolding(c, h);
      createHolding(c, v.asset, { props: v.props, self: h }).net = h.net;
    }
  },
  prop: (c, e, r) => { for (const h of targets(c, e.prop.target, r.self)) h.props[e.prop.key] = newProp(c, h, e.prop, r.self); },
  value_pct: (c, e, r) => {
    for (const h of targets(c, e.value_pct.target, r.self)) h.value = Math.max(0, h.value * (1 + e.value_pct.pct / 100));
  },
  value_add: (c, e, r) => {
    for (const h of targets(c, e.value_add.target, r.self)) {
      const v = money(c, e.value_add.amount, r.self);
      h.value = Math.max(0, h.value + v);
      h.bought += Math.max(0, v);
    }
  },
  lock: (c, e, r) => {
    for (const h of targets(c, e.lock.target, r.self)) {
      const u = e.lock.years >= 99 ? FOREVER : c.s.age + e.lock.years;
      if (u > h.lockUntil) { h.lockUntil = u; h.lockReason = r.label; }
    }
  },
  unlock_chance: (c, e, r) => {
    // ロックが解けるまで、毎年くじを引く
    for (const h of targets(c, e.unlock_chance.target, r.self)) h.props.unlock_p = e.unlock_chance.p;
  },
  sell: (c, e, r) => {
    for (const h of targets(c, e.sell.target, r.self)) {
      const got = sellAmount(h, e.sell);
      c.s.ledger.push({ label: `${defOf(c, h).name}を手放した`, amount: got });
      sellPart(c, h, 1, got);
    }
  },
  buy: (c, e, r) => {
    const amount = money(c, e.buy.amount, r.self);
    if (amount <= 0) return;
    buyAsset(c, e.buy.asset, amount);
    c.s.ledger.push({ label: `${c.db.asset.get(e.buy.asset)!.name}を買った`, amount: -amount });
  },
  settle: (c, e, r) => {
    for (const h of targets(c, e.settle, r.self)) {
      const v = debtOf(c, h);
      c.s.cash -= v;
      h.net -= v;
      c.s.ledger.push({ label: `${defOf(c, h).name}を返した`, amount: -v });
      removeHolding(c, h);
    }
  },
  chance: (c, e, r) => {
    const v = e.chance;
    const hit = nextRng(c)() < v.p;
    run(c, hit ? v.then : v.else ?? [], r);
    const text = hit ? v.then_text : v.else_text;
    if (text) r.texts.push(text);
  },
  if: (c, e, r) => run(c, check(c, e.if.cond, r.self) ? e.if.then : e.if.else ?? [], r),
  later: (c, e, r) => {
    c.s.later.push({ age: c.s.age + e.later.in, effects: e.later.effects, text: e.later.text, label: r.label, uid: r.self?.uid ?? null });
  },
  repeat: (c, e, r) => {
    run(c, e.repeat.effects, { ...r, texts: [], chips: [] });
    c.s.repeats.push({ until: until(c, e.repeat.years), effects: e.repeat.effects, label: r.label, uid: r.self?.uid ?? null });
  },
  modifier: (c, e, r) => {
    const { years, until: end, ...mod } = e.modifier;
    const u = end === 'act_end' ? START_AGE + actOf(c.s.age) * ACT_YEARS : until(c, years);
    c.s.modifiers.push({ mod, label: r.note ?? r.label, until: u });
  },
  market_offer: (c, e) => { c.s.offers.push({ asset: e.market_offer.asset }); },
  offer_skill: (c, e) => { if (!c.s.skills.includes(e.offer_skill)) c.s.skillOffers.push(e.offer_skill); },
  queue_event: (c, e, r) => {
    c.s.queuedEvents.push({ age: c.s.age + (e.queue_event.in ?? 0), event: e.queue_event.event, uid: r.self?.uid ?? null });
  },
  counter: (c, e) => bump(c, e.counter.key, e.counter.add),
  flag: (c, e) => { c.s.flags[e.flag.key] = { value: e.flag.value, until: until(c, e.flag.years) }; },
  yield_mult: (c, e, r) => {
    for (const h of targets(c, e.yield_mult.target, r.self)) h.yieldMults.push({ mult: e.yield_mult.mult, until: until(c, e.yield_mult.years) });
  },
  yield_add: (c, e, r) => {
    for (const h of targets(c, e.yield_add.target, r.self)) h.yieldAdds.push({ add: e.yield_add.add, until: until(c, e.yield_add.years) });
  },
  cashflow_add: (c, e, r) => {
    for (const h of targets(c, e.cashflow_add.target, r.self)) h.cashflowAdds.push(number(c, e.cashflow_add.amount, r.self));
  },
  factor_shift: (c, e, r) => { c.s.shifts.push({ add: e.factor_shift.add, until: until(c, e.factor_shift.years), label: r.label }); },
  gain_skill: (c, e) => acquireSkill(c, e.gain_skill),
  fx_bet: (c, e) => { c.s.bets.push({ ...e.fx_bet, stake: e.fx_bet.stake * c.s.price }); },
  contest: (c, e) => { c.s.contests.push({ min: e.contest.min, prize: e.contest.prize * c.s.price }); },
};

const WRAPPERS = new Set(['chance', 'if']);
export function run(c: Ctx, effects: Effect[], r: Run) {
  for (const e of effects) {
    const key = Object.keys(e).find((k) => k in EFFECTS)!;
    if (!WRAPPERS.has(key)) r.chips.push(...describe(c, [e], r.self));
    EFFECTS[key](c, e, r);
  }
}
export const silent = (self: Holding | null, label: string): Run => ({ self, label, texts: [], chips: [] });

/** 効果が今年の cash をいくら動かすか。運しだいのものは、悪いほうで見る */
export const worstCash = (c: Ctx, effects: Effect[], self: Holding | null): number => effects.reduce((a, e) => a + (
  'cash' in e ? cashAmount(c, e, self) :
    'cash_pct' in e ? (c.s.cash * e.cash_pct) / 100 :
      'flow' in e ? money(c, e.flow, self) :
        'living_cost' in e ? -money(c, e.living_cost, self) :
          'settle' in e ? -targets(c, e.settle, self).reduce((x, h) => x + debtOf(c, h), 0) :
            'if' in e ? worstCash(c, check(c, e.if.cond, self) ? e.if.then : e.if.else ?? [], self) :
              'chance' in e ? Math.min(worstCash(c, e.chance.then, self), worstCash(c, e.chance.else ?? [], self)) : 0), 0);
