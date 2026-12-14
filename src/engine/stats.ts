// stat（schema 7 章）。スキル・持っている資産・一時的な modifier を集めて、1 つの値にする。
import type { Ctx, Holding, Modifier } from './types.ts';
import { check } from './cond.ts';
import { money, number } from './expr.ts';
import { defOf } from './derive.ts';

/** エンジンが実装している stat。使っている場所を横に書く */
export const STATS = [
  'living_cost_mult', 'living_cost_add', 'stress_living_cost_mult', // derive.livingCost
  'stress_per_year', // settlement
  'stress_gain_mult', // effects.addStress
  'health_break_threshold', // cond.stress_at_least_threshold
  'salary_mult', 'salary_exposure_add', // derive.salaryOf
  'promotion_salary_mult', 'job_change_salary_pct', // effects.salary_pct
  'keep_rank_on_job_change', // 転職の event が has_skill で見ている。エンジンは値を持つだけ
  'work_after_65', // derive.salaryOf / settlement
  'pension_option', // game（受け取り方を選ぶ）
  'gain_mult', 'gain_mult_per_held_year', 'loss_mult', 'value_change_mult', 'exposure_add', 'new_buy_bonus', // settlement
  'yield_add_per_held_year', // derive.yieldOf
  'auto_invest_salary_ratio', 'auto_invest_mult', // derive.autoInvest
  'locked_sell_ratio', // market
  'loan_rate_mult', 'loan_limit_mult', 'card_loan_limit', 'card_loan_rate', // derive（借金）
  'preview_era', // 時代の画面
  'market_offer_count', 'preview_factor', // market
  'event_weight_mult', // events
  'event_effect_mult', 'prop_gain_mult', 'prop_gain_add', // effects
  'stage_years_add', // settlement
];

/** name は、どこから来た効果か（画面の内訳に出す） */
export interface Source { mod: Modifier; self: Holding | null; name: string }

export function sources(c: Ctx, name: string, match?: (f: Record<string, any>) => boolean): Source[] {
  const out: Source[] = [];
  const add = (mod: Modifier, self: Holding | null, from: string) => {
    if (mod.stat !== name) return;
    if (mod.filter && match && !match(mod.filter)) return;
    if (mod.when && !check(c, mod.when, self)) return;
    out.push({ mod, self, name: from });
  };
  for (const id of c.s.skills) { const k = c.db.skill.get(id)!; for (const m of k.modifiers) add(m, null, k.name); }
  for (const h of c.s.holdings) for (const m of defOf(c, h).modifiers ?? []) add(m, h, defOf(c, h).name);
  for (const t of c.s.modifiers) if (c.s.age < t.until) add(t.mod, null, t.label);
  return out;
}

const ORDER = ['set', 'add', 'mul', 'max', 'min'];
export function combine(c: Ctx, base: number, list: Source[], asMoney = false): number {
  let v = base;
  for (const op of ORDER) {
    for (const { mod, self } of list) {
      if (mod.op !== op) continue;
      const x = asMoney ? money(c, mod.value, self) : number(c, mod.value, self);
      if (op === 'set') v = x;
      else if (op === 'add') v += x;
      else if (op === 'mul') v *= x;
      else if (op === 'max') v = Math.max(v, x);
      else v = Math.min(v, x);
    }
  }
  return v;
}

export const stat = (c: Ctx, name: string, base: number, match?: (f: Record<string, any>) => boolean) =>
  combine(c, base, sources(c, name, match));

/** 数でない値（設定や true）を持つ stat。なければ null */
export function setting<T>(c: Ctx, name: string, match?: (f: Record<string, any>) => boolean): T | null {
  const list = sources(c, name, match);
  return list.length ? (list[list.length - 1].mod.value as T) : null;
}

export const forAsset = (id: string) => (f: Record<string, any>) => !f.asset_ids || f.asset_ids.includes(id);
