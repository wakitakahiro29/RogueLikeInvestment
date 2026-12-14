// 条件（schema 4 章）
import type { Cond, Ctx, Holding, PropValue, Range } from './types.ts';
import { actOf, assetTotal, debtTotal, defOf, eraNow, eraPhase, livingCost, passiveIncome } from './derive.ts';
import { ACT_YEARS, END_AGE, HEALTH_BREAK, START_AGE } from './rules.ts';
import { stat } from './stats.ts';

export function inRange(v: PropValue | undefined, r: Range): boolean {
  if (v === undefined) return false;
  if (r.eq !== undefined && v !== r.eq) return false;
  if (r.min !== undefined && !(Number(v) >= r.min)) return false;
  if (r.max !== undefined && !(Number(v) <= r.max)) return false;
  if (r.mod !== undefined && !(Number(v) > 0 && Number(v) % r.mod === 0)) return false;
  return true;
}

/** プロパティ。エンジンが持つもの（持った年数など）もここから読む */
export function readProp(h: Holding, key: string): PropValue | undefined {
  if (key === 'held_years') return h.heldYears;
  if (key === 'down_streak') return h.downStreak;
  if (key === 'value_ratio') return h.bought > 0 ? h.value / h.bought : 0;
  return h.props[key];
}
export const matches = (h: Holding, where: Record<string, Range> | undefined) =>
  Object.entries(where ?? {}).every(([k, r]) => inRange(readProp(h, k), r));

/** 残ったお金（cash ＋ 資産額 − 借金） */
export const netWorth = (c: Ctx) => c.s.cash + assetTotal(c) - debtTotal(c);
/** 余裕の年数。終わった年の生活費で割る */
export const yoyuYears = (c: Ctx) => Math.max(0, netWorth(c) / (c.s.report?.livingCost ?? livingCost(c)));

let inPassive = false;

type H = Holding | null;
export const CONDITIONS: Record<string, (c: Ctx, v: any, self: H) => boolean> = {
  age: (c, v) => inRange(c.s.age, v),
  stress: (c, v) => inRange(c.s.stress, v),
  cash: (c, v) => inRange(c.s.cash / c.s.price, v),
  era: (c, v) => v.includes(eraNow(c)),
  self: (_c, v, self) => !!self && matches(self, v),
  has: (c, v) => {
    const n = c.s.holdings.filter((h) => h.id === v.asset && matches(h, v.where)).length;
    return v.count ? inRange(n, v.count) : n > 0;
  },
  not: (c, v, self) => !check(c, v, self),
  any: (c, v, self) => v.some((x: Cond) => check(c, x, self)),
  all: (c, v, self) => v.every((x: Cond) => check(c, x, self)),
  has_skill: (c, v) => c.s.skills.includes(v),
  last_factor: (c, v) => factorCheck(c.s.lastFactors, v),
  factor_this_year: (c, v) => factorCheck(c.s.thisFactors, v),
  counter: (c, v) => Object.entries(v).every(([k, r]) => inRange(c.s.counters[k] ?? 0, r as Range)),
  flag: (c, v) => Object.entries(v).every(([k, x]) => flagValue(c, k) === x),
  count_class: (c, v) => Object.entries(v).every(([cls, r]) =>
    inRange(c.s.holdings.filter((h) => defOf(c, h).class === cls).length, r as Range)),
  passive_income_ratio: (c, v) => {
    // 「配当が生活費の半分以上なら生活費が下がる」が輪にならないよう、この条件で動く分は除いて計算する
    if (inPassive) return false;
    inPassive = true;
    try { return inRange(passiveIncome(c) / livingCost(c), v); } finally { inPassive = false; }
  },
  tradable_kinds: (c, v) => inRange(new Set(c.s.holdings.filter((h) => defOf(c, h).class === 'tradable').map((h) => h.id)).size, v),
  year_in_act: (c, v) => inRange(c.s.age - START_AGE - (actOf(c.s.age) - 1) * ACT_YEARS, v),
  good_times: (c, v) => !!eraPhase(c).good === v,
  // その資産の value の合計（20 歳の物価）
  asset_worth: (c, v) => inRange(c.s.holdings.filter((h) => h.id === v.asset).reduce((a, h) => a + h.value, 0) / c.s.price, v.range),
  stress_at_least_threshold: (c, v) => c.s.stress >= stat(c, v, HEALTH_BREAK),
  // 称号で使う
  survived: (c, v) => (c.s.age >= END_AGE) === v,
  yoyu: (c, v) => c.s.cash >= 0 && inRange(yoyuYears(c), v),
  asset_share: (c, v) => {
    const total = assetTotal(c);
    return total > 0 && inRange(c.s.holdings.filter((h) => h.id === v.asset).reduce((a, h) => a + h.value, 0) / total, v.range);
  },
};

export function flagValue(c: Ctx, key: string): PropValue {
  const f = c.s.flags[key];
  return f && c.s.age < f.until ? f.value : false;
}
function factorCheck(f: Ctx['s']['lastFactors'], v: Record<string, Range>): boolean {
  return !!f && Object.entries(v).every(([k, r]) => inRange((f as any)[k], r));
}

export function check(c: Ctx, cond: Cond | undefined, self: H): boolean {
  if (!cond) return true;
  for (const k in cond) if (!CONDITIONS[k](c, cond[k], self)) return false;
  return true;
}
