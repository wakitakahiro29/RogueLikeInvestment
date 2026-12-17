// rule で決まっている数（docs/rule.md）。中身（event・資産・スキル・時代・夢）は AI が期ごとに作り、ここには書かない。
import type { Factor, Factors } from './types.ts';

export const START_AGE = 20;
export const END_AGE = 60;
/** 夢がまだ決まっていないとき（最初の期の中身を足す前）のゴール。1 ＝ 1 万円なので 1 億円。ゴールはふつう、プレイヤーの夢（dream.ts） */
export const GOAL = 10000;
export const ACT_YEARS = 10;
/** 金額の大きさ。数だけの金額（salary・生活費・event の額・値段）ぜんぶに掛かる。はじめの物価指数にする。小さいほど、貯金では届かない */
export const MONEY = 0.4;
export const START_CASH = 400;
export const LIVING_COST = 570;
/** ストレス 1 ごとに増える生活費 */
export const STRESS_LIVING = 8;
export const PENSION = 350;
export const PENSION_AGE = 65;
export const FOREVER = 999;

export const FACTORS: Factor[] = ['keiki', 'kinri', 'enyasu', 'inflation'];
export const FACTOR_NAMES: Record<Factor, string> = { keiki: '景気', kinri: '金利', enyasu: '円安', inflation: 'インフレ' };
const f = (keiki: number, kinri: number, enyasu: number, inflation: number): Factors => ({ keiki, kinri, enyasu, inflation });

/** 2d6 の表。ぶれは小さく、どちらへ動くかは時代（data/eras.json）がほぼ決める */
export function diceTable(sum: number): Factors {
  if (sum <= 3) return f(-10, -5, -5, 0);
  if (sum <= 5) return f(-5, 0, 0, 0);
  if (sum <= 8) return f(0, 0, 0, 0);
  if (sum <= 10) return f(5, 0, 0, 0);
  return f(10, 5, 5, 5);
}
export const FACTOR_LIMIT = 15;

/** 大暴落：景気がさらに落ちる分（%）。起きる段階と確率は data/eras.json の crash */
export const CRASH_KEIKI = -15;
/** 総資産がこの割合より大きく減った年は、ストレスが上がる */
export const DROP_STRESS = { drop: 0.2, stress: 2 };

/** どの道でも必ず取引所を通る年（期の何年目か） */
export const MARKET_YEARS = [0, 5];
export const REST_STRESS = -2;

export const STRESS_MAX = 10;
/** 体を壊すストレスの値。スキルなどで変わる */
export const HEALTH_BREAK = 7;
/** 追い風・向かい風の印をつける、1 年の見込み。kinds：おまかせで買う種類の数 */
export const WIND = { good: 0.06, bad: 0, kinds: 3 };
/** 金利。返すのは借りた次の年から。銀行は毎年同じ額ずつ、カードは最後の年に一括 */
export const BANK_RATE = 0.03;
export const CARD_RATE = 0.15;
export const CARD_LIMIT = 100;
export const MIN_VALUE_RATE = -0.95;

/** 返し終わるまでの年数 */
export const LOAN_YEARS = { bank: 10, card: 3 } as const;

/** engine_managed の資産。中身（残高）をエンジンが持つ */
export const MANAGED = { bank: 'bank_loan', card: 'card_loan' } as const;

/** スコア：届けば 100 ＋ 残した年数、届かなければ、いちばん近づいたときの割合（0〜1。99 点まで） */
export const scoreOf = (reached: boolean, age: number, ratio: number) =>
  reached ? 100 + Math.max(0, END_AGE - age) : Math.min(99, Math.floor(100 * Math.max(0, ratio)));
