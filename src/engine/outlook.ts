// 時代の見通しと、持っている資産のファクターの効き方。画面の説明と、自動 player の判断に使う。
import type { AssetDef, Chip, ChipGroup, Ctx, EraPhase, Factor, Factors, Holding } from './types.ts';
import { diceTable, FACTOR_LIMIT, FACTOR_NAMES, FACTORS } from './rules.ts';
import { defOf, eraPhase, exposures, isLocked, mtmOf, salaryOf, yieldRate } from './derive.ts';
import { check } from './cond.ts';
import { evaluate, money, number } from './expr.ts';
import { pct, signed } from './format.ts';
import { partChips } from './parts.ts';

export interface Outlook { mean: number; sd: number }

/** その段階での、各ファクターの平均とぶれ（標準偏差。%）。大暴落は入れない */
export function factorOutlook(phase: EraPhase, shifts: { add: Partial<Factors> }[] = []): Record<Factor, Outlook> {
  const out = {} as Record<Factor, Outlook>;
  for (const f of FACTORS) {
    const shift = shifts.reduce((a, x) => a + (x.add[f] ?? 0), 0);
    let mean = 0, square = 0;
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      const v = Math.max(-FACTOR_LIMIT, Math.min(FACTOR_LIMIT, diceTable(a + b)[f] + phase.bias[f] + shift));
      mean += v / 36;
      square += (v * v) / 36;
    }
    out[f] = { mean, sd: Math.sqrt(Math.max(0, square - mean * mean)) };
  }
  return out;
}
export const activeShifts = (c: Ctx) => c.s.shifts.filter((x) => c.s.age < x.until);
export const outlookNow = (c: Ctx) => factorOutlook(eraPhase(c), activeShifts(c));

/** まだ持っていない資産を、持ったつもりで計算するための仮の 1 枚。くじ引きで決まるプロパティは、引かずに 0 とする */
export function sample(c: Ctx, d: AssetDef, over: Record<string, any> = {}): Holding {
  const props = Object.fromEntries(Object.entries({ ...d.props, ...over }).map(([k, v]) => [k, JSON.stringify(v)?.includes('"random') ? 0 : evaluate(c, v, null)]));
  return { uid: -1, id: d.id, value: 0, bought: 0, net: 0, income: 0, props, heldYears: 0, downStreak: 0, lockUntil: 0, lockReason: '', boughtThisYear: 0, yieldMults: [], yieldAdds: [], cashflowAdds: [] };
}

/** 1 年の見込みの増え方（配当込み、% ではなく割合）。大暴落と event は入れない */
export function expectedReturn(c: Ctx, h: Holding, look = outlookNow(c)): number {
  const m = mtmOf(c, h);
  const x = exposures(c, h);
  return (m?.mu ?? 0) - (defOf(c, h).fee ?? 0) + yieldRate(c, h) + FACTORS.reduce((a, f) => a + ((x[f] ?? 0) * look[f].mean) / 100, 0);
}

export interface Exposure { total: number; money: Factors }
/** 流動資産と非流動資産（ロック中）の、それぞれの合計と、ファクターの効き方（money は value × 倍率の合計） */
export function exposureTotal(c: Ctx): { liquid: Exposure; locked: Exposure } {
  const zero = (): Exposure => ({ total: 0, money: { keiki: 0, kinri: 0, enyasu: 0, inflation: 0 } });
  const out = { liquid: zero(), locked: zero() };
  for (const h of c.s.holdings) {
    const d = defOf(c, h);
    if (d.class !== 'tradable') continue;
    const part = isLocked(c, h) ? out.locked : out.liquid;
    part.total += h.value;
    if (d.value_fixed) continue;
    const x = exposures(c, h);
    for (const f of FACTORS) part.money[f] += (x[f] ?? 0) * h.value;
  }
  return out;
}

const times = (x: number) => `${x < 0 ? '−' : ''}${Math.abs(x)}`;
export const exposureText = (x: Partial<Factors>) => FACTORS.filter((f) => x[f]).map((f) => `${FACTOR_NAMES[f]}×${times(x[f]!)}`);

/** 資産の性質を色つきの札にする。インカム（毎年の cash）・キャピタル（値動き）・そのほか の順 */
export function assetChips(c: Ctx, d: AssetDef, held?: Holding): Chip[] {
  const h = held ?? sample(c, d);
  const out: Chip[] = [];
  const put = (group: ChipGroup, text: string, tone: Chip['tone']) => out.push({ text, tone, group });
  // インカム
  const y = d.class === 'tradable' ? yieldRate(c, h) : 0;
  if (y > 0) put('income', h.value > 0 ? `配当・利子 ${pct(y)}（毎年 ${signed(h.value * y)}）` : `配当・利子 ${pct(y)}`, 'good');
  if (d.parts) { // その場で作った資産は、部品から札を作る
    const left = h.props.years_left;
    for (const x of partChips(c, { parts: d.parts, end: d.end }, Number(h.props.grown ?? 0), typeof left === 'number' ? left : undefined)) out.push(x);
  }
  for (const f of d.parts ? [] : d.cashflow ?? []) {
    if (!check(c, f.when, h)) continue;
    const v = f.kind === 'salary' ? salaryOf(c, h) : money(c, f.amount, h);
    if (Math.round(v)) put('income', `毎年 cash ${signed(v)}`, v > 0 ? 'good' : 'bad');
  }
  for (const a of h.cashflowAdds) put('income', `毎年 cash ${signed(a * c.s.price)}`, a > 0 ? 'good' : 'bad');
  // キャピタル
  if (d.class === 'tradable') {
    for (const t of exposureText(exposures(c, h))) put('capital', t, 'factor');
    const m = mtmOf(c, h), mu = (m?.mu ?? 0) - (d.fee ?? 0);
    if (mu) put('capital', `固定 年 ${pct(mu)}`, mu > 0 ? 'good' : 'bad');
    if (m?.vol) put('capital', `ぶれ ±${Math.round(m.vol * 100)}%`, 'plain');
    if (!m || (!m.vol && !mu && !Object.keys(m.x).length)) put('capital', '値段は動かない', 'plain');
  }
  // そのほか
  for (const m of d.parts ? [] : d.modifiers ?? []) {
    if (m.op !== 'add' || (m.when && !check(c, m.when, h))) continue;
    const v = number(c, m.value, h);
    if (m.stat === 'living_cost_add' && v) put('rule', `生活費 ${signed(v * c.s.price)}`, v < 0 ? 'good' : 'bad');
    if (m.stat === 'stress_per_year' && v) put('rule', `毎年ストレス ${signed(v)}`, v < 0 ? 'good' : 'bad');
  }
  if (h.uid >= 0) return out; // もう持っているものは、残りの年数を別に出す
  const lock = d.lock_on_acquire;
  if (lock) put('rule', `🔒 ${lock === 'forever' ? 'ずっと売れない' : lock.years ? `${lock.years} 年売れない` : `${lock.until_age} 歳まで売れない`}`, 'lock');
  if (d.surrender) put('rule', `解約すると value の ${Math.round(d.surrender * 100)}% が戻る`, 'plain');
  if (d.maturity_years) put('rule', `満期 ${d.maturity_years} 年`, 'lock');
  return out;
}
