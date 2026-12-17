// ゴール：プレイヤーが書いた夢がかなうこと。夢のかけらを全部そろえ、30 代からの夢の event で夢の資産を手に入れた年の決算でかなう
// 夢が決まる前（最初の期の中身を足す前）だけ、総資産が GOAL に届くことをゴールにする
import type { Ctx } from './types.ts';
import { goalTotal } from './derive.ts';
import { GOAL } from './rules.ts';

const has = (c: Ctx, id: string) => c.s.holdings.some((h) => h.id === id);

/** 夢の値段（今の物価） */
export function goalTarget(c: Ctx): number {
  const d = c.s.dream;
  return d ? Math.max(1, d.price * c.s.price) : GOAL;
}

/** 持っている夢のかけらの数 */
export const piecesHeld = (c: Ctx): number => (c.s.dream?.pieces ?? []).filter((id) => has(c, id)).length;

/** ゴールに届いたか。total：数える総資産（夢が決まる前だけ使う） */
export function reached(c: Ctx, total = goalTotal(c)): boolean {
  const d = c.s.dream;
  return d ? has(c, d.asset) : total >= GOAL;
}

/** ゴールまでの近さ（0〜1）。かけら 1 つと、夢の値段までのお金を、同じ重さで数える */
export function progress(c: Ctx, total = goalTotal(c)): number {
  const d = c.s.dream;
  if (!d) return Math.min(1, Math.max(0, total / GOAL));
  if (reached(c)) return 1;
  const money = Math.min(1, Math.max(0, total / goalTarget(c)));
  return Math.min(0.99, (piecesHeld(c) + money) / (d.pieces.length + 1));
}
