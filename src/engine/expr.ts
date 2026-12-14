// 式（schema 6 章）
import type { Ctx, Expr, Holding } from './types.ts';
import { assetTotal, liquidTotal, eraNow, livingCost, salary } from './derive.ts';
import { stream, int, pick } from './rng.ts';

/** 効果やプロパティで使う乱数。呼ぶたびに次の値になる */
export function nextRng({ s }: Ctx) {
  return stream(s.seed, 'fx', s.age, s.rngCount++);
}

export const VARS: Record<string, (c: Ctx) => number> = {
  salary: (c) => salary(c),
  living_cost: (c) => livingCost(c),
  price_index: (c) => c.s.price,
  cash: (c) => Math.max(0, c.s.cash),
  stress: (c) => c.s.stress,
  age: (c) => c.s.age,
  asset_total: (c) => assetTotal(c),
  liquid_total: (c) => liquidTotal(c),
  'factor_last.keiki': (c) => (c.s.lastFactors?.keiki ?? 0) / 100,
  'factor_last.kinri': (c) => (c.s.lastFactors?.kinri ?? 0) / 100,
  'factor_last.enyasu': (c) => (c.s.lastFactors?.enyasu ?? 0) / 100,
  'factor_last.inflation': (c) => (c.s.lastFactors?.inflation ?? 0) / 100,
};

type H = Holding | null;
const list = (c: Ctx, v: Expr[], self: H) => v.map((x) => number(c, x, self));

export const EXPRESSIONS: Record<string, (c: Ctx, v: any, self: H) => any> = {
  var: (c, v) => VARS[v](c),
  prop: (_c, v, self) => self?.props[v] ?? 0,
  asset_prop: (c, [id, key]) => c.s.holdings.find((h) => h.id === id)?.props[key] ?? 0,
  value: (_c, _v, self) => self?.value ?? 0,
  bought: (_c, _v, self) => self?.bought ?? 0,
  mul: (c, v, self) => list(c, v, self).reduce((a, b) => a * b, 1),
  add: (c, v, self) => list(c, v, self).reduce((a, b) => a + b, 0),
  max: (c, v, self) => Math.max(...list(c, v, self)),
  min: (c, v, self) => Math.min(...list(c, v, self)),
  era_map: (c, v) => v[eraNow(c)] ?? 0,
  random: (c, [lo, hi]) => int(nextRng(c), lo, hi),
  random_choice: (c, v) => pick(nextRng(c), v as any[]),
};

export function evaluate(c: Ctx, x: Expr, self: H): any {
  if (x === null || typeof x !== 'object') return x;
  const key = Object.keys(x)[0];
  return EXPRESSIONS[key](c, (x as any)[key], self);
}
export const number = (c: Ctx, x: Expr, self: H): number => Number(evaluate(c, x, self)) || 0;

/** お金の式。数だけなら 20 歳の物価なので、物価指数を掛ける（schema 1 章） */
export const money = (c: Ctx, x: Expr, self: H): number =>
  typeof x === 'number' ? x * c.s.price : number(c, x, self);
