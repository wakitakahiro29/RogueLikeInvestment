// 資産を手に入れる・売る・手放す
import type { Ctx, Expr, Holding, PropValue } from './types.ts';
import { FOREVER } from './rules.ts';
import { isLocked } from './derive.ts';
import { evaluate, money } from './expr.ts';

export function bump(c: Ctx, key: string, add = 1) {
  c.s.counters[key] = (c.s.counters[key] ?? 0) + add;
}

export function createHolding(c: Ctx, id: string, opt: { value?: number; paid?: number; props?: Record<string, Expr>; self?: Holding | null } = {}): Holding {
  const d = c.db.asset.get(id)!;
  const props: Record<string, PropValue> = {};
  for (const [k, v] of Object.entries({ ...d.props, ...opt.props })) props[k] = evaluate(c, v, opt.self ?? null);
  const lock = d.lock_on_acquire;
  const h: Holding = {
    uid: c.s.nextUid++, id, value: opt.value ?? 0, bought: opt.value ?? 0, net: -(opt.paid ?? 0), income: 0, props,
    heldYears: 0, downStreak: 0,
    lockUntil: lock === 'forever' ? FOREVER : lock?.until_age ?? (lock?.years ? c.s.age + lock.years : 0),
    lockReason: '', boughtThisYear: 0, yieldMults: [], yieldAdds: [], cashflowAdds: [],
  };
  c.s.holdings.push(h);
  bump(c, `gain.${id}`);
  return h;
}

export function removeHolding(c: Ctx, h: Holding) {
  c.s.holdings = c.s.holdings.filter((x) => x.uid !== h.uid);
}

/** 満期やロックのある資産は、買った年ごとに別の card にする */
const perLot = (c: Ctx, id: string) => {
  const d = c.db.asset.get(id)!;
  return !!d.maturity_years || !!d.lock_on_acquire;
};

/** cash で買う。cash は呼ぶ側で確かめる */
export function buyAsset(c: Ctx, id: string, amount: number, opt: { free?: boolean } = {}): Holding {
  const d = c.db.asset.get(id)!;
  if (!opt.free) c.s.cash -= amount;
  bump(c, `buy.${id}`);
  if (d.class !== 'tradable') return createHolding(c, id);
  const value = amount * (1 + (d.buy_bonus ?? 0));
  const same = c.s.holdings.find((h) => h.id === id && !isLockedOld(c, h) && (!perLot(c, id) || h.heldYears === 0));
  const h = same ?? createHolding(c, id);
  if (!same) { h.bought = 0; h.value = 0; }
  h.value += value;
  h.bought += value;
  h.net -= amount;
  h.boughtThisYear += value;
  return h;
}
const isLockedOld = (c: Ctx, h: Holding) => isLocked(c, h) && h.heldYears > 0;

/** value の一部（または全部）を手放し、cash を受け取る */
export function sellPart(c: Ctx, h: Holding, share: number, received: number): void {
  h.net += received;
  c.s.cash += received;
  if (share >= 0.9999) { removeHolding(c, h); return; }
  h.value *= 1 - share;
  h.bought *= 1 - share;
  h.boughtThisYear *= 1 - share;
}

export function moneyOr(c: Ctx, x: Expr | undefined, self: Holding | null, fallback: number): number {
  return x === undefined ? fallback : money(c, x, self);
}
