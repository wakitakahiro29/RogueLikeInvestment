// データ（json）の形と、ゲームの状態の形。
import type { Part } from './parts.ts';

export type Factor = 'keiki' | 'kinri' | 'enyasu' | 'inflation';
export type Factors = Record<Factor, number>; // % の整数
export type PropValue = number | string | boolean;
export type Props = Record<string, PropValue>;
export type Expr = number | string | boolean | { [k: string]: any };
export interface Range { min?: number; max?: number; eq?: PropValue; mod?: number }
export type Cond = { [k: string]: any };
export type Effect = { [k: string]: any };

export interface Modifier {
  stat: string;
  op: 'add' | 'mul' | 'max' | 'min' | 'set';
  value: any;
  when?: Cond;
  filter?: { [k: string]: any };
}
export interface Mtm { mu: number; x: Partial<Factors>; vol: number }

/** 富裕層マーケットに並ぶものの値段（20 歳の物価）と段 */
export interface Shop { price: number; tier: number }
export interface AssetDef {
  id: string;
  name: string;
  class: 'tradable' | 'non_tradable' | 'liability';
  tags: string[];
  text: string;
  appear: { acts?: number[]; eras?: string[]; source?: string };
  shop?: Shop; // 大金で買うもの。tradable なら price は最低の額
  requires?: Cond;
  mtm?: Mtm;
  mtm_by_prop?: { prop: string; cases: Record<string, Mtm> };
  fee?: number;
  yield?: Expr;
  quit?: boolean; // 取引所の年に、自分でやめられる
  surrender?: number; // ロック中でも、value のこの割合で解約できる（保険）
  lock_on_acquire?: 'forever' | { years?: number; until_age?: number };
  value_fixed?: boolean;
  maturity_years?: number;
  on_maturity?: Effect[];
  props?: Record<string, Expr>;
  prop_range?: Record<string, [number, number]>;
  cashflow?: { when?: Cond; amount: Expr; kind?: string; adds_value?: boolean; reduces_value?: boolean }[];
  modifiers?: Modifier[];
  tick?: Effect[];
  balance?: Expr;
  expire_when?: Cond;
  luck?: Luck[]; // 年のはじめに、毎年 p で起きること
  parts?: Part[]; // その場で作った資産の部品。札はここから出す
  end?: number; // その場で作った資産が、なくなる年の cash
  engine_managed?: boolean;
  industries?: Record<string, { name: string; x: Partial<Factors>; promotion_mult?: number }>;
  stages?: { order: string[]; years: number };
  add_job_exposure?: boolean;
  buy_bonus?: number;
  on_era_end?: { era: string; effects: Effect[] };
}
export interface Luck { p: number; effects: Effect[]; text: string; when?: Cond }
/** この人生のために、その場で作ったもの（made.ts）。count は、何回作ったか */
export interface Made { count: number; assets: AssetDef[]; skills: SkillDef[]; events: EventDef[]; eras?: EraDef[] }
/** プレイヤーが書いた夢と世界（AI が中身を作る版）。dream は、AI がゴールに直したもの */
export interface Wish { dream: string; world: string }
/** money：総資産が amount に届けばかなう。asset：資産 asset を hold 年持てばかなう。price はその値段（20 歳の物価。ゲージに使う） */
export interface Dream { name: string; text: string; kind: 'money' | 'asset'; amount: number; asset?: string; hold: number; price?: number }
export interface EraPhase { from: number; name: string; bias: Factors; crash?: number; good?: boolean } // good：景気のよい段階
export interface ActDef { title: string; text: string }
export interface EraDef { id: string; text: string; hint: string; deposit: number; loan: number; phases: EraPhase[]; first?: boolean } // first：第 1 期はいつもこの時代
export interface SkillDef {
  id: string; name: string; group: string; boss: boolean; text: string; source?: string; shop?: Shop;
  modifiers: Modifier[]; on_acquire?: Effect[];
}
export interface OptionDef { label: string; effects: Effect[]; text: string; cond?: Cond }
export interface EventDef {
  id: string; name: string; pile: string; source_asset?: string; age?: number; cond?: Cond;
  chance?: number; timing?: string; weight?: number; once?: boolean;
  text: string; effects?: Effect[]; options?: OptionDef[]; after?: string;
  scene?: string; // その場で作った event の場面（data/scenes.json と同じ書き方）
}
export interface EndingDef { id: string; name: string; cond: Cond }
export interface LifeTitleDef { id: string; name: string; group: string; rarity: number; timing: 'end' | 'ever'; text: string; cond: Cond }

export interface Db {
  assets: AssetDef[]; asset: Map<string, AssetDef>;
  skills: SkillDef[]; skill: Map<string, SkillDef>;
  events: EventDef[]; event: Map<string, EventDef>;
  eras: EraDef[]; era: Map<string, EraDef>; acts: ActDef[];
  endings: EndingDef[]; lives: LifeTitleDef[];
  propLabels: Record<string, string>; propMoney: string[]; // 20 歳の物価で持っている額
  propValues: Record<string, Record<string, string>>;
}

/** 持っている資産 1 枚 */
export interface Holding {
  uid: number;
  id: string;
  value: number;
  bought: number;
  net: number; // これまでの収支
  income: number; // そのうち、配当・利子や毎年の cash（インカム）
  props: Props;
  heldYears: number;
  downStreak: number;
  lockUntil: number; // この年齢になるまで売れない
  lockReason: string;
  boughtThisYear: number;
  yieldMults: { mult: number; until: number }[];
  yieldAdds: { add: number; until: number }[];
  cashflowAdds: number[]; // 20 歳の物価
}

export type Tone = 'good' | 'bad' | 'plain' | 'factor' | 'lock';
/** group：資産の性質の札を、インカム（毎年の cash）・キャピタル（値動き）・そのほか に分ける */
export type ChipGroup = 'income' | 'capital' | 'rule';
export interface Chip { text: string; tone: Tone; group?: ChipGroup }
export interface Entry { label: string; amount: number; uid?: number; kind?: string }

export interface CurrentEvent {
  eventId: string | null; // null は知らせだけ（later の結果など）
  title: string;
  text: string;
  why: string; // 起きた理由
  uid: number | null;
  stage: 'choose' | 'result';
  options: number[];
  texts: string[];
  chips: Chip[];
}

/** 選択肢のない出来事と、選んだ結果。決算と取引所の画面でまとめて見せる */
export interface News { title: string; text: string; why: string; chips: Chip[]; choice?: string }
export interface MtmPart { label: string; pct: number; factor?: Factor }
export interface MtmRow { locked: boolean; uid: number; name: string; pct: number; diff: number; base: number; parts: MtmPart[] }
export interface Report {
  age: number;
  factors: Factors;
  crash: boolean;
  cashBefore: number;
  cashAfter: number;
  items: Entry[];
  rows: MtmRow[];
  news: News[];
  sold: { name: string; amount: number }[]; // cash が足りず、自動で売った流動資産
  assetBefore: number;
  assetAfter: number;
  liquidBefore: number; // 流動資産額。ロックの解けた資産は、解けた年の liquidAfter に入る
  liquidAfter: number;
  lockedBefore: number; // 非流動資産（ロック中）
  lockedAfter: number;
  unlocked: { name: string; value: number; gain: number }[]; // この決算でロックが解けた資産と、これまでの値動き
  stressBefore: number;
  stressAfter: number;
  livingCost: number;
  bankrupt: boolean;
  goalBefore: number; // ゴールに数える額（総資産 − 借金）
  goalAfter: number;
}

export interface Ending {
  age: number; reached: boolean; bankrupt: boolean; best: number; score: number; // best：いちばん多かったときの、ゴールに数える額
  endingName: string; lifeName: string; titles: string[];
}

export type Phase = 'map' | 'event' | 'skill' | 'pension' | 'market' | 'settlement' | 'end';

export interface MapNode { type: string; next: number[]; event?: string } // event：このマスで出る、その場で作った event
export interface GameMap { act: number; rows: MapNode[][] }

export interface State {
  version: number;
  seed: number;
  phase: Phase;
  age: number;
  cash: number;
  stress: number;
  price: number;
  eras: string[];
  map: GameMap;
  path: number[]; // 今の期で選んだ列
  lastFactors: Factors | null;
  thisFactors: Factors | null; // 決算の間だけ
  nextUid: number;
  rngCount: number;
  holdings: Holding[];
  skills: string[];
  livingAdds: { amount: number; label: string; until: number }[];
  livingMults: { mult: number; label: string; until: number }[];
  flows: { label: string; amount: number; indexed: boolean; until: number }[];
  salaryMults: { mult: number; label: string; until: number }[];
  modifiers: { mod: Modifier; label: string; until: number }[];
  later: { age: number; effects: Effect[]; text?: string; label: string; uid: number | null }[];
  repeats: { until: number; effects: Effect[]; label: string; uid: number | null }[];
  queuedEvents: { age: number; event: string; uid: number | null }[];
  shifts: { add: Partial<Factors>; until: number; label: string }[]; // 何年か続くファクターのずれ
  offers: { asset: string }[]; // 次の取引所に必ず並ぶ
  skillOffers: string[];
  flags: Record<string, { value: PropValue; until: number }>;
  counters: Record<string, number>;
  seen: Record<string, number>;
  seenAge: Record<string, number>; // 最後に起きた年齢
  log: { age: number; event: string; option: string | null }[];
  made?: Made;
  wish?: Wish; // あれば、中身を全部 AI が作る版
  dream?: Dream;
  best?: number; // 夢にいちばん近づいた割合（0〜1）
  shop?: string[]; // 今年の富裕層マーケットに並んでいるもの（スキルか資産の id）
  ledger: Entry[]; // 今年もう動いた cash
  current: CurrentEvent | null;
  queue: CurrentEvent[]; // このあと見せる event
  autoList: { event: string; uid: number | null }[] | null;
  lastAuto: number; // 確率で起きる自動の event が、最後に起きた年齢
  notes: News[]; // 今年の出来事
  retries: number; // 取引所からやり直した回数
  candidates: string[]; // 取引所の候補、またはスキルの候補
  bets: { stake: number; factor: Factor; leverage: number }[];
  contests: { min: number; prize: number }[];
  lockedSells: number;
  autoInvestTarget: string | null;
  pensionStart: number | null;
  pensionMult: number;
  everTitles: string[];
  assetTotalLast: number;
  report: Report | null;
  ending: Ending | null;
  history: { age: number; cash: number; assets: number; debt: number }[];
}

/** 1 回の計算で使い回すもの */
export interface Ctx { db: Db; s: State }
