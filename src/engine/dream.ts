// ゴール。AI が中身を作る版では、プレイヤーが書いた夢がかなうこと。そうでなければ、総資産が GOAL に届くこと
import type { Ctx, Holding } from './types.ts';
import { goalTotal } from './derive.ts';
import { GOAL } from './rules.ts';

/** 中身を全部 AI が作る版か */
export const aiMode = (c: Ctx) => !!c.s.wish;

const dreamHolding = (c: Ctx): Holding | null => (c.s.dream?.asset ? c.s.holdings.find((h) => h.id === c.s.dream!.asset) ?? null : null);

/** ゲージがめざす額（総資産で数える）。夢が資産なら、その値段 */
export function goalTarget(c: Ctx): number {
  const d = c.s.dream;
  if (!d) return GOAL;
  return d.kind === 'money' ? d.amount : Math.max(1, (d.price ?? 0) * c.s.price);
}

/** 夢の資産を持っているなら、あと何年持てばかなうか。持っていなければ null */
export function holdLeft(c: Ctx): number | null {
  const h = dreamHolding(c);
  return h ? Math.max(0, c.s.dream!.hold - h.heldYears) : null;
}

/** ゴールに届いたか。total：数える総資産（決算のあとの値を渡す） */
export function reached(c: Ctx, total = goalTotal(c)): boolean {
  const d = c.s.dream;
  if (!d) return total >= GOAL;
  if (d.kind === 'money') return total >= d.amount;
  return holdLeft(c) === 0;
}

/** ゴールまでの近さ（0〜1）。資産の夢は、持てば半分、持ち続けた年数で残りが埋まる */
export function progress(c: Ctx, total = goalTotal(c)): number {
  const d = c.s.dream;
  if (d?.kind === 'asset') {
    const left = holdLeft(c);
    if (left !== null) return d.hold ? 0.5 + (0.5 * (d.hold - left)) / d.hold : 1;
    return Math.min(0.49, Math.max(0, total / goalTarget(c)) * 0.5);
  }
  return Math.min(1, Math.max(0, total / goalTarget(c)));
}
