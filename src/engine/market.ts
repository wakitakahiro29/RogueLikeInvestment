// 取引所：候補、買う、売る、借りる
import type { AssetDef, Ctx, Holding, Shop } from './types.ts';
import { CRASH_KEIKI, LOAN_YEARS, MANAGED, OFFER_COUNT, SHOP_TIERS, WIND } from './rules.ts';
import { actOf, bankLimit, cardLimit, defOf, eraNow, eraPhase, exposures, isLocked, livingCost, loanBalance, loansOf, pendingTotal } from './derive.ts';
import { check } from './cond.ts';
import { expectedReturn, sample } from './outlook.ts';
import { buyAsset, createHolding, sellPart } from './holdings.ts';
import { shuffle, stream } from './rng.ts';
import { sources, stat } from './stats.ts';
import { aiMode } from './dream.ts';

const EPS = 0.01;

export function canAppear(c: Ctx, d: AssetDef): boolean {
  if (d.engine_managed) return false;
  const open = d.appear.acts?.includes(actOf(c.s.age)) || d.appear.eras?.includes(eraNow(c));
  if (!open || !check(c, d.requires, null)) return false;
  return d.class === 'tradable' || !c.s.holdings.some((h) => h.id === d.id);
}

/** 取引所に並ぶもの。追い風で、ロックされないものが出せるなら、かならず 1 つは入れる。追い風の順に並べる */
export function makeOffers(c: Ctx): string[] {
  // AI が中身を作る版では、その期に作った資産だけを並べる（作れなかった期は、ふつうの資産）
  const made = aiMode(c) ? c.db.assets.filter((d) => d.tags.includes('made') && d.class === 'tradable' && canAppear(c, d)) : [];
  const count = made.length ? made.length : OFFER_COUNT + stat(c, 'market_offer_count', 0);
  const forced = [...new Set(c.s.offers.map((o) => o.asset))]
    .filter((id) => check(c, c.db.asset.get(id)!.requires, null));
  const pool = shuffle(stream(c.s.seed, 'offer', c.s.age), (made.length ? made : c.db.assets.filter((d) => canAppear(c, d))).map((d) => d.id));
  const gust = new Map([...forced, ...pool].map((id) => { const d = c.db.asset.get(id)!; return [id, d.class === 'tradable' ? wind(c, sample(c, d)) : 0]; }));
  const fair = (id: string) => gust.get(id)! > 0 && !c.db.asset.get(id)!.lock_on_acquire;
  const list = [...forced];
  const sure = list.some(fair) ? undefined : pool.find(fair);
  if (sure) list.push(sure);
  for (const id of pool) if (list.length < count && !list.includes(id)) list.push(id);
  return list.sort((a, b) => gust.get(b)! - gust.get(a)!);
}

export function buy(c: Ctx, id: string, amount: number): boolean {
  if (!c.s.candidates.includes(id)) return false;
  const d = c.db.asset.get(id)!;
  if (d.class !== 'tradable') {
    if (!canAppear(c, d)) return false;
    buyAsset(c, id, 0);
    c.s.candidates = c.s.candidates.filter((x) => x !== id);
    return true;
  }
  const a = Math.min(amount, c.s.cash);
  if (!(a >= EPS)) return false;
  buyAsset(c, id, a);
  return true;
}

// ---------- 富裕層マーケット：大金で買うもの ----------
export const shopOf = (c: Ctx, id: string): Shop => (c.db.skill.get(id) ?? c.db.asset.get(id))!.shop!;
export const shopPrice = (c: Ctx, id: string) => shopOf(c, id).price * c.s.price;
/** 値段の段ごとに、まだ持っていないものを 1 つずつ */
export function makeShop(c: Ctx): string[] {
  const ids = [...c.db.skills.filter((k) => k.shop && !c.s.skills.includes(k.id)), ...c.db.assets.filter((d) => d.shop && (d.class === 'tradable' || !c.s.holdings.some((h) => h.id === d.id)))].map((x) => x.id);
  const list = shuffle(stream(c.s.seed, 'shop', c.s.age), ids);
  return SHOP_TIERS.flatMap((t) => list.find((id) => shopOf(c, id).tier === t) ?? []);
}
/** 代金を払う。売れる資産は、最低の額より多くも買える。資産はここで手に入り、スキルは呼ぶ側で渡す */
export function payShop(c: Ctx, id: string, amount = 0): boolean {
  const price = shopPrice(c, id);
  if (!c.s.shop?.includes(id) || c.s.cash < price - EPS) return false;
  const d = c.db.asset.get(id);
  if (d?.class === 'tradable') { buyAsset(c, id, Math.min(c.s.cash, Math.max(price, amount))); return true; }
  c.s.cash -= price;
  if (d) createHolding(c, id, { paid: price });
  c.s.shop = c.s.shop.filter((x) => x !== id);
  return true;
}

/** ロックされておらず、いつでも value のまま売れる */
export const isLiquid = (c: Ctx, h: Holding) => sellRatio(c, h) > 0 && !isLocked(c, h);
/** 積立で買える資産 */
export const autoInvestChoices = (c: Ctx) =>
  c.db.assets.filter((d) => d.class === 'tradable' && canAppear(c, d) && !d.maturity_years && !d.lock_on_acquire).map((d) => d.id);

/** 今売ると value の何倍の cash になるか。売れないなら 0 */
export function sellRatio(c: Ctx, h: Holding): number {
  const d = defOf(c, h);
  if (d.class !== 'tradable' || h.value <= 0) return 0;
  if (!isLocked(c, h)) return 1;
  if (d.lock_on_acquire === 'forever') return 0;
  let best = d.surrender ?? 0;
  for (const { mod } of sources(c, 'locked_sell_ratio')) {
    if (mod.filter?.per_year && c.s.lockedSells >= mod.filter.per_year) continue;
    best = Math.max(best, Number(mod.value));
  }
  return best;
}
export function sell(c: Ctx, uid: number, amount: number): boolean {
  const h = c.s.holdings.find((x) => x.uid === uid);
  if (!h) return false;
  const ratio = sellRatio(c, h);
  if (ratio <= 0 || !(amount >= EPS)) return false;
  const a = Math.min(amount, h.value);
  if (isLocked(c, h) && ratio !== defOf(c, h).surrender) c.s.lockedSells++;
  sellPart(c, h, a / h.value, a * ratio);
  return true;
}

// ---------- おまかせ ----------
/** 今の時代に合うか。1 ＝ 追い風、-1 ＝ 向かい風 */
export function wind(c: Ctx, h: Holding): -1 | 0 | 1 {
  const r = expectedReturn(c, h) + (eraPhase(c).crash ?? 0) * (CRASH_KEIKI / 100) * (exposures(c, h).keiki ?? 0);
  return r >= WIND.good ? 1 : r <= WIND.bad ? -1 : 0;
}
export interface Suggestion { sell: Holding[]; buy: { id: string; amount: number }[] }
/** おまかせ：向かい風のものを売り、追い風のものを同じ額ずつ買う。1 年分の生活費と、ロックされる資産には手を出さない */
export function suggest(c: Ctx): Suggestion {
  const own = (h: Holding) => { const d = defOf(c, h); return !d.appear.source || d.tags.includes('rare'); };
  const out = c.s.holdings.filter((h) => isLiquid(c, h) && own(h) && wind(c, h) < 0);
  const free = c.s.cash + out.reduce((a, h) => a + h.value, 0) + Math.min(0, pendingTotal(c)) - livingCost(c);
  const list = c.s.candidates.map((id) => c.db.asset.get(id)!).filter((d) => d.class === 'tradable' && !d.lock_on_acquire)
    .map((d) => ({ d, h: sample(c, d) })).filter((x) => wind(c, x.h) > 0)
    .sort((a, b) => expectedReturn(c, b.h) - expectedReturn(c, a.h)).slice(0, WIND.kinds);
  return { sell: out, buy: free > 1 ? list.map((x) => ({ id: x.d.id, amount: free / list.length })) : [] };
}

// ---------- 借金 ----------
export type LoanKind = 'bank' | 'card';
export const loanRoom = (c: Ctx, kind: LoanKind) =>
  Math.max(0, (kind === 'bank' ? bankLimit(c) : cardLimit(c)) - loanBalance(c, MANAGED[kind]));

/** 借りる。同じ年に借りた分は 1 つにまとめる。返すのは決算で自動（derive の pendingItems） */
export function borrow(c: Ctx, kind: LoanKind, amount: number): boolean {
  const a = Math.min(amount, loanRoom(c, kind));
  if (!(a >= EPS)) return false;
  const h = loansOf(c, MANAGED[kind]).find((x) => x.heldYears === 0) ?? createHolding(c, MANAGED[kind], { props: { balance: 0, years_left: LOAN_YEARS[kind] } });
  h.props.balance = Number(h.props.balance) + a;
  c.s.cash += a;
  h.net += a;
  return true;
}
