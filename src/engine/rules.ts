// rule-v5 で決まっている数。資産・スキル・event の中身は data/*.json にあり、ここには書かない。
import type { Factor, Factors } from './types.ts';

export const START_AGE = 20;
export const END_AGE = 80;
/** ゴール：総資産（cash ＋ 流動資産 ＋ 非流動資産 − 借金）がこの額に届いたら、その年の決算でクリア。1 ＝ 1 万円なので 1 億円。物価では動かさない */
export const GOAL = 10000;
export const ACT_YEARS = 15;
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

/** node の種類と、年代ごとの出やすさ（20 代〜70 代） */
export const NODE_TYPES: Record<string, { mark: string; name: string; weights: number[] }> = {
  work: { mark: '仕', name: '仕事', weights: [4, 4, 3, 3, 1, 0] },
  family: { mark: '族', name: '家族', weights: [1, 3, 4, 3, 2, 2] },
  life: { mark: '暮', name: '暮らし', weights: [2, 2, 2, 2, 3, 3] },
  money: { mark: '金', name: 'お金', weights: [2, 2, 2, 3, 3, 2] },
  era: { mark: '時', name: '時代', weights: [3, 3, 3, 3, 3, 3] },
  chance: { mark: '賭', name: 'チャンス', weights: [2, 2, 1, 1, 1, 0] },
  market: { mark: '取', name: '取引所', weights: [6, 6, 6, 6, 6, 6] },
  rich: { mark: '富', name: '富裕層', weights: [0, 1, 2, 2, 2, 2] },
  rest: { mark: '休', name: '休み', weights: [1, 1, 1, 2, 3, 4] },
};
/** かならず来る大きな出費の node */
export const TRIAL = { mark: '危', name: '大きな出費' };
/** 取引所が開く node。ほかの年は、売り買いも借金もできない */
export const TRADE_NODES = ['market', 'rich'];
/** どの道でも必ず取引所を通る年（期の何年目か）。節目と重なったら、となりの年にずらす */
export const MARKET_YEARS = [0, 10];
export const FALLBACK_PILE = 'life';
export const REST_STRESS = -2;
/** 確率で起きる自動の event は、一度起きたら、この年数は起きない */
export const AUTO_GAP = 3;
/** 同じ event は、この年数がたつまで出さない（必ず起きるものは別） */
export const EVENT_COOLDOWN = 6;

/** 幸福度。high 以上なら毎年ストレス −1、low 以下なら ＋1。score：幸福度 1 ごとにスコアに足す数 */
export const HAPPY = { start: 5, max: 10, high: 8, low: 2, score: 3 };
export const STRESS_MAX = 10;
/** 体を壊すストレスの値。スキルなどで変わる */
export const HEALTH_BREAK = 7;
export const OFFER_COUNT = 5;
/** 追い風・向かい風の印をつける、1 年の見込み。kinds：おまかせで買う種類の数 */
export const WIND = { good: 0.06, bad: 0, kinds: 3 };
/** 富裕層マーケットの値段の段。段ごとに 1 つ並ぶ */
export const SHOP_TIERS = [0, 1, 2, 3, 4];
export const SKILL_CHOICES = 3;
/** スキルをもらう年（このほか、期の終わりに boss スキル） */
export const SKILL_AGES = [25, 30, 40, 45, 55];

/** 金利。返すのは借りた次の年から。銀行は毎年同じ額ずつ、カードは最後の年に一括 */
export const BANK_RATE = 0.03;
export const CARD_RATE = 0.15;
export const CARD_LIMIT = 100;
export const MIN_VALUE_RATE = -0.95;

/** 返し終わるまでの年数 */
export const LOAN_YEARS = { bank: 10, card: 3 } as const;

/** engine_managed の資産。中身（残高）をエンジンが持つ */
export const MANAGED = { bank: 'bank_loan', card: 'card_loan' } as const;

/** スコア：届けば 100 ＋ 残した年数、届かなければ、いちばん近づいたときの割合。どちらも幸福度 × 3 を足す（届かなければ 99 まで。破産したら足さない） */
export const scoreOf = (reached: boolean, age: number, best: number, happy: number) =>
  reached ? 100 + Math.max(0, END_AGE - age) + happy * HAPPY.score
    : Math.min(99, Math.floor((100 * Math.max(0, best)) / GOAL) + happy * HAPPY.score);
