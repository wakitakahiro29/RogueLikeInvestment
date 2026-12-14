// 状態から計算で出るもの（salary、生活費、配当、ローンの枠など）
import type { AssetDef, Ctx, Entry, Factor, Factors, Holding } from './types.ts';
import { ACT_YEARS, BANK_RATE, CARD_LIMIT, CARD_RATE, FACTORS, LIVING_COST, MANAGED, PENSION, PENSION_AGE, START_AGE, STRESS_LIVING } from './rules.ts';
import { check, flagValue } from './cond.ts';
import { money, number } from './expr.ts';
import { combine, forAsset, setting, sources, stat } from './stats.ts';

export const defOf = (c: Ctx, h: Holding): AssetDef => c.db.asset.get(h.id)!;
export const actOf = (age: number) => Math.min(4, Math.floor((age - START_AGE) / ACT_YEARS) + 1);
export const eraNow = (c: Ctx) => c.s.eras[actOf(c.s.age) - 1];
export const eraDef = (c: Ctx) => c.db.era.get(eraNow(c))!;
export const yearInAct = (c: Ctx) => (c.s.age - START_AGE) % ACT_YEARS;
/** 時代の中の、今の段階 */
export const eraPhase = (c: Ctx) => eraDef(c).phases.filter((p) => p.from <= yearInAct(c)).at(-1)!;
export const isLocked = (c: Ctx, h: Holding) => c.s.age < h.lockUntil;
/** 借金は、借りた年ごとに 1 つの資産として持つ */
export const loansOf = (c: Ctx, id: string) => c.s.holdings.filter((h) => h.id === id);
export const loanBalance = (c: Ctx, id: string) => loansOf(c, id).reduce((a, h) => a + Number(h.props.balance ?? 0), 0);
const isTradable = (c: Ctx, h: Holding) => defOf(c, h).class === 'tradable';

// ---------- 仕事 ----------
export const isSalaried = (d: AssetDef) => !!d.cashflow?.some((f) => f.kind === 'salary');
export interface WorkAfter { salary_mult: number; stress_per_year: number }
/** 65 歳からの働き方。flag work_until（再雇用）か stat work_after_65（生涯現役）がなければ salary は出ない */
export function workMode(c: Ctx): { works: boolean; after: WorkAfter | null } {
  if (c.s.age < PENSION_AGE || c.s.age < Number(flagValue(c, 'work_until'))) return { works: true, after: null };
  const after = setting<WorkAfter>(c, 'work_after_65');
  return { works: !!after, after };
}
export function jobExposure(c: Ctx): Partial<Factors> {
  const x: Partial<Factors> = {};
  for (const h of c.s.holdings) {
    const ind = defOf(c, h).industries?.[String(h.props.industry)];
    for (const f of FACTORS) if (ind?.x[f]) x[f] = (x[f] ?? 0) + ind.x[f]!;
  }
  return x;
}
export function salaryOf(c: Ctx, h: Holding): number {
  const d = defOf(c, h);
  if (!isSalaried(d)) return 0;
  const mode = workMode(c);
  if (!mode.works) return 0;
  const ind = d.industries?.[String(h.props.industry)];
  let move = 0;
  for (const f of FACTORS) {
    const x = (ind?.x[f] ?? 0) + stat(c, 'salary_exposure_add', 0, (q) => q.factor === f);
    move += (x * (c.s.lastFactors?.[f] ?? 0)) / 100;
  }
  let v = Number(h.props.salary) * Math.max(0, 1 + move) * stat(c, 'salary_mult', 1);
  for (const m of c.s.salaryMults) if (c.s.age < m.until) v *= m.mult;
  return v * (mode.after?.salary_mult ?? 1);
}
export const salary = (c: Ctx) => c.s.holdings.reduce((a, h) => a + salaryOf(c, h), 0);

// ---------- 生活費 ----------
/** ストレスで増えている生活費 */
export const stressLiving = (c: Ctx) => c.s.stress * STRESS_LIVING * c.s.price * stat(c, 'stress_living_cost_mult', 1);
export function livingCost(c: Ctx): number {
  let v = combine(c, LIVING_COST * c.s.price, sources(c, 'living_cost_add'), true) + stressLiving(c);
  for (const a of c.s.livingAdds) if (c.s.age < a.until) v += a.amount * c.s.price;
  for (const m of c.s.livingMults) if (c.s.age < m.until) v *= m.mult;
  return Math.max(10 * c.s.price, v * stat(c, 'living_cost_mult', 1));
}

// ---------- 配当・年金 ----------
export function yieldRate(c: Ctx, h: Holding): number {
  const d = defOf(c, h);
  let y = d.yield === undefined ? 0 : number(c, d.yield, h);
  for (const a of h.yieldAdds) if (c.s.age < a.until) y += a.add;
  for (const { mod } of sources(c, 'yield_add_per_held_year', (f) => y >= (f.min_yield ?? 0))) {
    y += Math.min(mod.filter?.cap ?? Infinity, h.heldYears * Number(mod.value));
  }
  for (const m of h.yieldMults) if (c.s.age < m.until) y *= m.mult;
  return y;
}
export const yieldOf = (c: Ctx, h: Holding) => h.value * yieldRate(c, h);
export function pension(c: Ctx): number {
  const start = c.s.pensionStart ?? PENSION_AGE;
  return c.s.age >= start ? PENSION * c.s.price * c.s.pensionMult : 0;
}
export function assetFlows(c: Ctx, h: Holding, kind?: string) {
  return (defOf(c, h).cashflow ?? [])
    .filter((f) => (kind === undefined || f.kind === kind) && check(c, f.when, h))
    .map((f) => ({ f, amount: f.kind === 'salary' ? salaryOf(c, h) : money(c, f.amount, h) }));
}
/** 配当・利子。65 歳からは年金も */
export function passiveIncome(c: Ctx): number {
  let v = c.s.holdings.reduce((a, h) => a + yieldOf(c, h), 0);
  if (c.s.age >= PENSION_AGE) {
    v += pension(c);
    for (const h of c.s.holdings) for (const x of assetFlows(c, h, 'pension')) v += x.amount;
  }
  return v;
}

// ---------- 借金 ----------
export const bankRate = (c: Ctx) => BANK_RATE * eraDef(c).loan * stat(c, 'loan_rate_mult', 1);
/** 毎年の収入：salary・年金・配当・利子と、資産から毎年入る cash */
export const yearlyIncome = (c: Ctx) => c.s.holdings.reduce((a, h) => {
  const flow = assetFlows(c, h).filter((x) => !x.f.reduces_value).reduce((b, x) => b + x.amount, 0) + h.cashflowAdds.reduce((b, x) => b + x * c.s.price, 0);
  return a + Math.max(0, flow) + yieldOf(c, h);
}, pension(c));
/** 銀行ローンの枠：毎年の収入 1 年分。担保はいらない */
export const bankLimit = (c: Ctx) => yearlyIncome(c) * stat(c, 'loan_limit_mult', 1);
export const cardRate = (c: Ctx) => stat(c, 'card_loan_rate', CARD_RATE);
export const cardLimit = (c: Ctx) => stat(c, 'card_loan_limit', CARD_LIMIT) * c.s.price;
/** 利子こみで毎年同じ額になる返し方の、1 年の払い */
export const levelPayment = (balance: number, rate: number, years: number) => rate > 0 ? (balance * rate) / (1 - (1 + rate) ** -years) : balance / years;
export function debtOf(c: Ctx, h: Holding): number {
  const d = defOf(c, h);
  if (d.class !== 'liability') return 0;
  return d.balance === undefined ? Number(h.props.balance ?? 0) : number(c, d.balance, h);
}
export const debtTotal = (c: Ctx) => c.s.holdings.reduce((a, h) => a + debtOf(c, h), 0);

// ---------- 合計 ----------
/** 流動資産額：今すぐ売れる資産（ロック中を除く）の value の合計 */
export const liquidTotal = (c: Ctx) => c.s.holdings.reduce((a, h) => a + (isTradable(c, h) && !isLocked(c, h) ? h.value : 0), 0);
/** 総資産額：売れる資産（ロック中を含む）の value の合計 */
export const assetTotal = (c: Ctx) => c.s.holdings.reduce((a, h) => a + (isTradable(c, h) ? h.value : 0), 0);

/** ゴールに数える総資産：流動資産 ＋ 非流動資産 − 借金。cash は、資産を買うまで数えない */
export const goalTotal = (c: Ctx) => assetTotal(c) - debtTotal(c);

export function holdingName(c: Ctx, h: Holding): string {
  const d = defOf(c, h);
  const ind = d.industries?.[String(h.props.industry)];
  if (ind) return `${d.name}（${ind.name}）`;
  return typeof h.props.age === 'number' && d.class === 'non_tradable' ? `${d.name}（${h.props.age} 歳）` : d.name;
}

// ---------- 積立 ----------
export function autoInvest(c: Ctx): { asset: string; amount: number } | null {
  const ratio = stat(c, 'auto_invest_salary_ratio', 0);
  if (ratio <= 0 || flagPaused(c) || !c.s.autoInvestTarget) return null;
  const amount = salary(c) * ratio * stat(c, 'auto_invest_mult', 1);
  return amount > 0 ? { asset: c.s.autoInvestTarget, amount } : null;
}

// ---------- 今年の決算で動く cash（先に全部見える） ----------
export function pendingItems(c: Ctx): Entry[] {
  const out: Entry[] = [];
  const put = (label: string, amount: number, uid?: number, kind?: string) => {
    if (Math.abs(amount) > 1e-9) out.push({ label, amount, uid, kind });
  };
  for (const h of c.s.holdings) {
    const name = holdingName(c, h);
    for (const { f, amount } of assetFlows(c, h)) {
      put(f.kind === 'salary' ? 'salary' : f.kind === 'pension' ? `${name}の年金` : name, amount, h.uid,
        f.adds_value ? 'adds_value' : f.reduces_value ? 'reduces_value' : f.kind);
    }
    for (const a of h.cashflowAdds) put(name, a * c.s.price, h.uid);
    put(`${name}の配当・利子`, yieldOf(c, h), h.uid, 'yield');
  }
  put('年金', pension(c), undefined, 'pension');
  for (const f of c.s.flows) if (c.s.age < f.until) put(f.label, f.amount * (f.indexed ? c.s.price : 1));
  put('生活費', -livingCost(c));
  // 借りた年は払わない。次の年から返す
  for (const h of loansOf(c, MANAGED.bank)) if (h.heldYears > 0) {
    const left = debtOf(c, h), rate = bankRate(c);
    put('銀行ローンの利子', -left * rate, h.uid);
    put('銀行ローンの返済', left * rate - levelPayment(left, rate, Math.max(1, Number(h.props.years_left))), h.uid, 'repay');
  }
  for (const h of loansOf(c, MANAGED.card)) if (h.heldYears > 0) {
    put('カードローンの利子', -debtOf(c, h) * cardRate(c), h.uid);
    if (Number(h.props.years_left) <= 1) put('カードローンの一括返済', -debtOf(c, h), h.uid, 'repay');
  }
  const auto = autoInvest(c);
  if (auto) put(`積立（${c.db.asset.get(auto.asset)!.name}）`, -auto.amount, undefined, 'tsumitate');
  const after = c.s.cash + out.reduce((a, x) => a + x.amount, 0);
  put('預金の利子', Math.max(0, after) * eraDef(c).deposit, undefined, 'deposit');
  return out;
}
export const pendingTotal = (c: Ctx) => pendingItems(c).reduce((a, x) => a + x.amount, 0);

/** 今年の決算で足りない cash（lack）と、流動資産を全部売っても足りない分（broke）。move：これから動かす cash、shift：そのとき動く流動資産 */
export function shortage(c: Ctx, move = 0, shift = 0): { lack: number; broke: number } {
  const lack = Math.max(0, -(c.s.cash + move + pendingTotal(c)));
  return { lack, broke: Math.max(0, lack - Math.max(0, liquidTotal(c) + shift)) };
}

// ---------- value の動き ----------
export function mtmOf(c: Ctx, h: Holding) {
  const d = defOf(c, h);
  const byProp = d.mtm_by_prop?.cases[String(h.props[d.mtm_by_prop.prop])];
  return byProp ?? d.mtm ?? null;
}
export function exposures(c: Ctx, h: Holding): Partial<Factors> {
  const x: Partial<Factors> = { ...mtmOf(c, h)?.x };
  if (defOf(c, h).add_job_exposure) for (const [f, v] of Object.entries(jobExposure(c))) x[f as Factor] = (x[f as Factor] ?? 0) + v!;
  for (const f of FACTORS) {
    const add = stat(c, 'exposure_add', 0, (q) => q.factor === f && forAsset(h.id)(q));
    if (add) x[f] = (x[f] ?? 0) + add;
  }
  return x;
}
export const flagPaused = (c: Ctx) => flagValue(c, 'auto_invest_paused') === true;
